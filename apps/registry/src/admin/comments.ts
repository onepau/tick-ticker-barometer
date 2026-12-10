/** /admin/comments: the pending queue, the reported-comments queue, approve / reject / dismiss. Every action is logged. */
import type { Context, Hono } from "hono";
import { purgeReference } from "../comments/purge.ts";
import {
  approveComment,
  countApproved,
  countQueues,
  dismissReports,
  listQueue,
  rejectComment,
  type AdminList,
} from "../comments/store.ts";
import type { MailEnv } from "../mail/index.ts";
import { adminCommentsPage } from "../render/comments.ts";
import { shell } from "../render/admin/views.ts";
import type { Page } from "../render/pages.ts";
import { notifyDecision } from "../ugc/notify.ts";
import { logAction } from "./log.ts";

/** What registerAdmin shares with this module (its guard has already run). */
export interface AdminCommentsDeps<E extends { Bindings: { DB: D1Database; PUBLIC_ORIGIN?: string } & MailEnv; Variables: { admin: string } }> {
  origin: (c: Context<E>) => string;
  html: (p: Page, status?: number) => Response;
  unavailable: (c: Context<E>) => Response;
  csrf: (c: Context<E>) => Promise<string>;
  pageNo: (s: string | undefined) => number;
  positiveId: (s: string) => number | null;
  waitUntil: (c: Context<E>, p: Promise<unknown>) => void;
}

const LISTS: AdminList[] = ["pending", "approved", "rejected"];

export function registerAdminComments<E extends { Bindings: { DB: D1Database; PUBLIC_ORIGIN?: string } & MailEnv; Variables: { admin: string } }>(
  admin: Hono<E>,
  d: AdminCommentsDeps<E>,
): void {
  const render = async (c: Context<E>, which: AdminList, message = "", status = 200): Promise<Response> => {
    const page = d.pageNo(c.req.query("page"));
    try {
      const [{ rows, total }, counts] = await Promise.all([listQueue(c.env.DB, which, page), countQueues(c.env.DB)]);
      return d.html(adminCommentsPage(shell, d.origin(c), which, rows, page, total, counts, await d.csrf(c), message), status);
    } catch {
      return d.unavailable(c);
    }
  };

  admin.get("/admin/comments", (c) => {
    const q = c.req.query("status");
    return render(c, LISTS.find((x) => x === q) ?? "pending");
  });
  admin.get("/admin/comments/reported", (c) => render(c, "reported"));

  async function purge(c: Context<E>, slug: string | null): Promise<void> {
    if (!slug) return;
    try {
      const n = await countApproved(c.env.DB, await refIdOf(c.env.DB, slug));
      await purgeReference([d.origin(c), new URL(c.req.url).origin], slug, n);
    } catch {
      /* best effort: the page refreshes within 5 minutes anyway */
    }
  }

  const act = (action: "approve" | "reject" | "dismiss") =>
    admin.post(`/admin/comments/:id/${action}`, async (c) => {
      const id = d.positiveId(c.req.param("id"));
      const actor = c.get("admin");
      const back = c.req.header("referer")?.includes("/reported") ? "/admin/comments/reported" : "/admin/comments";
      let reason: string | null = null;
      if (action === "reject") {
        const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
        reason = (typeof body.reason === "string" ? body.reason : "").replace(/\s+/g, " ").trim().slice(0, 300);
        if (!reason) return render(c, "pending", "A reason is required to reject a comment. Nothing was changed.", 400);
      }
      try {
        if (!id) return render(c, "pending", "No such comment.", 404);
        const r =
          action === "approve"
            ? await approveComment(c.env.DB, id, actor)
            : action === "reject"
              ? await rejectComment(c.env.DB, id, actor, reason!)
              : { ...(await dismissReports(c.env.DB, id)), slug: null as string | null, wasApproved: false };
        if (!r.ok) return render(c, "pending", "Nothing changed: the comment does not exist or is no longer in that state.", 404);
        await logAction(c.env.DB, actor, `comment.${action}`, "comment", id, reason);
        // A comment becoming public, or ceasing to be, changes the cached reference page.
        if (action === "approve" || (action === "reject" && "wasApproved" in r && r.wasApproved)) await purge(c, r.slug);
        if (action !== "dismiss") d.waitUntil(c, notifyDecision(c.env, "comment", id, action === "approve" ? "approved" : "rejected", reason, d.origin(c)));
      } catch {
        return d.unavailable(c);
      }
      return c.redirect(back, 303);
    });
  act("approve");
  act("reject");
  act("dismiss");
}

async function refIdOf(db: D1Database, slug: string): Promise<number> {
  return (await db.prepare(`SELECT id FROM watch_references WHERE slug = ?`).bind(slug).first<{ id: number }>())?.id ?? 0;
}
