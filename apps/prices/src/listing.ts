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
function ttExtractListing(doc) {
  var items = [], seen = {}, listed = 0;
  function clean(s) {
    return String(s == null ? "" : s).replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  }
  function add(ref, price, name, url, sale) {
    ref = clean(ref);
    if (!ref || seen[ref]) return;
    seen[ref] = 1;
    var it = { ref: ref, price_text: clean(price), name: clean(name), product_url: String(url || "") };
    if (sale) it.on_sale = true;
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
    add(d.sku || d.id || d.item_id, pe ? pe.textContent : "", d.item_name, d.productlink || (link && link.getAttribute("href")), !!del);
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
  if (items.length < 2) {
    var ld = doc.querySelectorAll('script[type="application/ld+json"]');
    for (var j = 0; j < ld.length; j++) {
      try { walk(JSON.parse(ld[j].textContent)); } catch (e) {}
    }
  }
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
    var lm = path.toLowerCase().match(/^\/[a-z]{2}-([a-z]{2})(?:\/|$)/);
    if (lm) market = { ch: "CH", fr: "FR", gb: "UK", uk: "UK", us: "US" }[lm[1]] || "";
  }
  var currency = "";
  for (var q = 0; q < items.length && !currency; q++) {
    var cm = items[q].price_text.match(/\b(CHF|EUR|GBP|USD)\b/) || items[q].price_text.match(/([€£$])/);
    if (cm) currency = { "€": "EUR", "£": "GBP", "$": "USD" }[cm[1]] || cm[1];
  }
  /* A product list with no prices at all (e.g. a brand that never shows prices
     online): the bookmarklet says so instead of asking for a single reference. */
  var unpriced = items.length < 2 && !isProductPage && listed >= 2;
  return { is_listing: items.length >= 2 && !isProductPage, unpriced_list: unpriced, listed: listed, items: items, market: market, currency: currency, brand_name: ttBrandName(doc) };
}
`;
