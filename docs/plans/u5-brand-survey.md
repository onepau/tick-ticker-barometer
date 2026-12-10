# Unit 5: brand survey for the price tracker

Researched 6 November 2026. Research only: no code, nothing loaded into D1. Companion file: `u5-reference-candidates.csv` (163 rows: 118 carried over, 40 new, 5 Rolex and Panerai examples).

## Columns

`u5-reference-candidates.csv` has one row per reference. The review columns are on the left.

| Column | Meaning |
| --- | --- |
| `brand`, `family`, `ref_code` | Brand, collection and the brand's reference number |
| `verified` | `FALSE` on every row. Paul sets it to `TRUE` once he has checked the row; it imports as a checkbox in Numbers, Excel and Google Sheets |
| `name` | Model name as shown on the site |
| `price_ch`, `price_fr`, `price_uk`, `price_us` | List price as a plain number in major units, no symbol and no thousands separator. The currency is implied by the market: CHF, EUR, GBP and USD. CH, FR and UK prices are shown with tax where the site says so; US prices exclude sales tax where the site says so (Breitling is the only brand that states it on the page). Blank means no page in that market. `POR` means the page exists but shows no price (price on request, or not available online) |
| `price_seen_on` | Date the prices were read from the page (`2026-11-06`) |
| `material`, `diameter_mm` | Case material and diameter. Blank where the page does not say, or where the case is not round |
| `url_ch`, `url_fr`, `url_uk`, `url_us` | Product page in each market. Blank means not sold there, missing from the sitemap, or not reached |
| `price_source` | `official` (default), `retailer:<domain>` or `manual` |
| `notes` | Short facts separated by semicolons |

How the prices were filled: from the pages saved on 6 November 2026 (JSON-LD, microdata or the visible price text), not from new requests. Spot checks against the survey figures agreed for ten sample references. The Rolex and Panerai example prices come from retailers and carry `price_source` `retailer:`.

## Method and etiquette

- `robots.txt` fetched first for every candidate. Product and collection pages were fetched only where `User-agent: *` does not disallow them.
- One request at a time per domain, 3 seconds apart, user agent `tick-ticker-price-research/1.0 (+https://tick-ticker.com)`. No personal email anywhere.
- Where a site answered 403 (a block), the brand was dropped. No cookie replay, no user agent change, no headless browser.
- Bulk URL checking was done by Haiku subagents (one per brand, about 80 to 110 requests each). Lead checks: one spot check per brand of a sampled product URL (HTTP 200, price visible) and a re-check of the three blocked sites.
- "Price in server HTML" means the price text appears in the response to a plain `curl`, so a plain `fetch` in a Worker should work.

## Result in one line

Round 1 kept seven brands and dropped five as bot-blocked. After Paul's decisions (Hamilton removed by Paul; Oris, Montblanc, Bell & Ross and Grand Seiko added): **Omega (CH only), Cartier, Longines, Tissot, Breitling, Rado, Oris and Grand Seiko are in the CSV**. Montblanc is blocked. Bell & Ross is rate-limited and not verified. Rolex and Panerai are covered through retailers (see "Rolex and Panerai options"). Every brand in the CSV serves prices in server HTML, so no JavaScript rendering is needed.

## Survey table

| Brand           | Prices published (CH / FR / UK / US)                                                                                                                  | `robots.txt` for product pages                                                                                                                                                      | Price in server HTML or JS                                                                                                    | Bot protection seen                                                    | Recommendation                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Omega           | CH yes (CHF). FR, UK, US not reached: `/fr-fr/`, `/en-gb/` and `/en-us/` all redirect to `/en-ch/` (geo redirect, `first_visit_auto_redirect` cookie) | `User-agent: *` then `Allow: /`. No sitemap line; `/sitemap.xml` is 404                                                                                                             | Server HTML (`span.price` "CHF 6’600" plus JSON-LD offers)                                                                    | Akamai Bot Manager cookies; no block in about 36 requests              | **Keep, CH only for now.** FR, UK and US need a decision from Paul (see open questions). Fetch for CH         |
| Cartier         | Yes in all four (CHF, EUR, GBP, USD)                                                                                                                  | Allowed. Disallowed: `/*/api`, `/*/search?q=*`, `/search/`, filter query strings (`prefn`, `cgid`, `dwvar`). Sitemap in robots                                                      | Server HTML plus JSON-LD in all four. US URLs end in `.html`                                                                  | Akamai and captcha strings in scripts; no challenge served             | **Keep. Fetch.** Pasha and Drive families show no products in the CH listing HTML, so they are not in the CSV |
| Longines        | Yes in all four                                                                                                                                       | `Allow: /`. Disallowed: `*?filter_*`, `*/reserve/*`, `*/gallery/*`, `*/watch-configurator/*`, `*/graphql?*=*`                                                                       | Server HTML plus JSON-LD offers. Do not call the GraphQL endpoint (disallowed)                                                | Akamai script loaded; no block in about 95 requests                    | **Keep. Fetch.** CH is `/fr-ch/` (no English CH path). FR sitemap is empty, so FR URLs were built from slugs  |
| Tissot          | Yes in all four                                                                                                                                       | No rule covers product pages. Disallowed: `/*cart*`, `/*search*`, `/*prefn*`, `/*start`, `view=grid`                                                                                | Server HTML plus JSON-LD offer                                                                                                | Cloudflare CDN, reCAPTCHA on forms only; no block                      | **Keep. Fetch.** CH is `/fr-ch/`. Top of range is thin (PRX Carbone at CHF 965 is the highest seen)           |
| Breitling       | Yes in all four                                                                                                                                       | Allowed on `/ch-en/`, `/fr-fr/`, `/gb-en/`, `/us-en/`. Disallowed: other country paths, `/*?interest=`, `/*/my-account/*/`. `Content-Signal: ai-train=no, search=yes, ai-input=yes` | Server HTML plus JSON-LD. Pages also embed a Saleor pricing state; no endpoint called                                         | Cloudflare passive challenge script on every page; no challenge served | **Keep. Fetch.** JSON-LD `priceValidUntil` was 2026-11-13, so do not use it as the observation date           |
| Rado (swap)     | Yes in all four. CH is `/fr_ch/` (`/en_ch/` returns 404)                                                                                              | Only `/catalogsearch/` disallowed                                                                                                                                                   | Server HTML. Read the displayed `<span class="price">`; on some GB pages `data-price-amount` differs from the displayed price | Akamai Bot Manager cookies; no block                                   | **Keep. Fetch.** Fewer references in CH and FR sitemaps                                                       |
| Oris (added) | Yes in all four. CH shows a price on 11 of 20 sampled models (the others say "not available online"), same for FR and UK; US prices all 20 | `User-agent: *` allows only locale prefixes (`/en-*`, `/de-CH`, `/fr-FR`, `/fr-CH`, `/$`, `/sitemap.xml`) then `Disallow: /`. Only `/de-CH/`, `/fr-FR/`, `/en-GB/`, `/en-US/` used | Server HTML plus `itemprop` microdata | None seen in about 114 requests | **Keep. Fetch.** Models without an online price keep their URL; expect no-price cells for about 9 of 20 outside the US |
| Grand Seiko (added) | CH, FR yes for all 20. UK and US yes for 17 of 20; three Masterpiece pieces (SBGD201, SBGD202, SBGZ003) show "Available at the Grand Seiko Boutiques" with no price | Empty rule set under `User-agent: *` (nothing disallowed) | Server HTML | None seen (Azure Front Door headers only) in about 90 requests | **Keep. Fetch.** Paths `/ch-fr`, `/fr-fr`, `/uk-en`, `/us-en` |
| Montblanc (added) | Not verified | Product pages not disallowed for `*`. Disallows `*pid=`, `*cgid=`, `*filter=`, `/*?q=`, `/api`, `*/search/*` | Not reachable | Every content request (sitemap index, homepage) was reset at the edge (HTTP/2 stream reset, curl error 92, no body). Not a 403, but effectively blocked | **Blocked, no rows.** Protocol and headers not changed. Paul to decide: retry later or drop |
| Bell & Ross (added) | FR and US homepages show card prices in server HTML (FR e.g. 4 300 €, US e.g. $4,500); CH and UK not fetched | `Allow: /`; no product-page disallow (cart, checkout, account, sorted or multi-filter collections disallowed) | Server HTML at card level; product pages not verified | Shopify behind Cloudflare. **HTTP 429** (`local_rate_limited`, `retry-after: 60`) after about 14 requests at one every 3 s | **Rate-limited (429, retry-after 60); not verified, retry in unit 6 at 1 request per minute.** No rows in the CSV. `/agents.md` is mentioned in robots.txt and was not read |
| Rolex           | Not verified: 403 on the product page and the market home page                                                                                        | Allowed for generic bots (disallows search, wishlist, dealer pages, `/content/rolex/`). `Crawl-delay: 2`                                                                            | Not reachable                                                                                                                 | 403 to a plain, honestly labelled request                              | **Drop** (blocked). Rolex is also not known for publishing list prices online                                 |
| Tudor           | Not verified: 403 on a product page and on `/en`                                                                                                      | Allowed (disallows `*?q=`, `*/search`, `*/wishlist`)                                                                                                                                | Not reachable                                                                                                                 | 403                                                                    | **Drop** (blocked)                                                                                            |
| TAG Heuer       | Not verified: 403 on `/ch/en/` and `/ch/en/watches`                                                                                                   | Crawl-delay 5. Disallows `/*pid*`, `/*cgid*`, `/*search*`, `/Product-Show/` and others                                                                                              | Not reachable                                                                                                                 | 403                                                                    | **Drop** (blocked)                                                                                            |
| IWC             | Not verified: `robots.txt` itself returns 403 (Akamai "Access Denied")                                                                                | Unknown                                                                                                                                                                             | Not reachable                                                                                                                 | Akamai block                                                           | **Drop** (blocked)                                                                                            |
| Panerai         | Not verified: `robots.txt` itself returns 403 (Akamai "Access Denied")                                                                                | Unknown                                                                                                                                                                             | Not reachable                                                                                                                 | Akamai block                                                           | **Drop** (blocked)                                                                                            |

Zenith and Hublot return 403 on `robots.txt` and were not pursued. Bell & Ross and Montblanc are covered in the table above. Hamilton (round 1 swap) was surveyed, passed all checks, and was then removed by Paul.

## Tax and currency

Paul's brief: CH, FR and UK prices include tax, US prices exclude it.

| Brand                            | What the pages say                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Breitling                        | Confirmed on page: CH "VAT Incl.", FR "TVA incluse", UK "VAT Incl.", US "Excl. Sales Tax"                                        |
| Rado                             | Price keys are incl. tax on UK, FR and CH; US script uses excl.-tax keys (inferred from Magento config, not checked at checkout) |
| Cartier, Omega, Longines, Tissot, Oris, Grand Seiko | Not stated on product pages. Cart strings suggest tax included outside the US. Needs a manual check                              |

All US list prices at these brands are very likely pre-sales-tax, as expected, but only Breitling states it on the page.

## Rolex and Panerai options

The official sites (rolex.com, panerai.com) block plain requests: 403 on Rolex product and home pages, 403 on Panerai `robots.txt` (Akamai). We do not work around that (no user-agent spoofing, no headless browser, no cookie replay). Options that stay within the rules, researched 6 November 2026:

**(a) Retailers publishing the brand's price.**

| Retailer | Markets | robots.txt | Price in server HTML | Verdict |
| --- | --- | --- | --- | --- |
| `www.watches-of-switzerland.co.uk` | UK | `User-agent: *` `Allow: /`; disallows `/cart`, `/search`, `/checkout`, `/my-account`, `/login`, `*q=` | Yes (`productPrice` span and JSON). Rolex pages say "Suggested retail price inclusive of V.A.T."; Panerai pages carry no RRP label | **Best source for UK, both brands.** About 212 Rolex URLs in its product sitemap |
| `www.bucherer.com` | CH, FR, US (`/ch/en`, `/fr/en`, `/us/en`) | Disallows `*/search*`, `/*?prefn=`, `/*?pid=`, `/*?cgid=`, `/*?context=`; product pages allowed | Yes for Rolex and Panerai, not "price on request". Does not call the price an RRP (assumption) | **Best source for CH, FR and US.** `/fr/` and `/us/` URLs are not in the sitemap but resolve; one product ID (Luminor Due 1316-095-1) showed different prices across locales that did not match the CH watch, so verify the reference on every locale page |
| `www.watchesofswitzerland.com` (US) | US | Same rules as UK | Not tested: HTTP 429 twice | Not usable without clearance |
| `pisa1940.com` | EU | Shopify defaults | Not tested: HTTP 429 | Not used |
| `www.wempe.com` | CH, FR, UK | `robots.txt` 403 (Akamai) | n/a | Blocked, not used |
| `www.jurawatches.co.uk`, Mappin and Webb | UK | Jura: Shopify defaults, product URL 404; Mappin and Webb: `robots.txt` redirects, not followed | n/a | Not used |

**(b) Manual capture.** Paul opens rolex.com or panerai.com for the market, notes the displayed price, takes a screenshot showing date and URL, and enters price, currency, tax basis and reference. About 1 minute per reference per market; for 3 references over 4 markets, about 24 captures. Workable quarterly and after January increases. Use it as the US cross-check and for anything the retailers do not list.

**(c) Press office or price list.** No public press or price-list contact found for either brand (Panerai lists customer-service routes only). Normally via accreditation or a PR agency per market. Nobody was contacted.

**Recommendation.**

| Brand | CH | FR | UK | US |
| --- | --- | --- | --- | --- |
| Rolex | retailer:www.bucherer.com | retailer:www.bucherer.com | retailer:www.watches-of-switzerland.co.uk | retailer:www.bucherer.com, with manual cross-check |
| Panerai | retailer:www.bucherer.com | retailer:www.bucherer.com | retailer:www.watches-of-switzerland.co.uk | retailer:www.bucherer.com, with manual cross-check |

Before relying on retailer prices as "official list prices", Paul should check 4 or 5 references on rolex.com and panerai.com in his own browser (for example UK Submariner Date against GBP 9,500) to confirm that the retailers match the brand's price. Retailer prices are retailer-published, not brand-published, and unit 6 should record that in `price_sources`.

**CSV.** Five example rows (Rolex Submariner Date 126610LN, Oyster Perpetual 36 126000, Datejust 36 126234; Panerai PAM01312, PAM00753) are marked "Example, Paul to confirm" with retailer URLs and the prices seen. Paul adds the rest. The new `price_source` column holds `official` (default), `retailer:<domain>` or `manual`.

## Pilot recommendation for unit 6

None of the kept brands needs JavaScript for prices, so there is no genuine JS-rendered pilot. Suggested pilots:

1. **Static: Cartier.** Four markets with consistent JSON-LD, 20 references, 18 with a US URL, no block seen. Good test of locale parsing (`CHF 7,000`, `8,300€`, `£7,250`, `$7,800`).
2. **Second pilot: Breitling** (four markets, VAT labelled on the page, JSON-LD) if Paul wants to stay on plain `fetch`. Omega would exercise the market-redirect problem (FR, UK and US redirect to CH) but edges towards working around a redirect, so Paul should decide that first.

## Open questions for Paul

1. **Montblanc.** Retry later (one slow request) or drop?
2. **Bell & Ross.** Retry in unit 6 at 1 request per minute, or drop?
3. **Omega FR, UK and US.** CH only, as decided.
4. **Rolex and Panerai.** Accept retailer prices (Bucherer, Watches of Switzerland UK) as the source, after Paul's check against the brand sites?
5. **Oris and Grand Seiko gaps.** Rows with no online price are kept, as instructed; expect empty price cells in unit 6.
6. Out-of-stock references (several Longines pages) are kept, as instructed.

## Caveats on the CSV

- URLs were fetched with HTTP 200 and matched on reference code by the subagents. I re-checked one URL per brand for the first seven brands (all 200, price visible); Oris, Grand Seiko and the Rolex and Panerai example URLs were checked by the subagents only.
- Blank URL cells mean the model is not sold in that market, was missing from the sitemap, or returned 404. Rows with gaps are kept.
- `diameter_mm` is blank for rectangular or square cases; dimensions are in `notes`. `material` is blank where the page does not state it.
- Oris references were picked from the sitemap by judgement, not from a bestseller list. Grand Seiko names are descriptive, taken from product copy.
- Prices are in the `price_*` columns, read from pages saved on 6 November 2026. They are list prices as displayed that day and have not been checked against a second source.

## Addendum, 7 December 2026: Alpina, Arnold & Son, Armin Strom, Anonimo

Surveyed on 7 December 2026 with the usual etiquette (user agent `tick-ticker-price-research/1.0`, no cookies, no retry of a refusal). New rows are in `u5-reference-candidates.csv` (41 rows, `price_seen_on` 2026-12-07). The upserts for these brands alone are in `apps/prices/seed/references_add_2026-12_four_brands.sql`, for the later remote load. `alpina-x-angels` was not touched.

| Brand | Prices published | `robots.txt` | Route | References |
| --- | --- | --- | --- | --- |
| Arnold & Son (`www.arnoldandson.com`) | CH, FR, UK, US, all in one page (one URL per watch, no market paths, no geo redirect). Example 1GLBS.M02A.C672S: CHF 21,100, EUR 25,200, GBP 22,200, USD 27,000 | Only `/wp/wp-admin/` disallowed | **Brand adapter** (`arnold-son`), four markets from one page | 15 |
| Armin Strom (`arminstrom.com`) | CH only from a plain fetch | Only wp-admin, upload logs and `?add-to-cart=` disallowed | **Brand adapter, CH only** (`armin-strom`); FR, UK, US by bookmarklet | 11 |
| Alpina (`alpinawatches.com`) | CH (CHF) seen on the collection page. FR and UK paths exist (`/fr-fr/`, `/en-gb/`); there is no US path | Empty file (no rules) | **Not yet capturable**: see below. Bookmarklet until an adapter can be built | 15, CH price only, no URLs |
| Anonimo (`anonimo.com`) | Not seen | `Allow: /`; cart, checkout, account, filters disallowed | **Not surveyed**: see below | 0 |

**Arnold & Son.** Each watch page embeds every market's suggested retail price in an Alpine component, `price({ 'price_chf': 21100, 'price_eur_20': 25200, 'price_gbp': 22200, 'price_usd_no_vat': 27000, ... })`, in whole currency units. The adapter takes `price_chf`, `price_eur_20` (French VAT, 20 %), `price_gbp` and `price_usd_no_vat`. The page names the keys but not the tax basis in text (the tooltip says "Suggested retail price"), so the tax labels are inferred from the key names: CH, FR and UK incl. VAT, US excl. sales tax. The reference is on the page ("Reference: 1GLBS.M02A.C672S"). Two oddities: the HM London Skyline pages show one fixed line, "£15,000 excl. taxes", and no other market (kept as a UK-only row; the adapter refuses it for the other markets); a few other models show no price at all (recorded as price on request). The sitemap lists 83 watch URLs. Range seen: CHF 16,000 (Nebula 38) to CHF 73,700 (Ultra-Thin Tourbillon red gold).

**Armin Strom.** The site uses the WooCommerce "Price Based on Country" plugin: the price is swapped in the browser after load, by visitor country. A plain fetch sees only the page's default price, CHF on 13 of the 14 watches tried (two of them show no price). The exception is the Tribute 1 Sandstein, which shows USD by default; its row is not in the CSV and the adapter returns an error for it rather than a converted figure. We did not try to steer the geolocation, so FR, UK and US are bookmarklet-only, and the bookmarklet shows whatever price the visitor's own country gets. Two watches (Orbit First Edition, Minute Repeater Resonance) show no price and are not in the CSV. Material is blank where the page does not state it plainly.

**Alpina and Anonimo (blocked by a rate limit, not surveyed fully).** Both are Shopify stores. After three or four page requests at 4 to 8 seconds apart, both answered HTTP 429 (`local_rate_limited`, `retry-after: 60`), and kept answering 429 for HTML pages for more than 30 minutes while sitemaps still returned 200. That is not a 403 and no block, but retrying faster would be working around it, so I stopped. Consequences:

- **Alpina.** I had saved one collection page (`/collections/all-watches`, CHF, 36 variants with SKU, name and price) before the limit. The 15 Alpina rows come from it: SKU as the reference, CHF price only, no URLs because the handle-to-SKU pairing could not be checked on product pages. Collaboration pieces (Watch Angels, Fratello, Route du Rhum and others) are left out. No product page, FR or UK page was read, so there is no fixture and no adapter. The language paths include `/fr-fr/` and `/en-gb/`, and the site has no US path. Prices on the shop are probably tax-inclusive, but the page does not say.
- **Anonimo.** Only the homepage and the product sitemap (about 15 watches, plus straps) were read. The watches have no visible reference code in what I saw (`/products/epurato-steel`, `/products/nautilo-classic`, `/products/militare-automatic-vintage` and so on), so there are no rows.
- **For the fetcher.** The Worker's minimum gap of 3 seconds is likely to trigger the same 429 on these two Shopify stores (Bell & Ross showed the same pattern). A run on them needs a gap of 60 seconds or more per request, which for 15 references and four markets is about an hour. `polite-fetch.ts` records a 429 on `robots.txt` as a budget stop, not a block.
- **Retailers.** I did not check Bucherer or Watches of Switzerland for these four brands (Alpina and Arnold & Son publish their own prices; Armin Strom and Anonimo not checked).

Follow-up: with a quiet IP and one request per minute, save one Alpina product page per market and one Anonimo product page, then write the two adapters.

## Addendum, 7 December 2026: Breguet, Blancpain, Bovet Fleurier, Bremont

Surveyed on 7 December 2026 with the usual etiquette (user agent `tick-ticker-price-research/1.0`, one request at a time, no cookies, no retry of a refusal). `bovet-1822` was not touched. The upserts for the two brands with references are in `apps/prices/seed/references_add_2026-12_b_brands.sql`, for the later remote load.

| Brand | Own site | `robots.txt` | Route chosen | References |
| --- | --- | --- | --- | --- |
| Breguet (`www.breguet.com`) | Not reachable: HTTP/2 stream reset (`INTERNAL_ERROR`) on `/` and `/robots.txt`; the same two requests over HTTP/1.1 timed out with no bytes | Not readable | **Retailer: Bucherer** (`www.bucherer.com`), CH and FR; no US price; no UK | 15 |
| Blancpain (`www.blancpain.com`) | Same as Breguet | Not readable | **Retailer: Bucherer**, CH, FR (see below) and US | 16 |
| Bovet Fleurier (`www.bovet.com`) | WordPress site with no prices: the Fleurier collection page and the 19Thirty page carry no price, only "Inquiry" and "contact us" | `Crawl-delay: 10` (honoured) | **No public prices**; no references added | 0 |
| Bremont (`www.bremont.com`) | Shopify; prices are shown (the home page lists GBP prices, for example Altitude MB Meteor £4,600) | Allows product pages | **Not captured yet**: HTTP 429 | 0 |

**Breguet and Blancpain.** Both sites reset or hang the connection for a plain client with an honest user agent. That is a bot wall, so I did not try other user agents, headless browsers or cookies, and surveyed no further. The Rolex and Panerai route applies: a retailer that publishes the brand's suggested retail price, with the price counting only once the reference has a manual capture from the brand's own site (`price_snapshots_countable`). Bucherer lists 64 Breguet and 110 Blancpain (Fifty Fathoms) watches in its CH product sitemap, among 425 Breguet and Blancpain watches in all. Each page shows "Suggested retail price inclusive of V.A.T." (CH, FR; the US page has no tax wording, so US is read as excluding sales tax by convention). Watches of Switzerland UK lists neither brand (checked in its product sitemap: 0 of 8 MB of URLs, against 213 for Rolex), so there is no UK source. Bovet is not on Bucherer or Watches of Switzerland either.

- The references (ref codes such as `5527TI/GA/TW0`, `5100-1140-O52A`) and CH prices come from the Bucherer CH collection pages (`/ch/en/watches/breguet`, `/ch/en/watches/blancpain`), which carry reference, name and price for 48 watches each. The CSV rows have the CH price as listed and a FR or US price only where I opened the page (Breguet 5527TI/GA/TW0 FR €32,500; Blancpain 5100-1140-O52A US $12,500). CH 27,700 / FR 32,500 for the same Breguet is a plain price difference between the markets; nothing is converted.
- **Breguet in the US:** the Bucherer US page for 5527TI/GA/TW0 has a state price of 0 and no visible price, so Bucherer US does not sell Breguet. No US URLs were added; the adapter records such a page as `unavailable`. One page checked; the others are assumed alike.
- **Blancpain in France:** the FR page for 5100-1140-O52A (`/fr/en/watches/blancpain/fifty-fathoms/1297-194-5.html`, which is in the sitemap) served a collection page with no product, so it is an error, not a price. FR URLs are kept for every Blancpain row because the sitemap lists them; expect some FR gaps in the first run.
- Adapter: the existing `bucherer` adapter, now also for `breguet` and `blancpain`. The reference comes from the page state (`Ref.:5527TI/GA/TW0`) when the meta description does not carry it, and the price paragraph may have no "Price " label. Currency and pricebook are checked per market and the visible price is checked against the state, as for Rolex.

**Bovet Fleurier.** No prices on the official site, none at Bucherer or Watches of Switzerland. Marked "no public prices". The `robots.txt` has only `Crawl-delay: 10`.

**Bremont.** The home page (one request) shows prices in GBP at the root path, and the site has `/en-us` (USD), `/en-au`, `/en-ca`, `/en-ae`, `/en-hk` and `/en-th` paths; there is no CH or FR path in the hreflang list, so CH and FR are probably not available except through the retailers. Product handles look like `alt39-dt-ss-bk-b`. The first product request, five seconds after the home page, got HTTP 429 (`local_rate_limited`), and so did the next four, which I had batched too eagerly; that is more than the two I allow. I stopped and did not retry. No product page was read, so there is no fixture, adapter or reference row, and the handle-to-reference-code pairing is unverified. Bucherer lists 132 Bremont URLs and could serve CH, FR and US, but it was not checked. Same follow-up as Alpina and Anonimo: with a quiet IP and one request per minute, save one product page for the root (UK) and `/en-us` (US) paths, then write the adapter. Paul to decide whether UK and US from Bremont's own site and CH and FR from Bucherer is wanted.

### Bucherer France check (7 December 2026, later)

The first test capture failed on two French pages, so all 31 Breguet and Blancpain Bucherer FR addresses were checked, one every 6 seconds. 13 show the watch; 18 redirect to the collection page because Bucherer France does not sell that reference (the same item number works in CH). Those 18 FR addresses were removed from the candidate list and are deactivated remotely by `apps/prices/seed/deactivate_2026-12-07_bucherer_fr.sql`. FR coverage is now Breguet 5 of 15 and Blancpain 8 of 16.

The stored tax wording ("Suggested retail price inclusive of V.A.T.") was left as it is: `tax_label` is page evidence, and public pages print the market's own wording ("including VAT" / "excluding sales tax").

## Addendum, 8 December 2026: Carl F. Bucherer, Chopard, Corum

Surveyed on 8 December 2026 with the usual etiquette (user agent `tick-ticker-price-research/1.0`, one request at a time, at least 5 seconds apart, no cookies, no 429 and no retry). New rows are in `u5-reference-candidates.csv` (24 rows, `price_seen_on` 2026-12-08). The upserts for these two brands alone are in `apps/prices/seed/references_add_2026-12_c_brands.sql`, for the later remote load. No other brand's row was touched.

| Brand | Prices published | `robots.txt` | Route | References |
| --- | --- | --- | --- | --- |
| Carl F. Bucherer (`www.carl-f-bucherer.com`) | CH, FR (euro), UK, US, all in one page per watch, as "Recommended retail price" | Drupal defaults; `/node/*`, `/search/`, `/user/` and admin paths disallowed; watch pages allowed | **Brand adapter** (`carl-f-bucherer`), four markets from one page | 10 |
| Chopard (`www.chopard.com`) | CH (`fr-ch`), FR (`fr-fr`), UK (`en-gb`), US (`en-us`): one page per market, each in its own currency | Search, basket, account and filter parameters disallowed; no `Crawl-delay` | **Brand adapter** (`chopard`), one page per market | 14 |
| Corum (`www.corum-watches.com`, `corum.ch`) | Not reachable | `corum-watches.com`: `Crawl-delay: 10` only (honoured) | **None yet**: see below | 0 |

**Carl F. Bucherer (brand site, not the retailer).** The watch brand's own site still publishes prices; it does not redirect to bucherer.com. The brand and the Bucherer retailer are related but separate sources: this brand uses `brand:www.carl-f-bucherer.com`, so its prices count without a manual capture. (The retailer's own pages for this brand were not checked.) Every watch page serves all regions' prices as data attributes on one element, `data-price-CH`, `-EU`, `-GB`, `-US` (plus CN, HK, MO, JP, TW), which the site's script picks from by the visitor's country. The adapter reads the attributes the page serves and steers nothing. Notes:

- FR is read from the euro price (`data-price-EU`). The site has no France-specific price, so it is the euro-area price.
- The page says only "* Recommended retail price": no tax wording for any market, so `tax_label` is empty. Example, Manero AutoDate 00.10915.03.13.01: CHF 12,800, EUR 11.900 (the dot is a thousands separator), GBP 11,050, USD 14,500.
- A region with no price holds "Price on request" (for example HK, TW, and GB on one Manero MoonPhase); the adapter records that as `price_on_request` for the four markets.
- References come from pages opened on 8 December (ten, across Manero, Heritage and Patravi). The product sitemap lists about 3,000 URLs; the English watch pages with a reference code number      253 (many are colour or strap variants of the same model), so more references can follow once Paul agrees the range.
- The site is multi-language (`/en/`, `/de/`, `/fr/` …) but not multi-market, so all four market addresses in the CSV are the same English page.

**Chopard.** Salesforce Commerce Cloud. A watch page is `/<locale>/watch/<ref>.html`. The same watch (278559-3001, Happy Sport 36 mm) in the four markets: CHF 8,510, EUR 9,790, GBP 8,300, USD 10,300. The main price is in `data-gtmdata` (item id, currency, price), in the `variationPrice` element and in the visible text, and the adapter requires all three to agree. The tax wording is in the basket summary, not next to the price: "TVA incl." (FR, CH), "INCL. TAXES" (UK) and "EXCL. TAXES" (US). The 14 references come from the `/en-gb/watches` listing (UK price and variant data) and the product sitemaps, where all four locale addresses exist for each; only 278559-3001 was opened in all four markets, so the other 13 have a UK price in the CSV; their CH, FR and US prices are blank until the first run. Chopard has other locales for Switzerland (`de-ch`, `it-ch`); `fr-ch` is used. Not included: Mille Miglia (not on the first page of the listing), jewellery and accessories.

**Corum.** `www.corum-watches.com` answers HTTP 401 "Authentication required" for every page, including the home page (the file `robots.txt` alone is served). `corum.ch` fails its TLS certificate check from this machine (`unable to get local issuer certificate`); I did not bypass either. Bucherer returns 404 for `/ch/en/watches/corum` and Watches of Switzerland has no page I could find (two guessed paths on the US site; the UK sitemap was not searched), so no retailer route is known. Corum prices exist in the trade press (for example Admiral 36, CHF 13,900), but that is not an official list. Marked: no references, no adapter. For Paul: open corum.ch in your own browser; if it shows prices to you, the host can be added to `MANUAL_HOSTS` for the bookmarklet.

## Addendum, 8 December 2026: De Bethune

Surveyed on 8 December 2026 with the usual etiquette (user agent `tick-ticker-price-research/1.0`, one request at a time, 6 seconds or more apart, no cookies, no 429, no retry). Nine requests in all. No reference rows, adapter or seed were added; `louis-vuitton-x-de-bethune` and every other brand's rows were not touched.

| Brand | Prices published | `robots.txt` | Route | References |
| --- | --- | --- | --- | --- |
| De Bethune (`www.debethune.ch`; `debethune.com` serves the same file) | **None.** Collection and product pages carry no price, no "price on request" wording and no `Offer` data (Yoast schema graph only). Retailers are listed on `/retailers/` | `User-agent: *` with no rules, and a sitemap index | **No public prices on the brand site** | 0 |
| Bucherer (`www.bucherer.com`) | CH listing `/ch/en/watches/de-bethune` shows CHF prices (for example DB28 xs Sea Tourbillon CHF 118,900; DB25 xs Silver Moon CHF 183,800) across the DB Kind of Two, DB25, DB27 and DB28 collections; 15 product links on the first page | Not re-read (covered by the earlier batches) | Retailer only; **cannot be counted** | 0 |

- **Brand site.** WordPress. `watch-sitemap.xml` lists the watches, but many of those URLs now answer 302: the DB28 Aiguille d'Or goes to `/heritage/` and the DB25 Moon Phase to `/historical-catalog/`, so the sitemap includes retired models. Current pieces (for example `/collections/db28/swordfish/`) return 200 with a reference-style model code (DB28GS) and no price. Nothing is swapped in by country; there is simply no price. The site has no country paths.
- **Bucherer.** The listing page shows De Bethune with CHF prices. Under migration 0008/0009 a `retailer:*` price counts only when the same reference also has a manual `brand:*` capture with status `ok`. The De Bethune site shows no price to anyone, so no such capture can exist, and Bucherer prices would be stored but never published. I therefore added no references. Whether Bucherer FR or US also list the brand was not checked.
- **Watches of Switzerland.** Not checked. The brand is not among the UK retailer's usual independents; if Paul wants a UK source, one product-sitemap search is the next step.
- **Marked: no public prices.** The brand does not publish list prices. A report line for De Bethune could say "price on request".

For Paul: if you want De Bethune in the report anyway, the choice is to count Bucherer's CH (and possibly FR and US) prices as the brand's suggested retail price without a brand-site capture. That needs a rule change in `price_snapshots_countable` (an allowlist of brands whose retailer prices count), which I have not made. Otherwise the brand stays out.

## Addendum, 8 December 2026: Ebel, Eberhard & Co., Eterna

Surveyed on 8 December 2026 with the usual etiquette (user agent `tick-ticker-price-research/1.0`, one request at a time, 6 seconds or more apart, no cookies, no 429, no 403, no retry). About 10 pages per brand. New rows are in `u5-reference-candidates.csv` (24 rows, `price_seen_on` 2026-12-08); the upserts for Ebel and Eterna alone are in `apps/prices/seed/references_add_2026-12_e_brands.sql`, for the later remote load. No other brand's row was touched.

| Brand | Prices published | `robots.txt` | Route | References |
| --- | --- | --- | --- | --- |
| Ebel (`www.ebel.com`) | **US only**, USD, on one storefront (`/us/en/`) | Account, cart, search and filter paths disallowed; product pages allowed | **Brand adapter** (`ebel`), US | 16 |
| Eberhard & Co. (`www.eberhard-co-watches.ch`) | **None** | Yoast defaults, nothing disallowed for watches | **No public prices** | 0 |
| Eterna (`www.eterna.com`; `eterna.ch` redirects) | **CH only**, CHF | `Allow: /`, lightbox parameters disallowed | **Brand adapter** (`eterna`), CH | 8 |

**Ebel.** Salesforce Commerce Cloud, run by Movado Group, with a single storefront (`EbelUS-Site`): every address is `/us/en/shop-watches/<name>-<ref>.html`, the hreflang list points at movado.com, and there is no CH, FR or UK path. A country selector (eShopWorld) lists CHF for most of Europe and sets `esw.currency=CHF` for a Swiss visitor, but the page we fetch still carries USD in its own markup. A selector figure would be a conversion, not a list price, so only the US market is captured and nothing is converted. Findings:

- The reference is the sku in the JSON-LD (`1216461`; `1216442A` has a letter). The JSON-LD has no offer. The price is the visible `<span class="value" itemprop="price">`, whose `content` is sometimes `2050.0` and sometimes the formatted text; the adapter reads the visible text and checks the number when it is bare.
- No tax wording on the page, so `tax_label` is empty (US list prices are before sales tax by convention).
- 16 references from the shop-all-watches listing (Brasilia, Wave, 1911, Sport Classic; USD 2,050 to 5,900). Four product pages were opened (1216461, 1216442A, 1216197, 1216575) and match the listing; the other 12 have the listing price and a product address taken from the listing links, not opened.
- Bucherer and Watches of Switzerland were not checked for Ebel; without CH, FR and UK on the brand site there is no brand capture to count them against.

**Eberhard & Co.** WordPress (Elementor, WooCommerce product post type). Product pages (for example Chrono 4 Géant 31060.4, 156 URLs in the product sitemap) show the reference, features and "Ask for information" and "Find a retailer": no price, no `Offer` data, no "price on request" wording. Bucherer CH returns 404 for `/ch/en/watches/eberhard` and `/eberhard-co`. Watches of Switzerland not checked. Marked: **no public prices**; no references, adapter or seed.

**Eterna.** Wix Stores. The collection page (`/the-collection`) lists 20 products in CHF; each product page serves CHF in the JSON-LD offer and the shop state. Findings:

- Wix can show a visitor other currencies in the browser; those are conversions, so only CH is captured. The site is not multi-market (no FR, UK or US prices).
- The JSON-LD sku is a placeholder (`0001`, `0026`). The reference ("Ref: 1291.78.51.1430") is in the description and is what the adapter checks. Slugs are unreliable: `/product-page/eternity` is the Lady Kontiki Automatic Diver 38 mm (1280.41.66.1733).
- 8 references, each page opened (CHF 1,090 to 3,950). The other 12 products on the collection page were not opened (page budget), so they have no reference code yet.
- No tax wording on the page, so `tax_label` is empty.

## Code and data (Ebel, Eterna)

- Two adapters (`ebel.ts`, `eterna.ts`), registered in `index.ts` and `ADAPTER_BY_HOST`; four trimmed fixtures cut from the fetched pages (not re-fetched through `save-fixture.ts`); 11 test cases (Ebel 6, Eterna 5): the captured market, uncaptured markets refused, wrong reference, disagreeing price, empty page. `MANUAL_HOSTS` unchanged: all three brand sites answer an honest user agent.

## Addendum, 9 December 2026: Favre Leuba, Franck Muller, Frédérique Constant

Surveyed on 9 December 2026 (user agent `tick-ticker-price-research/1.0`, one request at a time, 6 seconds or more apart, no cookies, no 429, no retry of any 403). Fourteen requests in all. **No reference rows, adapter or seed were added for any of the three**; `favre-bulle`, `frederiqe-constant` and every other brand's rows were not touched.

| Brand | Prices published | `robots.txt` | Route | References |
| --- | --- | --- | --- | --- |
| Favre Leuba (`www.favreleuba.com`; `favre-leuba.com` does not connect) | **Not reachable.** Home page and sitemap answer HTTP 403 with a Cloudflare "Just a moment" challenge | Readable: `Allow: /`, `/*store/`, `/_store/` and `/emailer/` disallowed. Pages other than `robots.txt` are challenged | **Bookmarklet proposed** (`MANUAL_HOSTS`), no references yet | 0 |
| Franck Muller (`www.franckmuller.com`, Squarespace) | **None.** Collection and watch pages show no price, no `Offer` data and no "price on request" wording; the call to action is "Boutique Appointment" | Only config, search, account and API paths and format parameters disallowed | **No public prices on the brand site** | 0 |
| Frédérique Constant (`www.frederiqueconstant.com`) | **Not reachable.** Even `robots.txt` answers HTTP 403 with the Cloudflare challenge | Not readable | **Bookmarklet proposed** (`MANUAL_HOSTS`), no references yet | 0 |

- **Favre Leuba and Frédérique Constant.** Both sit behind a Cloudflare bot challenge. I stopped at the first 403 and did not try other user agents, the challenge page or a browser. I could not see whether either site shows a price to a person, so that is for Paul to check: both hosts are now in `MANUAL_HOSTS` so the bookmarklet works there, but nothing is captured until he uses it. The bookmarklet can add a reference that is not yet in the registry, so no reference list is needed first.
- **Franck Muller.** 14 current-collection watch pages are listed in the sitemap beside about 190 news pages; none carries a price. Marked **no public prices**. `www.franckmuller.com` is therefore not in `MANUAL_HOSTS`.
- **Bucherer (CH listing, one request each).** `/ch/en/watches/favre-leuba` returns 404: not sold. `/ch/en/watches/franck-muller` lists about ten models with no price ("Price on request"). `/ch/en/watches/frederique-constant` lists 116 products with CHF prices (for example Classics Moonphase Date CHF 1,760), but the page is rendered in the browser for most of them and its product numbers (`1263-774-2`) are Bucherer's own, not the brand's reference codes (`FC-330…`), so I could not verify a reference code from it. Under migrations 0008 and 0009 a Bucherer price counts only after a manual capture on the brand site, which is the bookmarklet step above. Watches of Switzerland was not checked.
- **Next step if Paul confirms Frédérique Constant shows prices:** capture 10 to 20 references through the bookmarklet in CH, FR, UK and US (or hand over the reference list), then add a brand adapter only if the site later admits automated visits.

## Code and data (Favre Leuba, Franck Muller, Frédérique Constant)

Two hosts added to `MANUAL_HOSTS` (`www.frederiqueconstant.com`, `www.favreleuba.com`) with one test. No adapter, fixture, CSV row or seed file.
