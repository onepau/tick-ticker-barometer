// Armin Strom (arminstrom.com, no www: www redirects). One WooCommerce page per
// watch, /watch-collections/<slug>/, the same for every market. Prices are set per
// visitor country by the "Price Based on Country" plugin, which swaps the price in
// the browser after load (ajax geolocation). A plain fetch therefore sees only the
// page's default price, in CHF for almost every watch (seen 7 Dec 2026), so this
// adapter reads the CH market only. FR, UK and US are not in the page; they go to
// the bookmarklet. We do not try to steer the geolocation.
// Where a page's default is not CHF (the Tribute 1 Sandstein shows USD), the result
// is an error for CH, never a converted figure.
// The reference is the meta product:retailer_item_id ("Ref. ST25-TRI.41"); the price
// is meta product:price:amount (whole units) and the span.wcpbc-price text
// ("CHF 32’000"). Watches without a price have an empty wcpbc-price span and are
// recorded as unavailable. No tax wording on the page.
// robots.txt (7 Dec 2026): only wp-admin, uploads logs and ?add-to-cart= disallowed.

import { match1 } from "../extract.ts";
import { parseStorefront } from "./storefront.ts";
import { notFound, type Adapter } from "./types.ts";

const meta = (html: string, name: string) =>
  match1(html, new RegExp(`<meta property="${name}" content="([^"]*)"`));

export const arminStrom: Adapter = {
  key: "armin-strom",
  hosts: ["arminstrom.com"],
  kind: "brand",
  brands: ["armin-strom"],
  parse(html, ref, market, currency) {
    if (market !== "CH")
      return notFound(
        currency,
        "the page carries only the default (CH) price; other markets load by visitor country",
      );
    const span = match1(
      html,
      /(<span class="wcpbc-price [^"]*"[^>]*>[\s\S]*?<span class="wcpbc-placeholder[^>]*><\/span><\/span>)/,
    );
    const sku =
      meta(html, "product:retailer_item_id")?.replace(/^Ref\.\s*/i, "") ?? null;
    const amount = meta(html, "product:price:amount");
    const cur = meta(html, "product:price:currency");
    if (
      span !== null &&
      amount === null &&
      !/woocommerce-Price-amount/.test(span)
    ) {
      return {
        status: "unavailable",
        amountMinor: null,
        currency,
        priceText: null,
        taxLabel: null,
        refSeen: sku,
        evidenceParts: [span],
        message: "no price shown on the page",
      };
    }
    return parseStorefront(html, ref.refCode, currency, {
      offer: () =>
        sku === null && amount === null
          ? null
          : {
              sku,
              price: amount,
              currency: cur,
              availability: meta(html, "product:availability"),
              raw: `<meta product:price:amount="${amount}" currency="${cur}" ref="${sku}">`,
            },
      visible: () => span,
    });
  },
};
