/**
 * Comment pages: the section on the cached reference page, the per-reader /discuss pages
 * and the admin queues. The section on the reference page is identical for every visitor
 * (approved comments plus plain links); anything per-reader lives on /discuss.
 */
import { aiText, flagsText } from "./admin/triage.ts";
import { REPORT_THRESHOLD, BODY_MAX, BODY_MIN, commentHtml } from "../comments/text.ts";
import {
  ADMIN_PAGE_SIZE,
  PAGE_SIZE,
  listApproved,
  pageCount,
  type OwnComment,
  type PublicComment,
  type QueueComment,
} from "../comments/store.ts";
import { crumbs, escapeHtml, layout } from "./html.ts";
import { paragraphs } from "./price-hub.ts";
import type { Page } from "./pages.ts";
import type { PublicReference } from "@baromontres/shared/price-public";

const day = (s: string): string => s.slice(0, 10);

/** The ?cpage= value of the reference page: 1 to 1,000, anything else is 1. */
export function parseCommentPage(v: string | undefined | null): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
}

export interface CommentsOpts {
  /** UGC_ENABLED: without it the section is not rendered at all. */
  enabled: boolean;
  page: number;
}

const commentItem = (slug: string, c: PublicComment): string =>
  `<li id="comment-${c.id}"><p class="small"><strong>${escapeHtml(c.author)}</strong> · ${day(c.created_at)}${c.edited_at ? " (edited)" : ""} · <a href="/discuss/${escapeHtml(slug)}/report/${c.id}" rel="nofollow">Report</a></p>
${commentHtml(c.body)}</li>`;

/**
 * "Comments" block of the reference page: approved comments only, oldest first, 50 a page,
 * with an "older comments" link. Returns nothing while comments are switched off.
 * Never reads a cookie, so the page stays the same bytes for everyone.
 */
export async function commentsSection(db: D1Database, ref: PublicReference, opts: CommentsOpts): Promise<{ html: string; noindex: boolean }> {
  if (!opts.enabled) return { html: "", noindex: false };
  let rows: PublicComment[] = [];
  let total = 0;
  let unavailable = false;
  try {
    ({ rows, total } = await listApproved(db, ref.id, opts.page));
  } catch {
    unavailable = true; // migration 0015 not applied yet: show the plain link only
  }
  const pages = pageCount(total);
  const slug = ref.slug;
  const older = opts.page < pages ? `<p><a href="/prices/${escapeHtml(slug)}?cpage=${opts.page + 1}#comments" rel="nofollow">Older comments</a></p>` : "";
  const newer =
    opts.page > 1 ? `<p><a href="/prices/${escapeHtml(slug)}${opts.page > 2 ? `?cpage=${opts.page - 1}` : ""}#comments" rel="nofollow">Newer comments</a></p>` : "";
  const list = rows.length
    ? `<ol class="comments" style="list-style:none;padding:0;margin:0">${rows.map((c) => commentItem(slug, c)).join("\n")}</ol>`
    : unavailable
      ? ""
      : `<p class="small">${opts.page > 1 ? "No comments on this page." : "No comments yet."}</p>`;
  const html = `<section class="block" id="comments"><h2>Comments</h2>
<p class="small">Comments are written by readers and read by us before they appear. They are not tick-ticker's views and are not part of the price data. <a href="/discuss/${escapeHtml(slug)}" rel="nofollow">Add a comment</a> (an account is needed).</p>
${newer}${list}${older}</section>`;
  return { html, noindex: opts.page > 1 };
}

// ── /discuss pages (per reader, never cached) ────────────────────────────────

const shell = (origin: string, title: string, canonical: string, body: string): Page => ({
  html: layout(origin, { title, description: title, canonical, noindex: true }, body),
});

const errorBlock = (errors: string[]): string =>
  errors.length
    ? `<div class="note" role="alert"><strong>Please check the comment.</strong><ul>${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>`
    : "";

const hidden = (name: string, value: string): string => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`;
const honeypot = `<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>`;

const statusLine = (c: OwnComment): string =>
  c.status === "pending"
    ? "Waiting for review. Only you can see it."
    : c.status === "rejected"
      ? `Not published${c.reject_reason ? `: ${c.reject_reason}` : "."} You can edit it and send it again.`
      : "Published.";

export interface DiscussView {
  ref: PublicReference;
  title: string;
  canPost: boolean;
  csrf: string;
  token: string;
  own: OwnComment[];
  notice?: string;
  errors?: string[];
  draft?: string;
}

export function discussPage(origin: string, v: DiscussView): Page {
  const slug = escapeHtml(v.ref.slug);
  const own = v.own.length
    ? `<h2>Your comments on this watch</h2>
<ul class="comments" style="list-style:none;padding:0">${v.own
        .map(
          (c) => `<li id="comment-${c.id}">${commentHtml(c.body)}
<p class="small">${escapeHtml(statusLine(c))} · ${day(c.created_at)}${c.edited_at ? " (edited)" : ""} ·
<a href="/discuss/${slug}/edit/${c.id}">Edit</a> ·
<form method="post" action="/discuss/${slug}/delete/${c.id}" style="display:inline">${hidden("csrf", v.csrf)}<button type="submit">Delete</button></form></p></li>`,
        )
        .join("\n")}</ul>`
    : "";
  const form = v.canPost
    ? `<form class="contact" method="post" action="/discuss/${slug}">
    <label>Your comment <span class="muted">(plain text, ${BODY_MIN} to ${BODY_MAX} characters, at most one link)</span>
      <textarea name="body" rows="6" maxlength="${BODY_MAX + 200}" required>${escapeHtml(v.draft ?? "")}</textarea></label>
    ${honeypot}${hidden("t", v.token)}${hidden("csrf", v.csrf)}
    <button type="submit">Send for review</button>
  </form>
  <p class="small">Comments are read before they appear, usually within a few days. Be civil and stay on the watch. No advertising, no offers to sell. Your display name is shown with the comment.</p>`
    : `<div class="note">Your account cannot post comments at the moment.</div>`;
  return shell(
    origin,
    `Comment on ${v.title}`,
    `/discuss/${v.ref.slug}`,
    `${crumbs([{ name: "Prices", href: "/prices" }, { name: v.ref.brand_name, href: `/brand/${v.ref.brand_slug}` }, { name: v.ref.ref_code, href: `/prices/${v.ref.slug}` }, { name: "Comment" }])}
  <header class="page-head"><span class="eyebrow">Comment</span><h1 class="display">${escapeHtml(v.title)}</h1>
    <p class="lead">Add a comment on <a href="/prices/${slug}#comments">the price page</a>.</p></header>
  ${v.notice ? `<div class="note" role="status">${escapeHtml(v.notice)}</div>` : ""}${errorBlock(v.errors ?? [])}
  ${form}
  ${own}`,
  );
}

export function editPage(origin: string, ref: PublicReference, c: OwnComment, csrf: string, errors: string[] = [], draft?: string): Page {
  const slug = escapeHtml(ref.slug);
  return shell(
    origin,
    "Edit your comment",
    `/discuss/${ref.slug}/edit/${c.id}`,
    `${crumbs([{ name: "Prices", href: "/prices" }, { name: ref.ref_code, href: `/prices/${ref.slug}` }, { name: "Edit comment" }])}
  <header class="page-head"><h1 class="display">Edit your comment</h1>
    <p class="lead">${c.status === "approved" ? "Editing a published comment takes it down until it has been read again." : "It will be read again before it appears."}</p></header>
  ${errorBlock(errors)}
  <form class="contact" method="post" action="/discuss/${slug}/edit/${c.id}">
    <label>Your comment <textarea name="body" rows="6" maxlength="${BODY_MAX + 200}" required>${escapeHtml(draft ?? c.body)}</textarea></label>
    ${hidden("csrf", csrf)}
    <button type="submit">Send for review</button>
  </form>
  <p class="small"><a href="/discuss/${slug}">Cancel</a></p>`,
  );
}

export function reportPage(origin: string, ref: PublicReference, c: PublicComment, csrf: string): Page {
  const slug = escapeHtml(ref.slug);
  return shell(
    origin,
    "Report a comment",
    `/discuss/${ref.slug}/report/${c.id}`,
    `${crumbs([{ name: "Prices", href: "/prices" }, { name: ref.ref_code, href: `/prices/${ref.slug}#comments` }, { name: "Report" }])}
  <header class="page-head"><h1 class="display">Report a comment</h1>
    <p class="lead">Tell us if this comment is abuse, spam, an advertisement or plainly wrong. We read every report. When ${REPORT_THRESHOLD} readers report a comment, it is taken down until we have looked at it.</p></header>
  <blockquote>${paragraphs(c.body)}<p class="small">${escapeHtml(c.author)} · ${day(c.created_at)}</p></blockquote>
  <form class="contact" method="post" action="/discuss/${slug}/report/${c.id}">
    <label>Why? <span class="muted">(optional, up to 200 characters)</span><input name="reason" maxlength="200"></label>
    ${hidden("csrf", csrf)}
    <button type="submit">Send report</button>
  </form>
  <p class="small"><a href="/prices/${slug}#comments">Cancel</a></p>`,
  );
}

export function messagePage(origin: string, heading: string, text: string, link?: { href: string; label: string }): Page {
  return shell(
    origin,
    heading,
    "/brands",
    `<header class="page-head"><h1 class="display">${escapeHtml(heading)}</h1><p class="lead">${escapeHtml(text)}</p>${link ? `<p><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)} →</a></p>` : ""}</header>`,
  );
}

// ── Admin ────────────────────────────────────────────────────────────────────

export type AdminShell = (origin: string, path: string, title: string, trail: { name: string; href?: string }[], body: string) => Page;

export function adminCommentsPage(
  shell: AdminShell,
  origin: string,
  which: "pending" | "approved" | "rejected" | "reported",
  rows: QueueComment[],
  page: number,
  total: number,
  counts: { pending: number; reported: number },
  csrf: string,
  message = "",
): Page {
  const tab = (key: string, href: string, label: string, n?: number) =>
    key === which ? `<strong>${label}${n === undefined ? "" : ` (${n})`}</strong>` : `<a href="${href}">${label}${n === undefined ? "" : ` (${n})`}</a>`;
  const tabs = [
    tab("pending", "/admin/comments", "Pending", counts.pending),
    tab("reported", "/admin/comments/reported", "Reported", counts.reported),
    tab("approved", "/admin/comments?status=approved", "Approved"),
    tab("rejected", "/admin/comments?status=rejected", "Rejected"),
  ].join(" · ");
  const pageSlug = (r: QueueComment) => `/prices/${escapeHtml(r.ref_slug)}`;
  const item = (r: QueueComment): string => {
    const canApprove = r.status === "pending";
    const canReject = r.status === "pending" || r.status === "approved";
    const actions = [
      canApprove ? `<form method="post" action="/admin/comments/${r.id}/approve" style="display:inline">${hidden("csrf", csrf)}<button type="submit">Approve</button></form>` : "",
      r.open_reports ? `<form method="post" action="/admin/comments/${r.id}/dismiss" style="display:inline">${hidden("csrf", csrf)}<button type="submit">Dismiss reports</button></form>` : "",
      canReject
        ? `<form method="post" action="/admin/comments/${r.id}/reject" style="display:inline">${hidden("csrf", csrf)}<input name="reason" maxlength="300" placeholder="Reason (shown to the author)" required><button type="submit">Reject</button></form>`
        : "",
    ].join(" ");
    return `<li id="c${r.id}" style="border-top:1px solid var(--paper-line);padding:12px 0">
<p class="small"><strong>#${r.id}</strong> · ${escapeHtml(r.author)}${r.user_id ? ` (user ${r.user_id})` : ""} on <a href="${pageSlug(r)}">${escapeHtml(r.ref_code)}</a> · ${escapeHtml(r.created_at)} UTC${r.edited_at ? " · edited" : ""} · ${escapeHtml(r.status)}· flags: ${escapeHtml(flagsText(r.spam_flags))} · AI: ${escapeHtml(aiText(r.ai_score, r.ai_label))}${r.open_reports ? ` · <strong>${r.open_reports} open report${r.open_reports === 1 ? "" : "s"}</strong>` : ""}${r.reject_reason ? ` · reason: ${escapeHtml(r.reject_reason)}` : ""}</p>
${r.report_reasons ? `<p class="small">Reporters said: ${escapeHtml(r.report_reasons)}</p>` : ""}
${paragraphs(r.body)}
<p>${actions}</p></li>`;
  };
  const body = rows.length ? `<ul style="list-style:none;padding:0">${rows.map(item).join("\n")}</ul>` : `<p>Nothing here.</p>`;
  const pages = Math.max(1, Math.ceil(total / ADMIN_PAGE_SIZE));
  const base = which === "pending" ? "/admin/comments" : which === "reported" ? "/admin/comments/reported" : `/admin/comments?status=${which}`;
  const sep = base.includes("?") ? "&" : "?";
  const pager =
    pages === 1
      ? ""
      : `<p class="small">Page ${page} of ${pages}${page > 1 ? ` · <a href="${base}${sep}page=${page - 1}">Previous</a>` : ""}${page < pages ? ` · <a href="${base}${sep}page=${page + 1}">Next</a>` : ""}</p>`;
  return shell(
    origin,
    which === "reported" ? "/admin/comments/reported" : "/admin/comments",
    "Comments",
    [{ name: "Comments" }],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Comments</h1>
    <p class="small">${tabs}</p></header>
  ${message ? `<div class="note" role="status">${escapeHtml(message)}</div>` : ""}${body}${pager}`,
  );
}

export { PAGE_SIZE };
