/** Admin pages. All noindex; the Worker sends them NO_STORE. Every value is escaped. */
import type { ContactRow } from "../../admin/contact.ts";
import { INBOX_PAGE_SIZE } from "../../admin/contact.ts";
import { LOG_PAGE_SIZE, type LogRow } from "../../admin/log.ts";
import { crumbs, escapeHtml, layout } from "../html.ts";
import { paragraphs } from "../price-hub.ts";
import type { Page } from "../pages.ts";

export interface QueueSlot {
  label: string;
  href?: string;
  /** null = this queue is built by a later unit. */
  count: number | null;
  note?: string;
}

export function shell(origin: string, path: string, title: string, trail: { name: string; href?: string }[], body: string): Page {
  const nav = [
    ["/admin", "Dashboard"],
    ["/admin/contact", "Contact inbox"],
    ["/admin/prices", "Reader prices"],
    ["/admin/brands", "Brands"],
    ["/admin/log", "Audit log"],
  ]
    .map(([h, l]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ""}>${l}</a>`)
    .join(" · ");
  return {
    html: layout(
      origin,
      { title: `Admin: ${title}`, description: "Moderation area.", canonical: path, noindex: true },
      `${crumbs([{ name: "Admin", href: "/admin" }, ...trail])}
  <p class="small">${nav}</p>
  ${body}`,
    ),
  };
}

export const hidden = (csrf: string) => `<input type="hidden" name="csrf" value="${escapeHtml(csrf)}">`;
export const pagerLinks = (base: string, page: number, total: number, size: number): string => {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1) return "";
  const sep = base.includes("?") ? "&" : "?";
  return `<p class="small">Page ${page} of ${pages}${page > 1 ? ` · <a href="${escapeHtml(base)}${sep}page=${page - 1}">Previous</a>` : ""}${page < pages ? ` · <a href="${escapeHtml(base)}${sep}page=${page + 1}">Next</a>` : ""}</p>`;
};

export function dashboardPage(origin: string, actor: string, slots: QueueSlot[], csrf = "", notice = ""): Page {
  const rows = slots
    .map((s) => {
      const label = s.href && s.count !== null ? `<a href="${escapeHtml(s.href)}">${escapeHtml(s.label)}</a>` : escapeHtml(s.label);
      const value = s.count === null ? `<span class="muted">${escapeHtml(s.note ?? "not available yet")}</span>` : escapeHtml(s.count);
      return `<tr><th scope="row">${label}</th><td>${value}</td></tr>`;
    })
    .join("");
  return shell(
    origin,
    "/admin",
    "Dashboard",
    [],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Moderation dashboard</h1>
    <p class="lead">Signed in as ${escapeHtml(actor)}.</p></header>
  <div class="tablewrap"><table><thead><tr><th>Queue</th><th>Waiting</th></tr></thead><tbody>${rows}</tbody></table></div>
  ${notice ? `<div class="note" role="status">${escapeHtml(notice)}</div>` : ""}
  ${
    csrf
      ? `<h2>Maintenance</h2>
  <p class="small">The clean-up also runs daily on its own. It deletes rejected, withdrawn and deleted content older than 90 days (and its photos), clears IP hashes older than 90 days, and removes expired sign-in tokens and sessions and unconfirmed accounts.</p>
  <form method="post" action="/admin/cleanup" class="contact">${hidden(csrf)}<button type="submit">Run clean-up now</button></form>
  <h2>Users: suspend, ban or reinstate</h2>
  <p class="small">The reader's number is shown next to their comments in the queue. Suspending stops posting; banning also signs the reader out everywhere.</p>
  <form method="post" action="/admin/users/status" class="contact">${hidden(csrf)}
    <label>Reader number<input name="user" inputmode="numeric" pattern="[0-9]+" maxlength="10" required></label>
    <label>Action<select name="to"><option value="suspended">Suspend</option><option value="banned">Ban</option><option value="active">Reinstate</option></select></label>
    <label>Reason (for the log)<input name="reason" maxlength="200"></label>
    <button type="submit">Apply</button>
  </form>`
      : ""
  }`,
  );
}

export function contactListPage(
  origin: string,
  rows: ContactRow[],
  status: "new" | "done" | "all",
  page: number,
  total: number,
  counts: { new: number; done: number },
): Page {
  const tab = (s: string, label: string, n: number) =>
    s === status ? `<strong>${label} (${n})</strong>` : `<a href="/admin/contact?status=${s}">${label} (${n})</a>`;
  const body = rows.length
    ? `<div class="tablewrap"><table><thead><tr><th>#</th><th>Received</th><th>From</th><th>Page</th><th>Message</th><th>Status</th></tr></thead><tbody>${rows
        .map((r) => {
          const who = [r.name, r.email].filter(Boolean).join(" · ");
          const snippet = r.message.length > 120 ? `${r.message.slice(0, 120)}…` : r.message;
          return `<tr><td><a href="/admin/contact/${r.id}">${r.id}</a></td><td>${escapeHtml(r.created_at)}</td><td>${escapeHtml(who || "anonymous")}</td><td>${escapeHtml(r.page ?? "")}</td><td>${escapeHtml(snippet)}</td><td>${escapeHtml(r.status)}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : `<p>No messages here.</p>`;
  return shell(
    origin,
    "/admin/contact",
    "Contact inbox",
    [{ name: "Contact inbox" }],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Contact inbox</h1>
    <p class="small">${tab("new", "New", counts.new)} · ${tab("done", "Done", counts.done)} · ${tab("all", "All", counts.new + counts.done)}</p></header>
  ${body}${pagerLinks(`/admin/contact?status=${status}`, page, total, INBOX_PAGE_SIZE)}`,
  );
}

export function contactDetailPage(origin: string, m: ContactRow, csrf: string, notice = ""): Page {
  const toggle =
    m.status === "new"
      ? `<form method="post" action="/admin/contact/${m.id}/done" style="display:inline">${hidden(csrf)}<button type="submit">Mark done</button></form>`
      : `<form method="post" action="/admin/contact/${m.id}/reopen" style="display:inline">${hidden(csrf)}<button type="submit">Reopen</button></form>`;
  const reply = m.email ? `<a href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a>` : "no email given";
  return shell(
    origin,
    "/admin/contact",
    `Message ${m.id}`,
    [{ name: "Contact inbox", href: "/admin/contact" }, { name: `Message ${m.id}` }],
    `<header class="page-head"><span class="eyebrow">Contact message ${m.id}</span><h1 class="display">${escapeHtml(m.name || "Anonymous")}</h1>
    <p class="small">${escapeHtml(m.created_at)} UTC · status ${escapeHtml(m.status)} · reply to: ${reply} · about: ${escapeHtml(m.page || "no page")}</p></header>
  ${notice ? `<div class="note" role="status">${escapeHtml(notice)}</div>` : ""}
  ${paragraphs(m.message)}
  <p>${toggle}
  <form method="post" action="/admin/contact/${m.id}/delete" style="display:inline">${hidden(csrf)}<button type="submit">Delete permanently</button></form></p>
  <p class="small">Deleting cannot be undone. The action is recorded in the audit log without the message text.</p>`,
  );
}

export function auditLogPage(origin: string, rows: LogRow[], page: number, total: number): Page {
  const body = rows.length
    ? `<div class="tablewrap"><table><thead><tr><th>When (UTC)</th><th>Who</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead><tbody>${rows
        .map(
          (r) =>
            `<tr><td>${escapeHtml(r.created_at)}</td><td>${escapeHtml(r.actor_email)}</td><td>${escapeHtml(r.action)}</td><td>${escapeHtml(r.target_type)} ${escapeHtml(r.target_id)}</td><td>${escapeHtml(r.reason ?? "")}</td></tr>`,
        )
        .join("")}</tbody></table></div>`
    : `<p>No actions recorded yet.</p>`;
  return shell(
    origin,
    "/admin/log",
    "Audit log",
    [{ name: "Audit log" }],
    `<header class="page-head"><span class="eyebrow">Admin</span><h1 class="display">Audit log</h1></header>
  ${body}${pagerLinks("/admin/log", page, total, LOG_PAGE_SIZE)}`,
  );
}

export function adminMessagePage(origin: string, heading: string, text: string): Page {
  return shell(origin, "/admin", heading, [{ name: heading }], `<header class="page-head"><h1 class="display">${escapeHtml(heading)}</h1><p class="lead">${escapeHtml(text)}</p><p><a href="/admin">Back to the dashboard →</a></p></header>`);
}
