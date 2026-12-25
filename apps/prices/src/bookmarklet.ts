// The bookmarklet and the capture page it hands over to.
//
// The bookmarklet runs only when Paul clicks it on a page he has opened himself.
// It reads the reference (from the URL or the page's product data) and the
// displayed price, lets him correct both, then opens this Worker's /capture page
// and passes it the URL, a copy of the page HTML and the two values by
// postMessage. Brand sites' Content-Security-Policy usually blocks a direct
// request to another origin, but not opening a window. The token never lives in
// the bookmarklet: the capture page asks for it once and keeps it in its own
// localStorage. If the hand-over fails (a site that severs window.opener), the
// data is copied to the clipboard for pasting into the capture page.

import { LISTING_EXTRACT_SRC } from "./listing.ts";

/** Runs in the brand page. Kept ES5-ish and dependency-free. __ORIGIN__ is replaced. */
const CLIENT = String.raw`
(function () {
  var O = "__ORIGIN__";
  var u = location.href;
  ${LISTING_EXTRACT_SRC}
  function handOver(payload) {
    var w = window.open(O + "/capture", "ttcapture");
    var sent = false;
    function onMsg(ev) {
      if (ev.origin !== O || ev.data !== "tt-capture-ready" || sent) return;
      sent = true;
      window.removeEventListener("message", onMsg);
      ev.source.postMessage({ type: "tt-capture", payload: payload }, O);
    }
    window.addEventListener("message", onMsg);
    setTimeout(function () {
      if (sent) return;
      window.removeEventListener("message", onMsg);
      var ta = document.createElement("textarea");
      ta.value = JSON.stringify(payload);
      document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {}
      ta.remove();
      alert(ok ? "Could not hand over to the capture page. The data is on the clipboard: paste it into the capture page."
               : "Could not hand over to the capture page" + (w ? "" : " (pop-up blocked?)") + ".");
      if (!w) window.open(O + "/capture", "ttcapture");
    }, 8000);
  }
  var L = ttExtractListing(document);
  if (L.is_listing) {
    handOver({
      kind: "listing", url: u, html: document.documentElement.outerHTML, items: L.items, market: L.market,
      currency: L.currency, brand_name: L.brand_name, title: document.title, captured_at: new Date().toISOString(),
      converted_page: L.converted_page || "", shop_variants: L.shop_variants || 0, page_count: L.page_count || 0
    });
    return;
  }
  if (L.unreferenced_list) {
    alert("tick-ticker capture: this page shows prices but no references (the shop gives only its own internal numbers), so the watches cannot be matched. Send the page for review from a product page, or capture product pages one by one. Nothing was sent.");
    return;
  }
  if (L.unpriced_list) {
    alert("tick-ticker capture: this page lists " + L.listed + " watches but shows no prices, so there is nothing to capture. Nothing was sent.");
    return;
  }
  var ref = "", price = "", cur = "", tax = "";
  var m = u.match(/\/m(\d{5,6}[a-z]*)-\d{4}(?:[\/?#.]|$)/i);
  if (m) ref = m[1].toUpperCase();
  if (!ref) { m = u.match(/(pam\d{4,5})/i); if (m) ref = m[1].toUpperCase(); }
  function walk(n) {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n["@graph"]) walk(n["@graph"]);
    var t = n["@type"];
    if (t === "Product" || (Array.isArray(t) && t.indexOf("Product") >= 0)) {
      var mc = n.mpn || n.sku || (typeof n.model === "string" ? n.model : "");
      if (!ref && mc) ref = String(mc);
      var o = Array.isArray(n.offers) ? n.offers[0] : n.offers;
      if (o && o.price && !price) { price = String(o.price); cur = o.priceCurrency || ""; }
    }
  }
  document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
    try { walk(JSON.parse(s.textContent)); } catch (e) {}
  });
  if (price && cur && /^\d/.test(price)) price = cur + " " + price;
  var priceRe = /^(?:[^\d]{0,12})?(CHF|EUR|GBP|USD|€|£|\$)\s?\d[\d\s  ’'.,]*(?:[.,]–)?$|^\d[\d\s  ’'.,]*\s?(CHF|EUR|€|£)$/;
  var els = document.querySelectorAll("body *");
  for (var i = 0; i < els.length; i++) {
    var e = els[i];
    if (e.children.length > 3 || e.offsetParent === null) continue;
    var t = (e.textContent || "").replace(/\s+/g, " ").trim();
    if (!price && t.length < 40 && priceRe.test(t)) price = t;
    if (!tax && t.length < 80 && /\b(VAT|TVA|V\.A\.T\.|sales tax|taxes)\b/i.test(t)) tax = t;
    if (price && tax) break;
  }
  if (!ref && confirm("tick-ticker capture: no watch reference and no list of priced watches found on this page.\n\nOK: send a copy of this page to tick-ticker for review, so the reader can learn it. No price is saved.\nCancel: type the reference yourself.")) {
    handOver({ kind: "diagnose", url: u, html: document.documentElement.outerHTML, title: document.title, listed: L.listed || 0, captured_at: new Date().toISOString() });
    return;
  }
  ref = prompt("tick-ticker capture: reference code (as in the catalogue)", ref);
  if (ref === null) return;
  price = prompt("Displayed price (as shown, e.g. CHF 10,150 or Price on request)", price);
  if (price === null) return;
  var payload = {
    url: u, html: document.documentElement.outerHTML, ref: ref.trim(), price_text: price.trim(),
    tax_text: tax, brand_name: ttBrandName(document), title: document.title, captured_at: new Date().toISOString()
  };
  handOver(payload);
})();
`;

/** Collapses the client source into a javascript: URL for the bookmarks bar. */
export function bookmarkletHref(origin: string): string {
  const o = origin.replace(/\/+$/, "");
  if (
    !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o)
  ) {
    throw new Error(
      `bookmarklet origin must be an https origin, got ${origin}`,
    );
  }
  const code = CLIENT.replace("__ORIGIN__", o)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join(" ");
  return `javascript:${encodeURIComponent(code)}`;
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** The capture page: receives the hand-over, shows it, and posts it with the token. */
export function capturePage(origin: string): string {
  const href = bookmarkletHref(origin);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Price capture</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#666;--line:#ddd;--accent:#0b5;--bad:#c22}
@media (prefers-color-scheme:dark){:root{--bg:#141414;--fg:#eee;--muted:#999;--line:#333}}
body{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;max-width:44rem;margin:2rem auto;padding:0 16px}
label{display:block;margin:.6rem 0 .2rem;color:var(--muted)}input,select,textarea{width:100%;box-sizing:border-box;padding:.4rem;font:inherit;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:4px}
textarea{height:5rem}button{margin-top:1rem;padding:.5rem 1rem;font:inherit}.row{display:flex;gap:1rem}.row>div{flex:1}
#out{white-space:pre-wrap;margin-top:1rem}.ok{color:var(--accent)}.bad{color:var(--bad)}a.bm{display:inline-block;padding:.3rem .7rem;border:1px dashed var(--muted);border-radius:4px}
.picks{border:1px solid var(--line);border-radius:4px;max-height:12rem;overflow:auto}.picks:empty{display:none}
.picks button{display:block;width:100%;margin:0;padding:.4rem .6rem;text-align:left;border:0;border-bottom:1px solid var(--line);background:var(--bg);color:var(--fg);cursor:pointer}
.picks button:last-child{border-bottom:0}.picks button:hover,.picks button:focus{background:rgba(0,187,85,.12);outline:none}.picks button[aria-selected=true]{background:rgba(0,187,85,.25);font-weight:600}.chosen{margin:.4rem 0}
</style></head><body>
<h1>Price capture</h1>
<p>Drag this to the bookmarks bar: <a class="bm" href="${esc(href)}">tick-ticker capture</a>.
Use it only on a brand's own site, on a page you have opened yourself, never on a retailer. A site the registry already knows (its website, or one you confirmed before) is captured directly. On a new site this page first asks you to pick the brand and tick <i>This is the brand's own official site, not a retailer</i>; it remembers the site afterwards.</p>
<p><b>Product page:</b> it reads the reference and price, you confirm them, and this page sends them with a copy of the page as evidence.<br>
<b>A page it cannot read:</b> it offers to send a copy here for review instead, so the reader can be taught that site (no price is saved).<br>
<b>Collection page</b> that shows many watches with reference and price (for example a Frédérique Constant collection, with the country you want selected): one click collects every watch. This page then shows a table; untick rows you do not want (rows on sale start unticked: we record list prices), check the market, and press Save once. Rows marked <i>new</i> are added to the list with the name from the card. Do one collection page per market.</p>
<div id="site" hidden>
<h2>New site</h2>
<p>This page is on <b id="shost"></b>, which is not a known brand site yet. Nothing has been saved.</p>
<label for="sq">Brand</label><input id="sq" autocomplete="off" placeholder="search by name">
<div id="spick" class="picks" role="listbox" aria-label="Matching brands"></div>
<p id="schosen" class="chosen"></p>
<label style="color:var(--fg)"><input id="sok" type="checkbox" style="width:auto"> This is the brand's own official site, not a retailer</label>
<p id="sunlike" class="bad" hidden></p>
<button id="sgo" type="button">Confirm and save</button>
</div>
<div id="listing" hidden>
<h2>Collection page</h2>
<p id="lurl" style="word-break:break-all"></p>
<div class="row"><div><label for="lmarket">Market (all rows)</label>
<select id="lmarket"><option value="">choose…</option><option>CH</option><option>FR</option><option>UK</option><option>US</option></select></div>
<div><label for="ltoken">Capture token (kept in this browser only)</label><input id="ltoken" type="password" autocomplete="off"></div></div>
<label for="ltax">Tax wording (optional)</label><input id="ltax">
<p id="lsize"></p>
<div id="lconv" hidden><p class="bad" id="lconvwhy"></p>
<label style="color:var(--fg)"><input id="lnotconv" type="checkbox" style="width:auto"> The brand sets these prices for this market itself (not a conversion)</label></div>
<p id="lnote" class="bad"></p>
<p id="lfew" class="bad"></p>
<table id="lt" style="width:100%;border-collapse:collapse"><thead><tr><th><input id="lall" type="checkbox" checked style="width:auto"></th><th align="left">Reference</th><th align="left">Name</th><th align="left">Price</th><th align="left">State</th></tr></thead><tbody></tbody></table>
<button id="lsave" type="button">Save selected</button> <button id="lwrong" type="button">Rows look wrong: send page for review</button>
</div>
<div id="diag" hidden>
<h2>Send this page for review</h2>
<p>The bookmarklet could not read <b id="dhost"></b>. Send a copy of the page so the reader can be taught this site. Nothing is saved as a price and nothing is published; a new copy replaces the previous one for the same site.</p>
<p id="durl" style="word-break:break-all"></p>
<label for="dnote">What the page shows (optional, e.g. "collection page, prices on every card")</label><textarea id="dnote"></textarea>
<label for="dtoken">Capture token (kept in this browser only)</label><input id="dtoken" type="password" autocomplete="off">
<button id="dsend" type="button">Send page</button>
</div>
<form id="f">
<label for="token">Capture token (kept in this browser only)</label><input id="token" type="password" autocomplete="off">
<label for="url">Page URL</label><input id="url" readonly>
<div class="row"><div><label for="ref">Reference</label><input id="ref"></div><div><label for="market">Market</label>
<select id="market"><option value="">from URL</option><option>CH</option><option>FR</option><option>UK</option><option>US</option></select></div></div>
<label for="price">Displayed price</label><input id="price">
<label for="tax">Tax wording on the page</label><input id="tax">
<p id="size"></p>
<label><input id="create" type="checkbox" style="width:auto"> Add this reference (not yet in the list)</label>
<div class="row"><div><label for="brand">Brand slug (filled in from the site; edit only to override)</label><input id="brand" placeholder="rolex"></div><div><label for="name">Name</label><input id="name" placeholder="Submariner Date"></div></div>
<label for="family">Family (optional)</label><input id="family" placeholder="Submariner">
<label for="paste">Or paste the data the bookmarklet copied</label><textarea id="paste"></textarea>
<button id="sbtn" type="submit">Save capture</button>
</form>
<div id="out"></div>
<script>
(function(){
  var payload=null, $=function(id){return document.getElementById(id)};
  try{ $('token').value=localStorage.getItem('tt-capture-token')||'' }catch(e){}
  var lrows=[], checked=false, saving=false, confirm=null;
  function esc(t){ return String(t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}) }
  function tokenOf(){ return ($('ltoken').value||$('token').value).trim() }
  /* Brand picker for a new site: each match is a button, so one click picks it. Only the
     answer to the latest search is shown, so a slow answer cannot replace the list (and
     the choice) after a click. */
  var picked='', seq=0, searchTimer=null;
  function choose(b){ picked=b.slug; $('sq').value=b.name; $('schosen').innerHTML='Brand: <b>'+esc(b.name)+'</b>'+(b.website?' ('+esc(b.website)+')':'');
    Array.prototype.forEach.call($('spick').children,function(x){ x.setAttribute('aria-selected',x.getAttribute('data-slug')===b.slug?'true':'false') }); $('sok').focus(); }
  function brandSearch(q){ var my=++seq; return fetch('/api/brands?q='+encodeURIComponent(q),{headers:{authorization:'Bearer '+tokenOf()}}).then(function(r){return r.json()}).then(function(j){ if(my!==seq) return; var box=$('spick'); box.innerHTML='';
    (j.brands||[]).forEach(function(b){ var el=document.createElement('button'); el.type='button'; el.setAttribute('role','option'); el.setAttribute('data-slug',b.slug); el.setAttribute('aria-selected',b.slug===picked?'true':'false'); el.textContent=b.name+(b.website?' ('+b.website+')':''); el.addEventListener('click',function(){ choose(b) }); box.appendChild(el); }); }); }
  function unknownSite(j,again){ $('site').hidden=false; $('sunlike').hidden=true; $('shost').textContent=j.host||''; $('sq').value=j.brand_hint||$('sq').value||''; picked=''; $('schosen').textContent=''; $('spick').innerHTML=''; $('sok').checked=false; $('sgo').disabled=false; $('out').textContent=''; pendingRetry=again; if(tokenOf()&&$('sq').value) brandSearch($('sq').value).catch(function(){}); }
  var pendingRetry=null, unlikeOk='';
  /* The site does not look like the brand's name (a retailer?): one more explicit yes. */
  function unlikeSite(j,again){ unknownSite(j,again); $('sq').value=j.brand_hint||$('sq').value; $('sunlike').hidden=false;
    $('sunlike').textContent=(j.host||'This site')+' does not look like '+(j.brand_hint||'the brand')+'\\'s own site. Retailers are not captured here. Only if you are sure it is the brand\\'s own shop, pick the brand again, tick the box and confirm.';
    unlikeOk=confirm&&confirm.brand||''; picked=''; }
  $('sq').addEventListener('input',function(){ picked=''; $('schosen').textContent=''; clearTimeout(searchTimer); searchTimer=setTimeout(function(){ if(tokenOf()) brandSearch($('sq').value).catch(function(){}); },150); });
  $('sq').addEventListener('keydown',function(ev){ var first=$('spick').querySelector('button'); if(ev.key==='Enter'&&first){ ev.preventDefault(); first.click(); } else if(ev.key==='ArrowDown'&&first){ ev.preventDefault(); first.focus(); } });
  $('spick').addEventListener('keydown',function(ev){ var t=ev.target; if(ev.key==='ArrowDown'&&t.nextSibling){ ev.preventDefault(); t.nextSibling.focus(); } else if(ev.key==='ArrowUp'){ ev.preventDefault(); (t.previousSibling||$('sq')).focus(); } });
  $('sgo').addEventListener('click',function(){
    var slug=picked; if(!slug){ $('out').innerHTML='<span class="bad">Pick the brand first.</span>'; return; }
    if(!$('sok').checked){ $('out').innerHTML='<span class="bad">Tick that this is the brand\\'s own official site.</span>'; return; }
    confirm={brand:slug,official:true}; if(unlikeOk===slug) confirm.unlike_name=true; if(!$('brand').value) $('brand').value=slug; $('site').hidden=true; var go=pendingRetry; pendingRetry=null; if(go) go(); });
  function post(extra){
    var rows=[]; lrows.forEach(function(r,i){ if(!(extra&&extra.dry)&&!$('c'+i).checked) return; rows.push({ref:r.ref,price_text:r.price_text,name:r.name,product_url:r.product_url,create:r.isNew?1:0,converted:r.converted&&!$('lnotconv').checked}); });
    var body={url:payload.url,html:payload.html,title:payload.title,market:$('lmarket').value||null,tax_text:$('ltax').value,rows:rows,dry_run:extra&&extra.dry?1:0,brand_name:payload.brand_name||null,confirm_site:confirm,not_converted:$('lnotconv').checked?1:0};
    var token=tokenOf(); try{ localStorage.setItem('tt-capture-token',token) }catch(e){}
    return fetch('/api/capture/batch',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)})
      .then(function(r){return r.json().then(function(j){return [r.status,j]})});
  }
  function render(states){
    var was=lrows.map(function(r,i){var e=$('c'+i);return e?e.checked:!(r.on_sale||r.converted||r.odd)}); var tb=document.querySelector('#lt tbody'); tb.innerHTML='';
    lrows.forEach(function(r,i){ var st=states&&states[i]; var label=st?(st.ok?(st.new||r.isNew?'new':'ok'):'<span class="bad">'+esc(st.error||'error')+'</span>'):'';
      var tr=document.createElement('tr'); tr.innerHTML='<td><input id="c'+i+'" type="checkbox"'+(was[i]?' checked':'')+' style="width:auto"></td><td>'+esc(r.ref)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.price_text)+'</td><td>'+label+(r.on_sale?' <span class="bad">sale – check</span>':'')+(r.converted&&!$('lnotconv').checked?' <span class="bad">converted by a currency app – not a list price</span>':'')+(r.odd?' <span class="bad">'+esc(r.odd)+'</span>':'')+'</td>'; tb.appendChild(tr); });
  }
  function check(){
    if(!payload||payload.kind!=='listing'||!tokenOf()) return Promise.resolve();
    return post({dry:1}).then(function(x){ var j=x[1]; if(x[0]===409&&j.error==='unknown_site'){ unknownSite(j,function(){ check().catch(function(){}) }); return; }
      if(x[0]===409&&j.error==='confirm_unlike_name'){ unlikeSite(j,function(){ check().catch(function(){}) }); return; } if(!j.ok||!j.rows){ $('out').textContent='Check failed: '+(j.error||x[0]); return; }
      var map={}; j.rows.forEach(function(s){ map[s.ref]=s });
      lrows.forEach(function(r,i){ var s=map[r.ref]; r.isNew=!!(s&&s.new); if(s&&s.left_out){ var e=$('c'+i); if(e) e.checked=false; } }); checked=true;
      if(j.conversion){ convWhy(j.conversion); lrows.forEach(function(r,i){ if(!r.converted){ r.converted=true; var e=$('c'+i); if(e) e.checked=false; } }); }
      render(lrows.map(function(r){return map[r.ref]})); $('out').textContent='';
      $('lnote').textContent=j.repeat_of_run?'These are the same watches at the same prices as capture run '+j.repeat_of_run+': the next page may not have loaded. Check before saving.':''; })
      .catch(function(e){ $('out').textContent='Check failed: '+e; throw e; });
  }
  function fillListing(p){ payload=p; checked=false; lrows=p.items.map(function(it){return {ref:it.ref,name:it.name,price_text:it.price_text,product_url:it.product_url,on_sale:!!it.on_sale,converted:!!it.converted||!!p.converted_page,odd:oddRow(it),isNew:false}});
    $('lnotconv').checked=false; $('lconv').hidden=true; if(p.converted_page) convWhy(p.converted_page);
    $('f').hidden=true; $('listing').hidden=false; $('lurl').textContent=p.url; $('lmarket').value=p.market||''; $('ltoken').value=$('token').value;
    $('lsize').textContent=lrows.length+' watches'+(p.shop_variants&&p.shop_variants>lrows.length?' (of '+p.shop_variants+' listed by the shop; the others have no usable code)':'')+', page copy '+Math.round((p.html||'').length/1024)+' KB';
    $('lfew').textContent=p.page_count&&lrows.length<p.page_count/2?'Only '+lrows.length+' of the '+p.page_count+' watches this page says it holds were read. Load them all first (scroll down or press "view more"), then capture again; or save these and capture the rest later.':'';
    render(null); check().catch(function(){}); }
  function convWhy(why){ $('lconv').hidden=false; $('lconvwhy').textContent='Converted prices: '+why+'. These are not list prices. Switch the shop to the country whose currency it really uses (and choose that market), or tick below if the brand sets these prices itself.'; }
  /* Clocks, accessories and very low prices are often not watches: start unticked. */
  function oddRow(it){ var n=String(it.name||'');
    if(/\\b(?:clocks?|table clock|horloge|pendule|wanduhr|tischuhr|magnet-uhr|wecker|caps?|hats?|books?|pouch|watch (?:box|roll)|(?:leather|travel|watch) case|key ?rings?|cufflinks?|t-shirt|hoodie|mugs?|gift card|winder)\\b/i.test(n)) return 'not a watch? check';
    var d=String(it.price_text||'').replace(/[^\\d.,'’]/g,'').replace(/[.,]\\d{1,2}$/,'').replace(/[^\\d]/g,'');
    if(d&&parseInt(d,10)<100) return 'price under 100 – not a watch?';
    /* List prices are round: odd cents (3784.86) are usually an exchange-rate conversion. */
    var c=String(it.price_text||'').replace(/[^\\d.,]+$/,'').match(/\\d[.,](\\d{2})$/);
    if(c&&c[1]!=='00') return 'odd cents – converted price? check';
    return ''; }
  $('lnotconv').addEventListener('change',function(){ lrows.forEach(function(r,i){ var e=$('c'+i); if(e&&r.converted) e.checked=$('lnotconv').checked; }); render(null); check().catch(function(){}); });
  $('lall').addEventListener('change',function(){ lrows.forEach(function(r,i){ $('c'+i).checked=$('lall').checked }) });
  $('ltoken').addEventListener('change',function(){ check().catch(function(){}) }); $('lmarket').addEventListener('change',function(){ check().catch(function(){}) });
  $('lsave').addEventListener('click',function(){
    if(saving||$('lsave').disabled||!payload||payload.kind!=='listing') return;
    if(!$('lmarket').value){ $('out').innerHTML='<span class="bad">Choose the market first.</span>'; return; }
    if(!tokenOf()){ $('out').innerHTML='<span class="bad">Enter the capture token first.</span>'; return; }
    saving=true; $('lsave').disabled=true;
    $('out').textContent='Sending…';
    (checked?Promise.resolve():check()).then(function(){ if(!checked&&!confirm) return [0,{unknownPending:1}]; return post(); }).then(function(x){ var j=x[1]; if(j.unknownPending){ saving=false; $('lsave').disabled=false; return; }
      if(x[0]===409&&j.error==='unknown_site'){ saving=false; $('lsave').disabled=false; unknownSite(j,function(){ $('lsave').click() }); return; }
      if(x[0]===409&&j.error==='confirm_unlike_name'){ saving=false; $('lsave').disabled=false; unlikeSite(j,function(){ $('lsave').click() }); return; }
      if(!j.ok||!j.rows){ saving=false; $('lsave').disabled=false; $('out').innerHTML='<span class="bad">Not saved: '+esc(j.error||x[0])+'</span>'; return; }
      if(!j.saved){ saving=false; $('lsave').disabled=false; } else { $('lsave').textContent='Saved – reload the brand page to capture again'; }
      var map={}; j.rows.forEach(function(s){ map[s.ref]=s });
      $('out').innerHTML='<span class="'+(j.failed?'bad':'ok')+'">Saved '+j.saved+', not saved '+j.failed+'.</span>';
      var bad=j.rows.filter(function(s){return !s.ok}).map(function(s){return s.ref+': '+s.error}).join('\\n');
      if(bad) $('out').appendChild(document.createTextNode('\\n'+bad));
    }).catch(function(e){ saving=false; $('lsave').disabled=false; $('out').textContent='Failed: '+e; });
  });
  function fillDiag(p){ payload=p; $('f').hidden=true; $('listing').hidden=true; $('diag').hidden=false; var h=''; try{ h=new URL(p.url).hostname }catch(e){} $('dhost').textContent=h; $('durl').textContent=p.url+' – page copy '+Math.round((p.html||'').length/1024)+' KB'; $('dtoken').value=$('token').value; $('dsend').disabled=false; $('dsend').textContent='Send page'; }
  $('lwrong').addEventListener('click',function(){ if(payload) fillDiag({kind:'diagnose',url:payload.url,html:payload.html,title:payload.title}); $('dnote').value='Collection page read wrongly'; });
  $('dsend').addEventListener('click',function(){
    if(saving||$('dsend').disabled||!payload) return;
    var token=($('dtoken').value||$('token').value).trim(); if(!token){ $('out').innerHTML='<span class="bad">Enter the capture token first.</span>'; return; }
    try{ localStorage.setItem('tt-capture-token',token) }catch(e){}
    saving=true; $('dsend').disabled=true; $('out').textContent='Sending…';
    fetch('/api/capture/diagnose',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({url:payload.url,html:payload.html,title:payload.title,note:$('dnote').value})})
      .then(function(r){return r.json().then(function(j){return [r.status,j]})})
      .then(function(x){ var j=x[1]; saving=false; if(j.ok){ $('dsend').textContent='Sent'; $('out').innerHTML='<span class="ok">Sent for review ('+esc(j.host)+'). Nothing was saved as a price.</span>'; } else { $('dsend').disabled=false; $('out').innerHTML='<span class="bad">Not sent: '+esc(j.error||x[0])+'</span>'; } })
      .catch(function(e){ saving=false; $('dsend').disabled=false; $('out').textContent='Failed: '+e; });
  });
  function fill(p){ if(p&&p.kind==='diagnose'){ fillDiag(p); return; } if(p&&p.kind==='listing'){ $('diag').hidden=true; fillListing(p); return; } payload=p; $('url').value=p.url||''; $('ref').value=p.ref||''; $('price').value=p.price_text||''; $('tax').value=p.tax_text||'';
    $('size').textContent='Page copy: '+Math.round((p.html||'').length/1024)+' KB'; }
  window.addEventListener('message',function(ev){ if(ev.source!==window.opener||!ev.data||ev.data.type!=='tt-capture')return; fill(ev.data.payload); });
  if(window.opener){ try{ window.opener.postMessage('tt-capture-ready','*') }catch(e){} }
  $('paste').addEventListener('input',function(){ try{ fill(JSON.parse($('paste').value)) }catch(e){} });
  $('f').addEventListener('submit',function(ev){ ev.preventDefault();
    if(saving) return;
    if(!payload){ $('out').innerHTML='<span class="bad">No page data yet: use the bookmarklet on a brand page.</span>'; return; }
    var token=$('token').value.trim(); try{ localStorage.setItem('tt-capture-token',token) }catch(e){}
    var body=Object.assign({},payload,{ref:$('ref').value,price_text:$('price').value,tax_text:$('tax').value,market:$('market').value||null,
      brand_name:payload.brand_name||null,confirm_site:confirm,create:$('create').checked?1:0,brand:$('brand').value||null,name:$('name').value||null,family:$('family').value||null});
    saving=true; $('sbtn').disabled=true;
    $('out').textContent='Sending…';
    fetch('/api/capture',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)})
      .then(function(r){return r.json().then(function(j){return [r.status,j]})})
      .then(function(x){ var j=x[1]; if(j.brand&&!$('brand').value) $('brand').value=j.brand; if(j.ok&&j.reference&&!$('brand').value) $('brand').value=String(j.reference).split('/')[0]; if(x[0]===409&&j.error==='unknown_site'){ saving=false; $('sbtn').disabled=false; unknownSite(j,function(){ $('f').dispatchEvent(new Event('submit',{cancelable:true})) }); return; } if(j.ok){ $('sbtn').textContent='Saved – reload the brand page to capture again'; } else { saving=false; $('sbtn').disabled=false; } $('out').innerHTML=j.ok?'<span class="ok">Saved.</span>':'<span class="bad">Not saved.</span>'; $('out').appendChild(document.createTextNode('\\n'+JSON.stringify(j,null,2))); })
      .catch(function(e){ saving=false; $('sbtn').disabled=false; $('out').textContent='Failed: '+e; });
  });
})();
</script></body></html>`;
}
