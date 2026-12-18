// Chopard (www.chopard.com, Salesforce Commerce Cloud). One page per watch and per
// market: /<locale>/watch/<ref>.html with CH = fr-ch, FR = fr-fr, UK = en-gb,
// US = en-us (CH also has de-ch and it-ch; the price is the same page template).
// Each locale serves its own currency and no geo redirect was seen.
// The main product's price is in three places that must agree:
//   - data-gtmdata on <div class="page master" data-action="Product-Show">:
//     {"item_id":"278559-3001","currency":"GBP","price":"8300.00",...}
//   - <div class="prices"> ... <span class="value variationPrice" content="8300.00">
//   - the visible text in the same block ("£ 8,300.00", "$10,300", "€ 9,790", "CHF 8,510").
// The tax wording is not next to the price: it sits in the basket summary on every
// page, <p class="text-label">INCL. TAXES / FREE DELIVERY</p> (UK), "EXCL. TAXES /
// FREE DELIVERY" (US), "TVA incl. / Livraison gratuite" (FR, CH).
// robots.txt (8 Dec 2026): search, basket, account and filter parameters disallowed;
// watch pages allowed; no Crawl-delay.

import { decodeEntities, match1, snippetAround, textOf } from "../extract.ts";
import { amountMinorFromJson, parsePrice } from "../parse.ts";
import { notFound, sameRef, type Adapter } from "./types.ts";

interface Gtm {
  item_id?: string;
  currency?: string;
  price?: string;
}

export const chopard: Adapter = {
  key: "chopard",
  hosts: ["www.chopard.com"],
  kind: "brand",
  brands: ["chopard"],
  parse(html, ref, market, currency) {
    const gtmRaw = match1(html, /data-action="Product-Show"[^>]*data-gtmdata="([^"]*)"/);
    let gtm: Gtm | null = null;
    try {
      gtm = gtmRaw ? (JSON.parse(decodeEntities(gtmRaw)) as Gtm) : null;
    } catch {
      gtm = null;
    }
    const refSeen = gtm?.item_id ?? null;
    const prices = match1(html, /(<div class="prices">[\s\S]*?<\/div>\s*<\/div>)/);
    const tax = match1(html, /<p class="text-label">\s*((?:INCL|EXCL|TVA)[^<]*?)\s*(?:\/[^<]*)?<\/p>/i);
    const taxLabel = tax ? textOf(tax).trim() : null;
    const evidence = [snippetAround(html, "data-action=\"Product-Show\"", 400), prices, tax ? `<p class="text-label">${tax}</p>` : null].filter((p): p is string => !!p);
    const extra = { refSeen, taxLabel };
    if (!gtm || refSeen === null) return notFound(currency, "no product data on the page", evidence, extra);
    if (!sameRef(refSeen, ref.refCode)) {
      return notFound(currency, `reference ${ref.refCode} not found on the page (page has ${refSeen})`, evidence, extra);
    }
    if (gtm.currency !== currency) return notFound(currency, `currency ${gtm.currency ?? "none"} on page, expected ${currency}`, evidence, extra);
    const amountMinor = amountMinorFromJson(gtm.price, currency);
    if (amountMinor === null) return notFound(currency, "no price in the product data", evidence, extra);
    const content = match1(prices ?? "", /class="value variationPrice" content="([\d.]+)"/);
    if (content !== null && amountMinorFromJson(content, currency) !== amountMinor) {
      return notFound(currency, `price element ${content} disagrees with product data ${gtm.price}`, evidence, extra);
    }
    const visible = prices ? textOf(prices) : null;
    const shown = visible ? parsePrice(visible, currency) : null;
    if (shown?.kind === "price") {
      if (shown.currency && shown.currency !== currency) return notFound(currency, `visible price ${visible} is not in ${currency}`, evidence, extra);
      if (shown.amountMinor !== amountMinor) return notFound(currency, `visible price ${visible} disagrees with product data`, evidence, extra);
    }
    return { status: "ok", amountMinor, currency, priceText: visible, taxLabel, refSeen, evidenceParts: evidence };
  },
};
