// Carl F. Bucherer (www.carl-f-bucherer.com, Drupal). One page per watch,
// /en/watches/<collection>-<ref with dashes>, with no market path and no geo
// redirect (the site's languages are en, de, fr, es, ru, ja; hreflang has no market).
// The page carries every region's recommended retail price as data attributes on the
// first <div class="current-price" ...>, which the site's script then picks from by
// the visitor's country:
//   data-price-CH ["CHF","74,500",""], data-price-EU ["EUR","71.000",""] (dot as
//   thousands separator), data-price-GB ["GBP","61,800",""], data-price-US ["USD","75,500",""]
// plus CN, HK, MO, JP and TW. A region without a price holds {"no_price":"Price on
// request"}. Which key is which market: CH CH, FR EU (the euro-area price, the same
// for France as for any euro market), UK GB, US US. We read the attributes the page
// itself serves; nothing is converted and no market is steered.
// The page says only "* Recommended retail price": no tax wording, so taxLabel is null.
// The reference is in the og:title ("Manero AutoDate 00.10915.03.13.01").
// robots.txt (8 Dec 2026): /node/*, /search/, /user/ and admin paths disallowed;
// watch pages allowed.
//
// Carl F. Bucherer is the watch brand; the Bucherer retailer (www.bucherer.com) is a
// separate source and is not used for this brand.

import { decodeEntities, match1, snippetAround } from "../extract.ts";
import { notFound, sameRef, type Adapter } from "./types.ts";
import type { MarketCode } from "@baromontres/shared";

const KEY: Record<MarketCode, string> = { CH: "CH", FR: "EU", UK: "GB", US: "US" };

/** "74,500" or "71.000" (whole units, either separator as thousands) to a number. */
function wholeUnits(s: string): number | null {
  const digits = /^\d{1,3}(?:[.,]\d{3})*$/.test(s) ? s.replace(/[.,]/g, "") : null;
  return digits === null ? null : Number(digits);
}

export const carlFBucherer: Adapter = {
  key: "carl-f-bucherer",
  hosts: ["www.carl-f-bucherer.com"],
  kind: "brand",
  brands: ["carl-f-bucherer"],
  parse(html, ref, market, currency) {
    const title = decodeEntities(match1(html, /<meta property="og:title" content="([^"]*)"/) ?? "");
    const refSeen = title.match(/(\d{2}\.\d{5}\.\d{2}\.\d{2}\.\d{2})\s*$/)?.[1] ?? null;
    if (refSeen === null) return notFound(currency, "no reference in the page title");
    if (!sameRef(refSeen, ref.refCode)) {
      return notFound(currency, `reference ${ref.refCode} not found on the page (page has ${refSeen})`, [], { refSeen });
    }
    const tag = match1(html, /(<div class="current-price"[^>]*>)/);
    if (tag === null) return notFound(currency, "no price element on the page", [], { refSeen });
    const evidence = [tag, snippetAround(html, "Recommended retail price", 60)].filter((p): p is string => !!p);
    const attr = match1(tag, new RegExp(`data-price-${KEY[market]}="([^"]*)"`));
    if (attr === null) return notFound(currency, `no data-price-${KEY[market]} on the page`, evidence, { refSeen });
    const value = decodeEntities(attr);
    if (/Price on request/i.test(value)) {
      return { status: "price_on_request", amountMinor: null, currency, priceText: "Price on request", taxLabel: null, refSeen, evidenceParts: evidence };
    }
    const [cur, amount] = (() => {
      try {
        const a = JSON.parse(value) as unknown;
        return Array.isArray(a) ? [String(a[0]), String(a[1])] : [null, null];
      } catch {
        return [null, null];
      }
    })();
    if (cur === null || amount === null) return notFound(currency, `price data not readable: ${value}`, evidence, { refSeen });
    if (cur !== currency) return notFound(currency, `currency ${cur} on page, expected ${currency}`, evidence, { refSeen });
    const units = wholeUnits(amount);
    if (units === null) return notFound(currency, `amount not readable: ${amount}`, evidence, { refSeen });
    return { status: "ok", amountMinor: units * 100, currency, priceText: `${cur} ${amount}`, taxLabel: null, refSeen, evidenceParts: evidence };
  },
};
