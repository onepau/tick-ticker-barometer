/** Admin pages for reader-reported prices. Every value is escaped; all pages are noindex and no-store. */
import { formatMoney } from "@baromontres/shared/price-public";
import { ADMIN_PAGE_SIZE, MAX_REASON, hostOf, type AdminFilter, type AdminPrice, type PriceStatus } from "../../ugc/prices.ts";
import { escapeHtml } from "../html.ts";
import type { Page } from "../pages.ts";
import { hidden, pagerLinks, shell } from "./views.ts";
import { aiText, flagsText, triageCell } from "./triage.ts";

export function pricesListPage(origin: string, rows: AdminPrice[], status: AdminFilter, page: number, total: number, counts: Record<PriceStatus, number>): Page {
  const all = counts.pending + counts.approved + counts.rejected + counts.withdrawn;
  const tab = (s: AdminFilter, label: string, n: number) => (s === status ? `<strong>${label} (${n})</strong>` : `<a href="/admin/prices?status=${s}">${label} (${n})</a>`);
  const body = rows.length
    ? `<div class="tablewrap"><table><thead><tr><th>#</th><th>Sent</th><th>Reader</th><th>Watch (as typed)</th><th>Matched</th><th>Price</th><th>Flags · AI</th><th>Status</th></tr></thead><tbody>${rows
        .map(
          (r) =>
            `<tr><td><a href="/admin/prices/${r.id}">${r.id}</a></td><td>${escapeHtml(r.created_at)}</td><td>${escapeHtml(r.user_name ?? "a reader")}</td><td>${escapeHtml([r.brand_text, r.reference_text].filter(Boolean).join(" "))}</td><td>${r.ref_slug ? escapeHtml(r.ref_slug) : r.brand_name ? `${escapeHtml(r.brand_name)} only` : '<span class="muted">none</span>'}</td><td>${escapeHtml(formatMoney(r.amount_minor, r.currency))}</td><td>${triageCell(r.spam_flags, r.ai_score, r.ai_label)}</td><td>${escapeHtml(r.status)}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : "<p>Nothing here.</p>";
  return shell(
    origin,
    "/admin/prices",
    "Reader prices",
    [{ name: "Reader prices" }],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Reader-reported prices</h1>
    <p class="small">${tab("pending", "Pending", counts.pending)} · ${tab("approved", "Approved", counts.approved)} · ${tab("rejected", "Rejected", counts.rejected)} · ${tab("withdrawn", "Withdrawn", counts.withdrawn)} · ${tab("all", "All", all)}</p></header>
  ${body}${pagerLinks(`/admin/prices?status=${status}`, page, total, ADMIN_PAGE_SIZE)}`,
  );
}

export function priceDetailPage(origin: string, p: AdminPrice, csrf: string, notice = ""): Page {
  const row = (k: string, v: string) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`;
  const src = p.source_url ? `<a href="${escapeHtml(p.source_url)}" rel="nofollow ugc noopener">${escapeHtml(p.source_url)}</a> (${escapeHtml(hostOf(p.source_url))})` : "";
  const matched = p.ref_slug
    ? `reference <a href="/prices/${escapeHtml(p.ref_slug)}">${escapeHtml(p.ref_slug)}</a> (public only if that page exists)`
    : p.brand_name
      ? `brand ${escapeHtml(p.brand_name)}; no tracked reference, so this stays admin-only`
      : "no match: admin-only";
  const f = (action: string, inner: string) => `<form method="post" action="/admin/prices/${p.id}/${action}" class="contact">${hidden(csrf)}${inner}</form>`;
  const canApprove = p.status === "pending";
  const canReject = p.status === "pending" || p.status === "approved";
  return shell(
    origin,
    "/admin/prices",
    `Price ${p.id}`,
    [{ name: "Reader prices", href: "/admin/prices" }, { name: `Price ${p.id}` }],
    `<header class="page-head"><span class="eyebrow">Reader price ${p.id}</span><h1 class="display">${escapeHtml(formatMoney(p.amount_minor, p.currency))}</h1>
    <p class="small">Status ${escapeHtml(p.status)}${p.moderated_by ? ` · by ${escapeHtml(p.moderated_by)} on ${escapeHtml(p.moderated_at ?? "")}` : ""}</p></header>
  ${notice ? `<div class="note" role="status">${escapeHtml(notice)}</div>` : ""}
  <div class="tablewrap"><table><tbody>
    ${row("Reader", escapeHtml(p.user_name ?? "a reader (anonymised)"))}
    ${row("Sent", escapeHtml(p.created_at))}
    ${row("Brand as typed", escapeHtml(p.brand_text ?? ""))}
    ${row("Reference as typed", escapeHtml(p.reference_text ?? ""))}
    ${row("Model as typed", escapeHtml(p.model_text ?? ""))}
    ${row("Market", escapeHtml(p.market ?? "not given"))}
    ${row("Date seen", escapeHtml(p.seen_on))}
    ${row("Source link", src)}
    ${row("Source description", escapeHtml(p.source_text ?? ""))}
    ${row("Photo", p.photo_key ? `<a href="/admin/prices/${p.id}/photo"><img src="/admin/prices/${p.id}/photo" alt="Photo sent with this price" style="max-width:24rem;max-height:24rem;height:auto"></a><br><span class="small muted">Metadata was stripped on upload.</span>` : '<span class="muted">none</span>')}
    ${row("Spam flags", escapeHtml(flagsText(p.spam_flags)))}
    ${row("AI check", escapeHtml(aiText(p.ai_score, p.ai_label)) + ' <span class="small muted">(sorts the queue only)</span>')}
    ${row("Matched to", matched)}
    ${p.reject_reason ? row("Reject reason", escapeHtml(p.reject_reason)) : ""}
  </tbody></table></div>
  <h2>Match to the registry</h2>
  ${f("match", `<label>Brand slug <span class="muted">(blank = unchanged, “none” = detach)</span><input name="brand" maxlength="100"></label>
    <label>Reference slug <span class="muted">(for example omega/310-30-42-50-01-001)</span><input name="reference" maxlength="150"></label>
    <button type="submit">Save match</button>`)}
  <h2>Decision</h2>
  ${canApprove ? f("approve", `<button type="submit">Approve</button>`) : ""}
  ${canReject ? f("reject", `<label>Reason (shown to the reader)<input name="reason" maxlength="${MAX_REASON}" required></label><button type="submit">${p.status === "approved" ? "Take down and reject" : "Reject"}</button>`) : ""}`,
  );
}
