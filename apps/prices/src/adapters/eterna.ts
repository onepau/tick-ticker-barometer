// Eterna (www.eterna.com, Wix Stores; www.eterna.ch redirects here). One page per
// watch, /product-page/<slug>, with no market path. The page serves CHF: the JSON-LD
// offer ("priceCurrency":"CHF","price":"3100") and the shop state ("formattedPrice":
// "CHF3,100.00") agree. Wix can show a visitor other currencies in the browser; those
// are conversions, so only the CH market is captured and any other market is an error.
// The JSON-LD sku is a placeholder ("0001"), so the reference is read from the
// description ("Ref: 1291.78.51.1430"). Slugs are not reliable (the page at
// /product-page/eternity is the Lady Kontiki Automatic Diver 38 mm): the reference on
// the page is what is checked. No tax wording on the page, so taxLabel is null.
// robots.txt (8 Dec 2026): Allow: /, only lightbox parameters and two partials disallowed.

import { decodeEntities, match1, snippetAround, textOf } from "../extract.ts";
import { amountMinorFromJson, parsePrice } from "../parse.ts";
import { notFound, sameRef, type Adapter } from "./types.ts";

export const eterna: Adapter = {
  key: "eterna",
  hosts: ["www.eterna.com"],
  kind: "brand",
  brands: ["eterna"],
  parse(html, ref, market, currency) {
    const desc = match1(html, /data-hook="info-section-description"[^>]*>([\s\S]{0,300})/);
    const refSeen = desc ? decodeEntities(textOf(desc)).match(/Ref[:.]?\s*([0-9A-Za-z][0-9A-Za-z.\-/]*)/)?.[1] ?? null : null;
    const offer = match1(html, /("offers":\{"@type":"Offer"[^}]*\})/);
    const evidence = [snippetAround(html, "info-section-description", 220), offer].filter((p): p is string => !!p);
    const extra = { refSeen, taxLabel: null };
    if (refSeen === null) return notFound(currency, "no reference on the page", evidence, extra);
    if (!sameRef(refSeen, ref.refCode)) return notFound(currency, `reference ${ref.refCode} not found on the page (page has ${refSeen})`, evidence, extra);
    if (offer === null) return notFound(currency, "no offer on the page", evidence, extra);
    const cur = match1(offer, /"priceCurrency":"([A-Z]{3})"/);
    if (cur !== currency) return notFound(currency, `currency ${cur ?? "none"} on page, expected ${currency} (the site serves CHF only)`, evidence, extra);
    const price = match1(offer, /"price":"([\d.]+)"/);
    const amountMinor = amountMinorFromJson(price, currency);
    if (amountMinor === null) return notFound(currency, "no price in the product data", evidence, extra);
    const shownText = match1(html, /"formattedPrice":"([^"]+)"/);
    const shown = shownText ? parsePrice(shownText, currency) : null;
    if (shown?.kind === "price" && shown.amountMinor !== amountMinor) {
      return notFound(currency, `shop price ${shownText} disagrees with product data ${price}`, evidence, extra);
    }
    return { status: "ok", amountMinor, currency, priceText: shownText ?? `${cur} ${price}`, taxLabel: null, refSeen, evidenceParts: evidence };
  },
};
