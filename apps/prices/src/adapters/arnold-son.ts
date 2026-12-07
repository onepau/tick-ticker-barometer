// Arnold & Son (www.arnoldandson.com). One page per watch serves all four markets:
// /collections/<collection>/<slug>/ (WordPress). There is no per-market path, and
// no geo redirect. The page embeds every market's suggested retail price in one
// Alpine component, x-data="price({ 'price_chf': 21100, 'price_eur_20': 25200,
// 'price_gbp': 22200, 'price_usd_no_vat': 27000, ... })", in whole currency units.
// Which key belongs to which market:
//   CH price_chf (Swiss VAT included), FR price_eur_20 (French VAT, 20 %),
//   UK price_gbp (VAT included), US price_usd_no_vat (before sales tax).
// The reference is shown as "Reference: 1GLBS.M02A.C672S" under Technical
// Specifications. A few pages (a London edition) have no embedded object but one
// fixed line such as "£15,000 excl. taxes"; that figure is read when its currency
// is the market's, otherwise the page is an error for that market.
// A page with neither is recorded as price_on_request.
// robots.txt (7 Dec 2026): only /wp/wp-admin/ is disallowed.

import { match1, textOf } from "../extract.ts";
import { parsePrice } from "../parse.ts";
import { notFound, sameRef, type Adapter } from "./types.ts";
import type { MarketCode } from "@baromontres/shared";

const KEY: Record<MarketCode, string> = {
  CH: "price_chf",
  FR: "price_eur_20",
  UK: "price_gbp",
  US: "price_usd_no_vat",
};

export const arnoldSon: Adapter = {
  key: "arnold-son",
  hosts: ["www.arnoldandson.com"],
  kind: "brand",
  brands: ["arnold-son"],
  parse(html, ref, market, currency) {
    const text = textOf(match1(html, /(Technical Specifications[\s\S]{0,600})/) ?? "");
    const refSeen = text.match(/Reference:\s*([A-Z0-9][A-Z0-9.\-]*)/)?.[1] ?? null;
    if (refSeen === null) return notFound(currency, "no reference on the page");
    if (!sameRef(refSeen, ref.refCode)) {
      return notFound(currency, `reference ${ref.refCode} not found on the page (page has ${refSeen})`, [], { refSeen });
    }
    const obj = match1(html, /(x-data="price\(\{[^}]*\}\)")/);
    if (obj !== null) {
      const raw = match1(obj, new RegExp(`'${KEY[market]}':\\s*(\\d+)`));
      if (raw === null) return notFound(currency, `no ${KEY[market]} in the page's price data`, [obj], { refSeen });
      return { status: "ok", amountMinor: Number(raw) * 100, currency, priceText: `${KEY[market]}: ${raw}`, taxLabel: market === "US" ? "excl. sales tax" : "incl. VAT", refSeen, evidenceParts: [obj] };
    }
    const fixed = match1(html, /<span class="sr-only">Price:<\/span>\s*<div>\s*(<span>[^<]*<\/span>)\s*<\/div>/);
    if (fixed === null) {
      return { status: "price_on_request", amountMinor: null, currency, priceText: null, taxLabel: null, refSeen, evidenceParts: [] };
    }
    const shown = parsePrice(textOf(fixed), currency);
    if (shown?.kind !== "price") return notFound(currency, `price line not readable: ${textOf(fixed)}`, [fixed], { refSeen });
    if (shown.currency && shown.currency !== currency) {
      return notFound(currency, `fixed price ${textOf(fixed)} is not in ${currency}`, [fixed], { refSeen });
    }
    return { status: "ok", amountMinor: shown.amountMinor, currency, priceText: textOf(fixed), taxLabel: /excl/i.test(fixed) ? "excl. taxes" : null, refSeen, evidenceParts: [fixed] };
  },
};
