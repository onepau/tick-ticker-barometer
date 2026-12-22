/**
 * /prices/galaxy: the price galaxy page. The 3D view is an extra: the page also lists the ten
 * cheapest and ten dearest watches as plain HTML, which is all a visitor without WebGL or
 * JavaScript sees. Served only while PRICES_PUBLIC is on, for brands with prices_public = 1.
 */
import {
  MARKET_NAME,
  TAX_TEXT,
  formatMoney,
  getFxSnapshot,
  listPublicLatestPrices,
  listPublicPriceIndex,
} from "@baromontres/shared/price-public";
import { buildGalaxy, type Galaxy, type GalaxyStar } from "../galaxy/layout.ts";
import { crumbs, escapeHtml, layout } from "./html.ts";
import { breadcrumbLd, type Page } from "./pages.ts";
import { METHODOLOGY_PATH } from "./price-pages.ts";

export const GALAXY_PATH = "/prices/galaxy";

export async function loadGalaxy(db: D1Database, today: string): Promise<Galaxy> {
  const [rows, prices, fx] = await Promise.all([
    listPublicPriceIndex(db),
    listPublicLatestPrices(db),
    getFxSnapshot(db, today),
  ]);
  return buildGalaxy(rows, prices, fx);
}

const CSS = `
.gx{position:relative;margin:6px 0 0;background:radial-gradient(120% 90% at 30% 15%,#1b4f8c 0,#123a66 34%,#0a2140 78%);color:#fcfbf8;border-radius:3px;overflow:hidden}
.gx[hidden]{display:none}
.gx-stage{position:relative;height:min(78svh,760px);min-height:560px}
.gx canvas{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair}
.gx canvas+canvas{pointer-events:none}
.gx-panel{position:absolute;left:0;right:0;bottom:0;padding:44px 20px 14px;background:linear-gradient(transparent,#0a2140e6 34%);pointer-events:none}
.gx-panel a{pointer-events:auto}
.gx-panel p{margin:0}
#gx-of{font-family:var(--label);font-size:12px;letter-spacing:.06em;color:#d8cfb8}
#gx-name{font-family:var(--serif);font-size:clamp(19px,2.4vw,26px);line-height:1.2;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#gx-price{font-family:var(--serif);font-size:clamp(34px,5vw,56px);line-height:1.1;font-variant-numeric:tabular-nums;margin-top:4px}
#gx-where,#gx-more,.gx-foot{font-size:14px;color:#e7e1d3}
#gx-more{color:#d8cfb8;font-size:13px}
.gx-foot{display:flex;gap:18px;flex-wrap:wrap;margin-top:5px!important}
main .gx a{color:#fcfbf8;text-decoration:underline;text-underline-offset:3px}
.gx-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 20px 16px;background:#0a2140}
.gx-bar button,.gx-bar select{font-family:var(--sans);font-size:14px;min-height:40px;padding:8px 14px;border-radius:2px;border:1px solid #d8cfb880;background:transparent;color:#fcfbf8;cursor:pointer}
.gx-bar select option{color:#211c15}
.gx-bar #gx-fly{background:#fcfbf8;color:#123a66;border-color:#fcfbf8;font-weight:500}
.gx-bar [hidden]{display:none}
.gx-bar label{display:flex;align-items:center;gap:8px;font-size:13px;color:#e7e1d3}
.gx-bar .gx-slide{flex:1 1 220px}
.gx-bar input{width:100%;min-height:32px;accent-color:#d8cfb8}
.gx :focus-visible{outline:2px solid #fcfbf8;outline-offset:2px}
@media(max-width:560px){.gx-bar{display:grid;grid-template-columns:1fr 1fr}.gx-bar #gx-fly,.gx-bar label{grid-column:1/-1}.gx-bar label select{flex:1}}
@media(min-width:820px){.gx-panel{padding:60px 28px 18px}.gx-bar{padding:12px 28px 18px}}
`;

const longDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function table(caption: string, stars: GalaxyStar[], g: Galaxy): string {
  const rows = stars
    .map((s) => {
      const p = s.prices[0]!;
      return `<tr><td>${escapeHtml(g.brands[s.b]!.name)}</td><td><a href="/prices/${escapeHtml(s.slug)}">${escapeHtml(s.name)}</a></td><td class="num">${escapeHtml(formatMoney(p.amount, p.currency))}</td><td>${escapeHtml(MARKET_NAME[p.market])}, ${TAX_TEXT(p.market !== "US")}</td></tr>`;
    })
    .join("");
  return `<div class="tablewrap"><table class="data"><caption>${caption}</caption><thead><tr><th scope="col">Brand</th><th scope="col">Watch</th><th scope="col" class="num">List price</th><th scope="col">Market</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export async function galaxyPage(db: D1Database, origin: string, today: string): Promise<Page> {
  const g = await loadGalaxy(db, today);
  const n = g.stars.length, b = g.brands.length;
  const converted = g.stars.filter((s) => s.prices[0]!.currency !== "CHF").length;
  const title = "The price galaxy";
  const lead = n
    ? `${n.toLocaleString("en-GB")} ${n === 1 ? "watch" : "watches"} from ${b} ${b === 1 ? "brand" : "brands"}, placed by list price. Each star is a reference and each constellation a brand.`
    : "No public prices yet.";
  const view = n
    ? `<section class="gx" id="galaxy" aria-label="Price galaxy" hidden>
  <div class="gx-stage"><canvas aria-hidden="true"></canvas><canvas aria-hidden="true"></canvas>
    <div class="gx-panel"><p id="gx-of"></p><p id="gx-name"></p><p id="gx-price"></p><p id="gx-where"></p><p id="gx-more"></p>
      <p class="gx-foot"><span id="gx-ref"></span><a id="gx-link" href="/prices">Price history</a></p></div></div>
  <div class="gx-bar"><button type="button" id="gx-fly">Fly to the dearest</button>
    <button type="button" id="gx-less">Cheaper</button><button type="button" id="gx-plus">Dearer</button>
    <label class="gx-slide">Price<input type="range" id="gx-at" min="0" max="${n - 1}" value="0" step="1"></label>
    <label>Brand<select id="gx-brand"><option value="">Choose</option></select></label></div>
</section>
<p class="small">Depth is the list price on a logarithmic scale, so each tenfold rise is the same distance. A star uses the Swiss price in francs, including VAT, where there is one.${
        converted
          ? ` ${converted === 1 ? "One watch has" : `${converted.toLocaleString("en-GB")} watches have`} no Swiss price here: ${converted === 1 ? "it is" : "they are"} placed by the price in another market, converted to francs at the ECB rate of ${longDate(g.fxDate!)}, and labelled with the original currency.`
          : ""
      } US prices exclude sales tax. <a href="${METHODOLOGY_PATH}">How the prices are collected</a></p>`
    : "";
  const body = `<style>${CSS}</style>${crumbs([{ name: "Prices", href: "/prices" }, { name: title }])}
  <header class="page-head"><span class="eyebrow">List prices</span>
    <h1 class="display">${title}</h1>
    <p class="lead">${escapeHtml(lead)}</p></header>
  ${view}
  ${n ? `<section class="block"><h2>The cheapest</h2>${table("Lowest list prices, cheapest first", g.stars.slice(0, 10), g)}</section>
  <section class="block"><h2>The dearest</h2>${table("Highest list prices, dearest first", g.stars.slice(-10).reverse(), g)}<p><a href="/prices">All prices by brand →</a></p></section>` : ""}`;
  return {
    html: layout(
      origin,
      {
        title,
        description: `${lead} Official list prices, each with its market and currency.`,
        canonical: GALAXY_PATH,
        navCurrent: "/prices",
        pricesNav: true,
        noindex: n === 0,
        jsonld: [breadcrumbLd(origin, [{ name: "Prices", path: "/prices" }, { name: title, path: GALAXY_PATH }])],
        bodyEnd: n
          ? `<script type="module">import("/prices/galaxy.js").then((m)=>m.start(document.getElementById("galaxy"))).catch((e)=>{document.getElementById("galaxy").hidden=true;console.warn("Price galaxy unavailable:",e.message)});</script>`
          : "",
      },
      body,
    ),
  };
}
