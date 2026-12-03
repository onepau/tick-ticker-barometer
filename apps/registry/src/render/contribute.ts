/** Reader price pages: the form, the "Reported by readers" section and "My submissions". */
import { MARKET_NAME, formatMoney } from "@baromontres/shared/price-public";
import { hostOf, CURRENCIES, MARKETS, MAX_FIELD, MAX_SOURCE_TEXT, type MyPrice, type PriceFormValues, type ReaderPrice } from "../ugc/prices.ts";
import { crumbs, escapeHtml, layout } from "./html.ts";
import { safeUrl, type Page } from "./pages.ts";

const NOTE = `<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>`;

const errorBlock = (errors: string[]): string =>
  errors.length
    ? `<div class="note" role="alert"><strong>Your price has not been sent.</strong><ul>${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>`
    : "";

const page = (origin: string, title: string, body: string): Page => ({
  html: layout(origin, { title, description: title, canonical: "/contribute/price", noindex: true }, body),
});

export function priceFormPage(
  origin: string,
  v: PriceFormValues,
  o: { csrf: string; token: string; brands: string[]; photo?: boolean; errors?: string[]; back?: { href: string; name: string } },
): Page {
  const opt = (value: string, label: string, sel: string) => `<option value="${value}"${sel === value ? " selected" : ""}>${escapeHtml(label)}</option>`;
  return page(
    origin,
    "Report a price",
    `${crumbs([{ name: "Report a price" }])}
  <header class="page-head"><span class="eyebrow">Reader prices</span>
    <h1 class="display">Report a price you have seen</h1>
    <p class="lead">Tell us the list price of a new watch and where you saw it. Every report is checked by a person before it appears, and it is always shown apart from our own captured prices, as a reader's report.</p>
    ${o.back ? `<p class="small">From <a href="${escapeHtml(o.back.href)}">${escapeHtml(o.back.name)}</a>.</p>` : ""}
  </header>
  ${errorBlock(o.errors ?? [])}
  <form class="contact" method="post" action="/contribute/price"${o.photo ? ' enctype="multipart/form-data"' : ""}>
    <input type="hidden" name="csrf" value="${escapeHtml(o.csrf)}"><input type="hidden" name="t" value="${escapeHtml(o.token)}">
    <label>Brand<input name="brand" list="brand-list" maxlength="${MAX_FIELD + 20}" required value="${escapeHtml(v.brand)}"></label>
    <datalist id="brand-list">${o.brands.map((b) => `<option value="${escapeHtml(b)}"></option>`).join("")}</datalist>
    <label>Reference <span class="muted">(the manufacturer's code, as printed)</span><input name="reference" maxlength="${MAX_FIELD + 20}" required value="${escapeHtml(v.reference)}"></label>
    <label>Model name<input name="model" maxlength="${MAX_FIELD + 20}" required value="${escapeHtml(v.model)}"></label>
    <label>Price <span class="muted">(the amount shown, tax as displayed)</span><input name="amount" inputmode="decimal" maxlength="40" required value="${escapeHtml(v.amount)}"></label>
    <label>Currency<select name="currency">${CURRENCIES.map((c) => opt(c, c, v.currency)).join("")}</select></label>
    <label>Market <span class="muted">(optional)</span><select name="market">${opt("", "Not sure", v.market)}${MARKETS.map((m) => opt(m, MARKET_NAME[m], v.market)).join("")}</select></label>
    <label>Date you saw it <span class="muted">(YYYY-MM-DD)</span><input name="seen_on" type="date" required value="${escapeHtml(v.seen_on)}"></label>
    <label>Source link <span class="muted">(https, a page showing the price)</span><input name="source_url" type="url" maxlength="500" value="${escapeHtml(v.source_url)}"></label>
    <label>Or describe the source <span class="muted">(for example “boutique, Zurich Bahnhofstrasse”; up to ${MAX_SOURCE_TEXT} characters; a link or a description is needed)</span><input name="source_text" maxlength="${MAX_SOURCE_TEXT + 50}" value="${escapeHtml(v.source_text)}"></label>
    ${
      o.photo
        ? `<label>Photo <span class="muted">(optional: JPEG, PNG or WebP, up to 5 MB, of the price tag or label)</span><input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
    <p class="small">Camera and location data are removed from the photo before it is stored. A moderator sees it before it is published; it is deleted if the report is rejected or withdrawn. Do not include people's faces.</p>`
        : ""
    }
    ${NOTE}
    <button type="submit">Send for review</button>
  </form>
  <p class="small">By sending this you confirm that you saw the price as described and agree to the <a href="/terms">terms</a>. Your display name is shown next to an approved report; your email address never is. See the <a href="/privacy">privacy notice</a>.</p>`,
  );
}

export function priceThanksPage(origin: string): Page {
  return page(
    origin,
    "Pending review",
    `${crumbs([{ name: "Report a price", href: "/contribute/price" }, { name: "Pending review" }])}
  <header class="page-head"><span class="eyebrow">Reader prices</span>
    <h1 class="display">Pending review</h1>
    <p class="lead">Thank you. Your report is waiting for a moderator and is not public yet. You can follow it, and withdraw it while it is pending, under “My submissions” in your account.</p>
    <p><a href="/account">Your account →</a></p>
  </header>`,
  );
}

const STATUS_TEXT: Record<string, string> = { pending: "Pending review", approved: "Published", rejected: "Not published", withdrawn: "Withdrawn" };

export function mySubmissionsSection(rows: MyPrice[], csrf: string): string {
  if (!rows.length) return `<h2>My submissions</h2><p class="small">You have not reported any prices. <a href="/contribute/price">Report a price</a>.</p>`;
  const body = rows
    .map((r) => {
      const what = [r.brand_text, r.reference_text].filter(Boolean).join(" ");
      const withdraw =
        r.status === "pending"
          ? `<form method="post" action="/account/prices/${r.id}/withdraw" style="display:inline"><input type="hidden" name="csrf" value="${escapeHtml(csrf)}"><button type="submit">Withdraw</button></form>`
          : "";
      const reason = r.status === "rejected" && r.reject_reason ? ` (${escapeHtml(r.reject_reason)})` : "";
      return `<tr><td>${escapeHtml(r.seen_on)}</td><td>${escapeHtml(what)}</td><td class="num">${escapeHtml(formatMoney(r.amount_minor, r.currency))}</td><td>${escapeHtml(STATUS_TEXT[r.status] ?? r.status)}${reason}</td><td>${withdraw}</td></tr>`;
    })
    .join("");
  return `<h2>My submissions</h2><div class="tablewrap"><table class="data"><thead><tr><th>Seen</th><th>Watch</th><th class="num">Price</th><th>Status</th><th></th></tr></thead><tbody>${body}</tbody></table></div>`;
}

/**
 * "Reported by readers", on the cached reference page: approved rows only, plain links, no
 * cookie-dependent content. Kept apart from every official figure on the page.
 */
export function readerPricesSection(slug: string, rows: ReaderPrice[]): string {
  const link = `<a href="/contribute/price?ref=${escapeHtml(slug)}">Report a price you have seen</a>`;
  const table = rows.length
    ? `<div class="tablewrap"><table class="data"><thead><tr><th>Seen</th><th class="num">Reported price</th><th>Market</th><th>Source</th><th>Reported by</th></tr></thead><tbody>${rows
        .map((r) => {
          const url = r.source_url ? safeUrl(r.source_url) : null;
          const src = url
            ? `<a href="${escapeHtml(url)}" rel="nofollow ugc noopener">${escapeHtml(hostOf(url))}</a>${r.source_text ? ` · ${escapeHtml(r.source_text)}` : ""}`
            : escapeHtml(r.source_text ?? "");
          // (the thumbnail is appended to the source cell below)
          const thumb = r.photo_key?.startsWith("p/")
            ? ` <a href="/media/r/${escapeHtml(r.photo_key.slice(2))}" rel="nofollow"><img src="/media/r/${escapeHtml(r.photo_key.slice(2))}" alt="Photo sent by the reader" width="64" height="64" loading="lazy" decoding="async" style="object-fit:cover;vertical-align:middle"></a>`
            : "";
          const market = r.market && r.market in MARKET_NAME ? MARKET_NAME[r.market as keyof typeof MARKET_NAME] : "";
          return `<tr><td>${escapeHtml(r.seen_on)}</td><td class="num">${escapeHtml(formatMoney(r.amount_minor, r.currency))}</td><td>${escapeHtml(market)}</td><td>${src}${thumb}</td><td>${escapeHtml(r.name ?? "a reader")}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : `<p class="small">No reader reports yet.</p>`;
  return `<section class="block" id="reader-prices"><h2>Reported by readers</h2>
<p class="small">These prices were sent in by readers and checked by a moderator for plausibility only. They are not captured or verified by tick-ticker, may include dealer or grey-market prices, and are not part of the list prices, history or comparison above. ${link}.</p>${table}</section>`;
}
