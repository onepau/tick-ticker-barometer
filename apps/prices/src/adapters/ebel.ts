// Ebel (www.ebel.com, Salesforce Commerce Cloud, run by Movado Group). The site has
// one storefront, "EbelUS-Site": every address is /us/en/shop-watches/<name>-<ref>.html.
// There is no CH, FR or UK path. A country selector (eShopWorld, "esw") lets a visitor
// pick a country and currency in the browser, and the selector lists CHF for most of
// Europe, but the page we fetch always carries USD in its own markup and the cookie
// set for a Swiss visitor does not change it. A converted figure is not a list price,
// so only the US market is captured; for any other market this adapter returns an
// error ("currency USD on page") and never converts.
// The reference is the sku in the page's JSON-LD Product ("sku": "1216461", also
// 1216442A with a letter). The JSON-LD has no offer; the price is the visible
//   <span class="value" itemprop="price" content="2050.0">  $2,050.00
// whose content attribute is sometimes the bare number and sometimes the formatted
// text, so the visible text is read and cross-checked with the number when it is bare.
// The page shows no tax wording, so taxLabel is null (US prices are before sales tax).
// robots.txt (8 Dec 2026): account, cart, search and filter paths disallowed; product
// pages allowed; no Crawl-delay.

import { match1, snippetAround, textOf } from "../extract.ts";
import { amountMinorFromJson, parsePrice } from "../parse.ts";
import { notFound, sameRef, type Adapter } from "./types.ts";

export const ebel: Adapter = {
  key: "ebel",
  hosts: ["www.ebel.com"],
  kind: "brand",
  brands: ["ebel"],
  parse(html, ref, market, currency) {
    const sku = match1(html, /<script type="application\/ld\+json">[\s\S]*?"sku":\s*"([^"]+)"/) ?? match1(html, /itemprop="productID" content="([^"]+)"/);
    const pageCurrency = match1(html, /<meta itemprop="priceCurrency" content="([A-Z]{3})"/);
    const priceBlock = match1(html, /(<span class="value" itemprop="price" content="[^"]*">[\s\S]{0,80}?<\/span>)/);
    const evidence = [snippetAround(html, '"@type": "Product"', 400), priceBlock].filter((p): p is string => !!p);
    const extra = { refSeen: sku, taxLabel: null };
    if (sku === null) return notFound(currency, "no product data on the page", evidence, extra);
    if (!sameRef(sku, ref.refCode)) return notFound(currency, `reference ${ref.refCode} not found on the page (page has ${sku})`, evidence, extra);
    if (pageCurrency !== null && pageCurrency !== currency) {
      return notFound(currency, `currency ${pageCurrency} on page, expected ${currency} (the site has a US storefront only)`, evidence, extra);
    }
    if (priceBlock === null) return notFound(currency, "no price on the page", evidence, extra);
    const visible = textOf(priceBlock);
    const shown = parsePrice(visible, currency);
    if (shown?.kind !== "price") return notFound(currency, `price not readable: ${visible}`, evidence, extra);
    if (shown.currency && shown.currency !== currency) return notFound(currency, `visible price ${visible} is not in ${currency}`, evidence, extra);
    const attr = match1(priceBlock, /content="([\d.]+)"/);
    if (attr !== null && amountMinorFromJson(attr, currency) !== shown.amountMinor) {
      return notFound(currency, `price attribute ${attr} disagrees with visible price ${visible}`, evidence, extra);
    }
    return { status: "ok", amountMinor: shown.amountMinor, currency, priceText: visible, taxLabel: null, refSeen: sku, evidenceParts: evidence };
  },
};
