/** /admin/brands pages: search the registry, hide entries that are not watch brands, merge, restore. */
import {
  BRAND_SEARCH_LIMIT,
  MAX_HIDE_REASON,
  type AdminBrandDetail,
  type AdminBrandRow,
  type BrandFilter,
} from "../../admin/brands.ts";
import { escapeHtml } from "../html.ts";
import type { Page } from "../pages.ts";
import { hidden, shell } from "./views.ts";

const stateText = (b: AdminBrandRow): string =>
  b.hidden_reason == null
    ? "listed"
    : b.target_slug
      ? `merged into ${b.target_name ?? b.target_slug}`
      : `hidden: ${b.hidden_reason}`;

export function brandsAdminPage(
  origin: string,
  rows: AdminBrandRow[],
  total: number,
  q: string,
  filter: BrandFilter,
): Page {
  const tab = (f: BrandFilter, label: string) =>
    f === filter
      ? `<strong>${label}</strong>`
      : `<a href="/admin/brands?show=${f}${q ? `&amp;q=${encodeURIComponent(q)}` : ""}">${label}</a>`;
  const list = rows.length
    ? `<div class="tablewrap"><table><thead><tr><th>Name</th><th>Slug</th><th>Status</th><th>Registry</th></tr></thead><tbody>${rows
        .map(
          (b) =>
            `<tr><td><a href="/admin/brands/${escapeHtml(b.slug)}">${escapeHtml(b.name)}</a></td><td>${escapeHtml(b.slug)}</td><td>${escapeHtml(b.status ?? "")}</td><td>${escapeHtml(stateText(b))}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<p>No brands match.</p>`;
  const more =
    total > rows.length
      ? `<p class="small">Showing the first ${BRAND_SEARCH_LIMIT} of ${total}. Narrow the search.</p>`
      : "";
  return shell(
    origin,
    "/admin/brands",
    "Brands",
    [{ name: "Brands" }],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Brands</h1>
    <p class="small">Hide names that are not watch brands (people, associations, retailers, one-off collaborations), or merge a duplicate into the brand it belongs to. Nothing is deleted; every change can be restored and is in the audit log.</p>
    <p class="small">${tab("listed", "Listed")} · ${tab("hidden", "Hidden and merged")}</p></header>
  <form method="get" action="/admin/brands"><input type="hidden" name="show" value="${filter}">
    <label>Search name or slug <input type="search" name="q" value="${escapeHtml(q)}" maxlength="100"></label> <button type="submit">Search</button></form>
  <p class="small">${total} ${total === 1 ? "brand" : "brands"}</p>
  ${list}${more}`,
  );
}

export function brandDetailPage(
  origin: string,
  b: AdminBrandDetail,
  csrf: string,
  notice = "",
): Page {
  const facts = `${escapeHtml(b.slug)} · ${b.aliases} ${b.aliases === 1 ? "alias" : "aliases"} · ${b.references} tracked ${b.references === 1 ? "reference" : "references"}${b.merged_here ? ` · ${b.merged_here} merged into it` : ""}`;
  const statusLabel: Record<string, string> = { active: "Active", dormant: "Dormant", dead: "Defunct", revived: "Revived", unknown: "Not yet researched" };
  const current = b.status ?? "unknown";
  const statusForm =
    b.hidden_reason == null
      ? `<h2>Status</h2>
  <form method="post" action="/admin/brands/${escapeHtml(b.slug)}/status">${hidden(csrf)}
    <label>Status <select name="status">${["active", "dormant", "dead", "revived", "unknown"]
      .map((v) => `<option value="${v}"${v === current ? " selected" : ""}>${statusLabel[v]}</option>`)
      .join("")}</select></label>
    <button type="submit">Save status</button></form>
  <p class="small">Dormant, defunct and revived brands also appear on the dormant and defunct page. A later load of the review spreadsheet can overwrite this status if its row sets one.</p>`
      : "";
  const actions =
    b.hidden_reason == null
      ? `<h2>Not a watch brand</h2>
  <form method="post" action="/admin/brands/${escapeHtml(b.slug)}/hide">${hidden(csrf)}
    <label>What is it? <input type="text" name="reason" required maxlength="${MAX_HIDE_REASON}" placeholder="e.g. a person, an association, a retailer"></label>
    <button type="submit">Hide from the registry</button></form>
  <p class="small">Its page answers 410 Gone and it leaves the A–Z list, the groups, the sitemap and the JSON feed.</p>
  <h2>Merge into another brand</h2>
  <form method="post" action="/admin/brands/${escapeHtml(b.slug)}/merge">${hidden(csrf)}
    <label>Slug of the brand it belongs to <input type="text" name="target" required maxlength="100" placeholder="e.g. alpina"></label>
    <button type="submit">Merge</button></form>
  <p class="small">For a collaboration or a misspelling: its page redirects to that brand and its GPHG and Only Watch links resolve there.</p>
  ${b.references ? `<p class="note">This brand has ${b.references} tracked price ${b.references === 1 ? "reference" : "references"}. Hiding or merging it removes them from its public pages; check before you do.</p>` : ""}`
      : `<p>${b.hidden_at ? `Since ${escapeHtml(b.hidden_at)} UTC. ` : ""}${b.target_slug ? `Its page redirects to <a href="/brand/${escapeHtml(b.target_slug)}">/brand/${escapeHtml(b.target_slug)}</a>.` : "Its page answers 410 Gone."}</p>
  <form method="post" action="/admin/brands/${escapeHtml(b.slug)}/restore">${hidden(csrf)}<button type="submit">Restore to the registry</button></form>`;
  return shell(
    origin,
    "/admin/brands",
    b.name,
    [{ name: "Brands", href: "/admin/brands" }, { name: b.name }],
    `<header class="page-head"><span class="eyebrow">Brand · ${escapeHtml(stateText(b))}</span><h1 class="display">${escapeHtml(b.name)}</h1>
    <p class="small">${facts}${b.hidden_reason == null ? ` · <a href="/brand/${escapeHtml(b.slug)}">public page</a>` : ""}</p></header>
  ${notice ? `<div class="note" role="status">${escapeHtml(notice)}</div>` : ""}
  ${statusForm}
  ${actions}`,
  );
}
