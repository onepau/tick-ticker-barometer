// Listing extraction: the part of the bookmarklet that reads a collection page
// showing many watches (reference + price on every card).
//
// It is kept as source text so the very same code runs in the brand page (inlined
// into the bookmarklet by bookmarklet.ts) and under vitest against a fixture DOM.
// ES5, no line comments (the bookmarklet is collapsed onto one line), and it only
// uses querySelectorAll/getAttribute/textContent so any DOM can run it.
//
// Sources, in order: WooCommerce gtm4wp product data (data-gtm4wp_product_data on
// each card), then JSON-LD Product / ItemList entries. The price text is the
// visible text of the card, not the JSON number. A page is a listing when it has
// two or more products and is not itself a product page.

export const LISTING_EXTRACT_SRC = String.raw`
function ttBrandName(doc) {
  var found = "";
  function nameOf(v) {
    if (!v) return "";
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return nameOf(v[0]);
    return typeof v.name === "string" ? v.name : "";
  }
  function walk(n) {
    if (!n || typeof n !== "object" || found) return;
    if (Array.isArray(n)) { for (var k = 0; k < n.length; k++) walk(n[k]); return; }
    if (n["@graph"]) walk(n["@graph"]);
    if (n.itemListElement) walk(n.itemListElement);
    if (n.item && typeof n.item === "object") walk(n.item);
    var t = n["@type"];
    if (t === "Product" || (Array.isArray(t) && t.indexOf("Product") >= 0)) found = nameOf(n.brand) || nameOf(n.manufacturer);
  }
  var ld = doc.querySelectorAll('script[type="application/ld+json"]');
  for (var j = 0; j < ld.length && !found; j++) {
    try { walk(JSON.parse(ld[j].textContent)); } catch (e) {}
  }
  return String(found).replace(/\s+/g, " ").trim().slice(0, 100);
}
/* Shopify collection pages: the web pixels block (an element with data-events)
   carries Shopify's own list of the watches on the page, with SKU, price,
   currency and product link, so the visible cards are not needed. Shopify.currency
   gives the exchange rate when Shopify Markets converts the shop's prices
   automatically (rate other than 1): such rows are marked converted. Rows without
   a usable SKU are left out. Returns the shop country (Shopify.country). */
function ttShopifyListing(doc, add) {
  /* The SKU is the shop's own code for the watch: digits are not required
     (Farer: LANDER-GMT-BLUE) and "+" is allowed. Pure words of under 4 letters are not. */
  var refRe = /^[A-Z0-9][A-Z0-9.\-\/+]{3,40}$/;
  var holder = doc.querySelector("[data-events]"), evs;
  if (!holder) return { found: 0, country: "", listed: 0 };
  try { evs = JSON.parse(holder.getAttribute("data-events") || "[]"); } catch (e) { return { found: 0, country: "", listed: 0 }; }
  var list = null;
  for (var i = 0; i < evs.length && !list; i++) {
    if (evs[i] && evs[i][0] === "collection_viewed" && evs[i][1] && evs[i][1].collection) list = evs[i][1].collection.productVariants || null;
  }
  if (!list) return { found: 0, country: "", listed: 0 };
  var rate = 1, country = "";
  var sc = doc.querySelectorAll("script");
  for (var k = 0; k < sc.length; k++) {
    var t = String(sc[k].textContent || "");
    if (t.indexOf("Shopify.") < 0) continue;
    var cm = t.match(/Shopify\.currency\s*=\s*(\{[^}]*\})/);
    if (cm) { try { var r = parseFloat(JSON.parse(cm[1]).rate); if (r > 0) rate = r; } catch (e) {} }
    var co = t.match(/Shopify\.country\s*=\s*"([A-Z]{2})"/);
    if (co) country = co[1];
  }
  var conv = Math.abs(rate - 1) > 0.000001;
  /* A sale needs a struck-through price higher than the current one, inside this
     watch's own card (the climb stops at a block that links to another product).
     Themes often keep empty or equal struck prices on every card. */
  function cents(t) {
    var d = String(t || "").replace(/[^\d.,]/g, "");
    if (!/\d/.test(d)) return 0;
    var dec = /[.,]\d{2}$/.test(d);
    var n = parseInt(d.replace(/[^\d]/g, ""), 10);
    return dec ? n : n * 100;
  }
  function onSale(url, amount) {
    if (!url) return false;
    var now = Math.round(parseFloat(amount) * 100), as = doc.querySelectorAll("a[href]");
    function path(h) { return String(h || "").split(/[?#]/)[0].replace(/^https?:\/\/[^\/]+/, ""); }
    for (var a = 0; a < as.length; a++) {
      if (path(as[a].getAttribute("href")) !== url) continue;
      var n = as[a];
      for (var up = 0; up < 6 && n && n.querySelectorAll; up++, n = n.parentNode) {
        var other = false, ls = n.querySelectorAll("a[href]");
        for (var l = 0; l < ls.length; l++) { var pth = path(ls[l].getAttribute("href")); if (pth.indexOf("/products/") >= 0 && pth !== url) { other = true; break; } }
        if (other) break;
        var st = n.querySelectorAll("s, del, strike, [class*='compare-at'], [class*='compare_at']");
        for (var z = 0; z < st.length; z++) if (cents(st[z].textContent) > now) return true;
      }
      return false;
    }
    return false;
  }
  var found = 0;
  for (var j = 0; j < list.length; j++) {
    var v = list[j] || {}, pr = v.product || {}, price = v.price || {};
    var sku = String(v.sku || "").replace(/\s+/g, "").toUpperCase();
    if (!refRe.test(sku) || price.amount == null || !price.currencyCode) continue;
    var vt = String(v.title || "");
    var name = String(pr.title || "") + (vt && vt !== "Default Title" && vt !== pr.title ? " – " + vt : "");
    var url = String(pr.url || "");
    add(sku, price.currencyCode + " " + price.amount, name, url, onSale(url, price.amount), conv);
    found++;
  }
  return { found: found, country: country, listed: list.length };
}
/* Prices converted for the visitor by the shop itself: Shopify Markets
   (Shopify.currency rate other than 1) or the WooCommerce currency switcher WOOCS
   (current currency other than the shop's default). Returns "" or a short reason. */
function ttPageConversion(doc) {
  var sc = doc.querySelectorAll("script");
  for (var k = 0; k < sc.length; k++) {
    var t = String(sc[k].textContent || "");
    var cm = t.match(/Shopify\.currency\s*=\s*(\{[^}]*\})/);
    if (cm) { try { var c = JSON.parse(cm[1]), r = parseFloat(c.rate); if (r > 0 && Math.abs(r - 1) > 0.000001) return "Shopify converts this shop's prices into " + c.active + " (rate " + r + ")"; } catch (e) {} }
    var cur = t.match(/woocs_current_currency\s*=\s*\{"name":"([A-Z]{3})"/), def = t.match(/woocs_default_currency\s*=\s*\{"name":"([A-Z]{3})"/);
    if (cur && def && cur[1] !== def[1]) return "the shop's currency switcher converts its " + def[1] + " prices into " + cur[1];
  }
  return "";
}
/* General reader for collection pages that carry no product data: find the
   prices shown on screen, take for each the largest block around it that holds
   no other price (the card), and read a reference from that card. Paul checks
   every row on the capture page before anything is saved. */
function ttCardListing(doc, add) {
  var priceRe = /^(?:[^\d]{0,12})?(?:CHF|EUR|GBP|USD|€|£|\$)\s?\d[\d\s  ’'.,]*(?:[.,][-–])?$|^\d[\d\s  ’'.,]*\s?(?:CHF|EUR|GBP|USD|€|£)$/;
  var refRe = /^(?=[^\s]*\d)[A-Z0-9][A-Z0-9.\-\/]{3,30}$/;
  function txt(e) { return String(e.textContent || "").replace(/\s+/g, " ").trim(); }
  function hidden(e) { return typeof e.offsetParent !== "undefined" && e.offsetParent === null && e.tagName !== "BODY"; }
  function inside(e, sel) { return e.closest ? !!e.closest(sel) : false; }
  function pieces(e, out) {
    var ns = e.childNodes || [];
    for (var z = 0; z < ns.length; z++) {
      var nd = ns[z];
      if (nd.nodeType === 3) { var v = String(nd.nodeValue || "").replace(/\s+/g, " ").trim(); if (v) out.push(v); }
      else if (nd.nodeType === 1 && !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG)$/i.test(nd.tagName)) pieces(nd, out);
    }
    return out;
  }
  var body = doc.body;
  if (!body) return;
  var all = body.querySelectorAll("*"), prices = [];
  for (var i = 0; i < all.length; i++) {
    var e = all[i], t = txt(e);
    if (!t || t.length > 40 || !priceRe.test(t)) continue;
    var deeper = false;
    for (var c = 0; c < e.children.length; c++) { if (priceRe.test(txt(e.children[c]))) { deeper = true; break; } }
    if (deeper || hidden(e) || inside(e, "ins,script,style,noscript,select,option")) continue;
    prices.push(e);
  }
  if (prices.length < 2) return;
  for (var p = 0; p < prices.length; p++) {
    for (var a = prices[p]; a && a.nodeType === 1; a = a.parentNode) a.__ttPrices = (a.__ttPrices || 0) + 1;
  }
  var amountRe = /^(?:[A-Za-z]{1,4}\.?\s)?\d{1,3}(?:[.,'’ ]?\d{3})*(?:[.,]\d{1,2})?$/;
  /* A shop app that converts prices for the visitor (Code Black Belt, Doubly, …):
     the figure shown is an exchange-rate conversion, not a list price in that market. */
  function converted(e) {
    if (!e || !e.querySelector) return false;
    var sel = '[class*="currency-converter"],[class*="cbb-price"],[data-cbb-price-processed],[class*="doubly"],[class*="money-converter"],[class*="woocs"]';
    return !!(e.matches && e.matches(sel)) || !!e.querySelector(sel) || inside(e, sel);
  }
  /* Steel and material grades (904L, TR90) and ordinals (100TH ANNIVERSARY) are not references. */
  function refOk(tok) {
    if (/^(?:316L|904L|TR-?90|\d+(?:ST|ND|RD|TH))$/.test(tok)) return false;
    return refRe.test(tok) && (/[A-Z]/.test(tok) || (/[.\-\/]/.test(tok) && tok.length >= 6));
  }
  function urlTail(href) {
    var seg = String(href || "").split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop() || "";
    seg = seg.replace(/\.html?$/i, "");
    var parts = seg.split("-"), out = [];
    for (var k = parts.length - 1; k >= 0 && /\d/.test(parts[k]); k--) out.unshift(parts[k]);
    /* A long trailing number is the shop's SKU on its own (Movado bold-evolution-2.0-3601165):
       the model's numbers before it (2.0, 1917) are part of the name. */
    if (out.length > 1 && /^\d{7,}$/.test(out[out.length - 1])) return out[out.length - 1];
    var tail = out.join("-").toUpperCase();
    /* A size in the address (…-30-34mm, …-42mm) is not a reference. */
    if (/\d(?:MM|CM)$/.test(tail)) return "";
    return tail.length >= 4 && refOk(tail) ? tail : "";
  }
  var done = [];
  for (var q = 0; q < prices.length; q++) {
    var pe = prices[q], card = pe;
    while (card.parentNode && card.parentNode !== body && card.parentNode.nodeType === 1 && card.parentNode.__ttPrices === 1) card = card.parentNode;
    if (done.indexOf(card) >= 0) continue;
    done.push(card);
    var link = card.tagName === "A" ? card : (card.querySelector("a[href]") || (card.closest ? card.closest("a[href]") : null));
    if (!link) continue;
    var href = link.href && /^https?:/.test(link.href) ? link.href : String(link.getAttribute("href") || "");
    var priceText = txt(pe);
    var ref = "";
    var tagged = [card].concat(Array.prototype.slice.call(card.querySelectorAll("*")));
    for (var g = 0; g < tagged.length && !ref; g++) {
      var at = tagged[g].attributes || [];
      for (var h = 0; h < at.length; h++) {
        if (/^data-.*(ref|sku|mpn)/i.test(at[h].name) && refOk(String(at[h].value).trim().toUpperCase())) { ref = String(at[h].value).trim().toUpperCase(); break; }
      }
    }
    /* The price element's own pieces never give the reference: its text can be split
       into symbol and digits (CHF / 641.44), so a plain replace of the price text
       misses them. Pieces that are just an amount (Dhs. 2,749.00) are left out too. */
    var priceWords = pieces(pe, []).join(" ").split(" ");
    var bits = pieces(card, []).filter(function (b) { return !amountRe.test(b); });
    var words = bits.join(" ").replace(priceText, " ").split(" "), cands = [];
    for (var w = 0; w < words.length; w++) { var tok = words[w].replace(/^[(\[]+|[)\],;:]+$/g, ""); if (priceWords.indexOf(words[w]) < 0 && refOk(tok)) cands.push(tok); }
    /* A reference the card labels as such (Ref. MDS300T, Article no.: 27/4243.46)
       comes first: the link's tail can be a shop code (Marnaut: …-zt7pd). */
    var labelled = bits.join(" ").match(/\b(?:ref(?:erence)?|art(?:icle)?\.?\s?(?:no|nr|n°)|model\s?no)\.?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9.\-\/]{2,30})((?:\s*\/\s*[A-Za-z0-9][A-Za-z0-9.\-]{2,30})*)/i);
    if (labelled && !ref) {
      /* NOMOS: "Ref. 122 / 123" (two versions on one card): the one in the link wins.
         A labelled reference may be just three digits. */
      var lts = [labelled[1]].concat(String(labelled[2] || "").split("/")), pick = "";
      for (var lx = 0; lx < lts.length; lx++) {
        var lt = String(lts[lx]).replace(/[.,;:]+$/, "").trim().toUpperCase();
        if (!lt || !(refOk(lt) || /^\d{3,}$/.test(lt)) || priceWords.indexOf(lts[lx].trim()) >= 0) continue;
        var inUrl = new RegExp("(^|[^0-9A-Z])" + lt.replace(/[.\-\/]/g, "[^0-9A-Z]?") + "($|[^0-9A-Z])").test(href.toUpperCase());
        if (!pick || inUrl) pick = lt;
        if (inUrl) break;
      }
      if (pick) ref = pick;
    }
    var flatUrl = href.toUpperCase().replace(/[^A-Z0-9]/g, "");
    for (var x = 0; x < cands.length && !ref; x++) {
      if (flatUrl.indexOf(cands[x].replace(/[^A-Z0-9]/g, "")) >= 0) ref = cands[x];
    }
    if (!ref) ref = urlTail(href);
    if (!ref && cands.length) ref = cands.sort(function (m, n) { return n.length - m.length; })[0];
    if (!ref) continue;
    var name = bits.join(" ").replace(priceText, " ").split(" ").filter(function (wd) { return wd !== ref && priceWords.indexOf(wd) < 0; }).join(" ").replace(/\s+/g, " ").trim();
    add(ref, priceText, name.slice(0, 120), href, inside(pe, "del,s,strike"), converted(pe) || converted(card));
  }
}
/* How many watches the page says it holds: "Shop All Watches (322 Items)",
   "Showing 1–24 of 322", "48 produits". 0 when it does not say. Only short texts
   count, so a number in running copy is not taken. */
function ttPageCount(doc) {
  var body = doc.body, best = 0;
  if (!body) return 0;
  var all = body.querySelectorAll("*");
  var words = /(?:^|[^\d])(\d{1,4})\s+(?:items?|products?|results?|watches|timepieces|models?|produits|articles|r\u00e9sultats|montres|mod\u00e8les|produkte|artikel|ergebnisse|uhren|modelle)\b/i;
  var of = /\b\d{1,4}\s?[\-\u2013]\s?\d{1,4}\s+(?:of|de|sur|von)\s+(\d{1,4})\b/i;
  for (var i = 0; i < all.length; i++) {
    var e = all[i];
    if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION|SELECT)$/i.test(e.tagName)) continue;
    var t = String(e.textContent || "").replace(/\s+/g, " ").trim();
    if (!t || t.length > 60) continue;
    var m = t.match(of) || t.match(words);
    if (m) { var n = parseInt(m[1], 10); if (n > best && n < 5000) best = n; }
  }
  return best;
}
function ttExtractListing(doc) {
  var items = [], seen = {}, listed = 0;
  function clean(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  }
  var pageConv = ttPageConversion(doc), unreferenced = 0;
  function add(ref, price, name, url, sale, conv) {
    ref = clean(ref);
    if (!ref || seen[ref]) return;
    seen[ref] = 1;
    var it = { ref: ref, price_text: clean(price), name: clean(name), product_url: String(url || "") };
    if (sale) it.on_sale = true;
    if (conv || pageConv) it.converted = true;
    items.push(it);
  }
  var body = doc.body;
  var bodyClass = body ? " " + (body.getAttribute("class") || "") + " " : "";
  var ogType = doc.querySelector('meta[property="og:type"]');
  var isProductPage = bodyClass.indexOf(" single-product ") >= 0 || (ogType && /^product$/i.test(ogType.getAttribute("content") || ""));
  var nodes = doc.querySelectorAll("[data-gtm4wp_product_data]");
  for (var i = 0; i < nodes.length; i++) {
    var d;
    try { d = JSON.parse(nodes[i].getAttribute("data-gtm4wp_product_data")); } catch (e) { continue; }
    if (!d) continue;
    var card = nodes[i].closest ? nodes[i].closest("li") : null;
    if (!card) card = nodes[i].parentNode;
    var del = card && card.querySelector(".price del .amount");
    var pe = del || (card && (card.querySelector(".price .amount") || card.querySelector(".price")));
    var link = card && card.querySelector("a[href]");
    listed++;
    /* WooCommerce gives the internal post id as sku when the shop has none: that is
       no reference. A card that shows no price gives no row either. */
    var wsku = String(d.sku == null ? "" : d.sku).trim();
    var internal = !wsku || wsku === String(d.internal_id) || (/^\d+$/.test(wsku) && (wsku === String(d.id) || wsku === String(d.item_id)));
    var shown = pe ? clean(pe.textContent) : "";
    if (!/\d/.test(shown)) continue;
    if (internal) { unreferenced++; continue; }
    add(wsku, shown, d.item_name, d.productlink || (link && link.getAttribute("href")), !!del);
  }
  function walk(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { for (var k = 0; k < n.length; k++) walk(n[k]); return; }
    if (n["@graph"]) walk(n["@graph"]);
    var t = n["@type"];
    if (t === "BreadcrumbList") return;
    if (n.mainEntity && typeof n.mainEntity === "object") walk(n.mainEntity);
    if (n.itemListElement) walk(n.itemListElement);
    if (n.item && typeof n.item === "object") walk(n.item);
    if (t === "ListItem" && (n.url || n.item)) listed++;
    if (t === "Product" || (Array.isArray(t) && t.indexOf("Product") >= 0)) {
      var o = Array.isArray(n.offers) ? n.offers[0] : n.offers;
      if (o && o.price != null && o.price !== "") {
        add(n.mpn || n.sku || (typeof n.model === "string" ? n.model : ""), (o.priceCurrency || "") + " " + o.price, n.name, n.url || o.url);
      }
    }
  }
  var shop = { found: 0, country: "", listed: 0 };
  if (items.length < 2 && !isProductPage) shop = ttShopifyListing(doc, add);
  if (items.length < 2) {
    var ld = doc.querySelectorAll('script[type="application/ld+json"]');
    for (var j = 0; j < ld.length; j++) {
      try { walk(JSON.parse(ld[j].textContent)); } catch (e) {}
    }
  }
  if (items.length === 0 && !isProductPage) ttCardListing(doc, add);
  var market = "";
  var sel = doc.querySelector("select.wcpbc-country-switcher");
  if (sel) {
    var opt = sel.querySelector("option[selected]");
    market = String((opt && opt.getAttribute("value")) || sel.value || "").toUpperCase();
    if (market === "GB") market = "UK";
  }
  if (!market) {
    var path = (doc.location && doc.location.pathname) || "";
    if (!path) { var canon = doc.querySelector('link[rel="canonical"]'); path = canon ? String(canon.getAttribute("href") || "").replace(/^https?:\/\/[^\/]+/, "") : ""; }
    var lm = path.toLowerCase().match(/^\/([a-z]{2})-([a-z]{2})(?:\/|$)/);
    /* /us/en/… (Movado, Panerai): country first, then language. */
    var cl = path.toLowerCase().match(/^\/([a-z]{2})\/([a-z]{2})(?:\/|$)/);
    if (!lm && cl && /^(en|fr|de|it|es|pt|nl|ja|zh|ko|ru|ar)$/.test(cl[2])) market = { ch: "CH", fr: "FR", gb: "UK", uk: "UK", us: "US" }[cl[1]] || "";
    if (lm) {
      var mk = { ch: "CH", fr: "FR", gb: "UK", uk: "UK", us: "US" };
      var lang = /^(en|fr|de|it|es|pt|nl|ja|zh|ko|ru|ar)$/;
      market = (lang.test(lm[2]) && mk[lm[1]] ? mk[lm[1]] : mk[lm[2]]) || "";
    }
  }
  var currency = "";
  /* Shopify: the shop country is the market only when the prices are in its currency. */
  if (!market && shop.found && shop.country) {
    var cur0 = (items[0].price_text.match(/^([A-Z]{3})\b/) || [])[1] || "";
    var want = { CH: "CHF", FR: "EUR", GB: "GBP", US: "USD" }[shop.country];
    if (want && want === cur0) market = shop.country === "GB" ? "UK" : shop.country;
  }
  var curs = [];
  for (var q = 0; q < items.length; q++) {
    var cm = items[q].price_text.match(/(?:^|[^A-Z])(CHF|EUR|GBP|USD)(?![A-Z])/) || items[q].price_text.match(/([€£$])/);
    var cc = cm ? ({ "€": "EUR", "£": "GBP", "$": "USD" }[cm[1]] || cm[1]) : "";
    if (cc && curs.indexOf(cc) < 0) curs.push(cc);
  }
  currency = curs[0] || "";
  /* One page, two currencies: a currency app is converting the prices as the page
     loads (Movado: the first card still in $, the rest in CHF). */
  if (curs.length > 1 && !pageConv) {
    pageConv = "the page shows prices in " + curs.join(" and ") + ", so a currency app is converting them";
    for (var z = 0; z < items.length; z++) items[z].converted = true;
  }
  /* A product list with no prices at all (e.g. a brand that never shows prices
     online): the bookmarklet says so instead of asking for a single reference. */
  var unpriced = items.length < 2 && !isProductPage && listed >= 2 && unreferenced === 0;
  /* Prices shown but no references (WooCommerce gives only its internal ids). */
  var unref = items.length < 2 && !isProductPage && unreferenced >= 2;
  return { is_listing: items.length >= 2 && !isProductPage, unpriced_list: unpriced, unreferenced_list: unref, listed: listed, shop_variants: shop.listed, items: items, market: market, currency: currency, converted_page: pageConv, page_count: ttPageCount(doc), brand_name: ttBrandName(doc) };
}
`;
