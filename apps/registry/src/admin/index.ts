/**
 * /admin/*: moderation area, protected by Cloudflare Access and, independently, by
 * verification of the Access JWT here. `registerAdmin(app)` is the only hook app.ts needs.
 *
 * Fail closed: unset ACCESS_AUD / ACCESS_TEAM_DOMAIN / ADMIN_SECRET, a missing or invalid
 * JWT, an email outside ADMIN_EMAILS, or (on POST) a wrong Origin or CSRF token is a 403.
 * Pages are noindex and never cached.
 */
import type { Hono, MiddlewareHandler } from "hono";
import { REGISTRY_ORIGIN } from "@baromontres/shared/registry";
import type { RegistryEnv } from "../app.ts";
import { adminMessagePage, auditLogPage, contactDetailPage, contactListPage, dashboardPage, type QueueSlot } from "../render/admin/views.ts";
import type { Page } from "../render/pages.ts";
import { verifyAccessJwt, type AccessConfig } from "./access.ts";
import { registerAdminComments } from "./comments.ts";
import { countQueues } from "../comments/store.ts";
import { countContact, deleteContact, getContact, listContact, setContactStatus } from "./contact.ts";
import { listLog, logAction } from "./log.ts";
import { registerPriceAdmin } from "./prices.ts";
import { registerBrandAdmin } from "./brands.ts";
import { countByStatus } from "../ugc/prices.ts";
import { neuronsToday, DAILY_NEURON_CAP } from "../ugc/ai.ts";
import { runCleanup, summarise } from "../ugc/cleanup.ts";
import { setUserStatus } from "../auth/status.ts";

/** Admin-only settings, on top of the registry's own. */
export interface AdminEnv extends RegistryEnv, AccessConfig {
  /** Secret for the CSRF token; a Worker secret. Unset = /admin refuses everything. */
  ADMIN_SECRET?: string;
}

type E = { Bindings: AdminEnv; Variables: { admin: string } };

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "frame-ancestors 'none'; form-action 'self'",
};

const html = (p: Page, status = 200) => new Response(p.html, { status, headers: HEADERS });
const forbidden = () =>
  new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Stateless CSRF token: HMAC(ADMIN_SECRET, "csrf:" + admin email). */
export async function csrfToken(secret: string, email: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`csrf:${email}`)));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const positiveId = (s: string): number | null => (/^[1-9]\d{0,9}$/.test(s) ? Number(s) : null);
const pageNo = (s: string | undefined): number => {
  const n = Number(s);
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : 1;
};

export function registerAdmin(app: Hono<{ Bindings: RegistryEnv }>): void {
  const admin = app as unknown as Hono<E>;
  const origin = (c: { env: AdminEnv }) => c.env.PUBLIC_ORIGIN ?? REGISTRY_ORIGIN;

  const guard: MiddlewareHandler<E> = async (c, next) => {
    if (!c.env.ADMIN_SECRET) return forbidden();
    const verdict = await verifyAccessJwt(c.req.header("Cf-Access-Jwt-Assertion"), c.env);
    if (!verdict.ok) return forbidden();
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      if (c.req.method !== "POST") return forbidden();
      const expected = c.env.PUBLIC_ORIGIN;
      if (!expected || c.req.header("Origin") !== expected) return forbidden();
      let body: Record<string, unknown> = {};
      try {
        body = await c.req.parseBody();
      } catch {
        return forbidden();
      }
      const sent = typeof body.csrf === "string" ? body.csrf : "";
      if (!timingSafeEqual(sent, await csrfToken(c.env.ADMIN_SECRET, verdict.email))) return forbidden();
    }
    c.set("admin", verdict.email);
    await next();
  };
  admin.use("/admin", guard);
  admin.use("/admin/*", guard);

  const csrf = (c: { env: AdminEnv; get: (k: "admin") => string }) => csrfToken(c.env.ADMIN_SECRET!, c.get("admin"));
  const unavailable = (c: { env: AdminEnv }) =>
    html(adminMessagePage(origin(c), "Unavailable", "The database table for this page is missing or unreadable. Has the migration been applied?"), 503);

  admin.get("/admin", async (c) => {
    const slots: QueueSlot[] = [];
    try {
      const n = await countContact(c.env.DB);
      slots.push({ label: "Contact messages (new)", href: "/admin/contact", count: n.new });
    } catch {
      slots.push({ label: "Contact messages (new)", count: null, note: "table unavailable" });
    }
    try {
      slots.push({ label: "Reader-reported prices (pending)", href: "/admin/prices", count: (await countByStatus(c.env.DB)).pending });
    } catch {
      slots.push({ label: "Reader-reported prices (pending)", count: null, note: "table unavailable" });
    }
    // Slots later units fill. No tables exist for these yet.
    try {
      const q = await countQueues(c.env.DB);
      slots.push(
        { label: "Comments (pending)", href: "/admin/comments", count: q.pending },
        { label: "Comments (reported)", href: "/admin/comments/reported", count: q.reported },
      );
    } catch {
      slots.push({ label: "Comments (pending and reported)", count: null, note: "table unavailable" });
    }
    try {
      const ai = await neuronsToday(c.env.DB);
      slots.push({ label: `AI scoring today (neurons used, cap ${DAILY_NEURON_CAP.toLocaleString("en-GB")})`, count: c.env.AI ? ai.neurons : null, note: "no AI binding: items stay unscored" });
    } catch {
      slots.push({ label: "AI scoring today", count: null, note: "table unavailable" });
    }
    return html(dashboardPage(origin(c), c.get("admin"), slots, await csrf(c)));
  });

  admin.get("/admin/contact", async (c) => {
    const q = c.req.query("status");
    const status = q === "done" || q === "all" ? q : "new";
    const page = pageNo(c.req.query("page"));
    try {
      const [list, counts] = await Promise.all([listContact(c.env.DB, status, page), countContact(c.env.DB)]);
      return html(contactListPage(origin(c), list.rows, status, page, list.total, counts));
    } catch {
      return unavailable(c);
    }
  });

  admin.get("/admin/contact/:id", async (c) => {
    const id = positiveId(c.req.param("id"));
    try {
      const m = id ? await getContact(c.env.DB, id) : null;
      if (!m) return html(adminMessagePage(origin(c), "Not found", "No such message."), 404);
      return html(contactDetailPage(origin(c), m, await csrf(c)));
    } catch {
      return unavailable(c);
    }
  });

  const act = (action: "done" | "reopen" | "delete") =>
    admin.post(`/admin/contact/:id/${action}`, async (c) => {
      const id = positiveId(c.req.param("id"));
      const actor = c.get("admin");
      try {
        const changed = !id
          ? false
          : action === "delete"
            ? await deleteContact(c.env.DB, id)
            : await setContactStatus(c.env.DB, id, action === "done" ? "done" : "new");
        if (!changed) return html(adminMessagePage(origin(c), "Nothing changed", "The message does not exist or was already in that state."), 404);
        await logAction(c.env.DB, actor, `contact.${action}`, "contact_message", id!);
      } catch {
        return unavailable(c);
      }
      return c.redirect(action === "delete" ? "/admin/contact" : `/admin/contact/${id}`, 303);
    });
  act("done");
  act("reopen");
  act("delete");

  admin.post("/admin/cleanup", async (c) => {
    try {
      const r = await runCleanup(c.env);
      await logAction(c.env.DB, c.get("admin"), "cleanup.run", "system", "cleanup", summarise(r));
      return html(adminMessagePage(origin(c), "Clean-up done", `${summarise(r)}${r.more ? ". More remains: run it again." : ""}`));
    } catch {
      return unavailable(c);
    }
  });

  admin.post("/admin/users/status", async (c) => {
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const id = typeof body.user === "string" ? positiveId(body.user.trim()) : null;
    const to = body.to === "suspended" || body.to === "banned" || body.to === "active" ? body.to : null;
    const reason = (typeof body.reason === "string" ? body.reason : "").replace(/\s+/g, " ").trim().slice(0, 200) || null;
    if (!id || !to) return html(adminMessagePage(origin(c), "Nothing changed", "Give a reader number and an action."), 400);
    try {
      const r = await setUserStatus(c.env.DB, id, to);
      if (!r.ok) return html(adminMessagePage(origin(c), "Nothing changed", "No such active, suspended or banned reader."), 404);
      await logAction(c.env.DB, c.get("admin"), `user.${to === "active" ? "reinstate" : to === "banned" ? "ban" : "suspend"}`, "user", id, reason);
    } catch {
      return unavailable(c);
    }
    return html(adminMessagePage(origin(c), "Done", `Reader ${id} is now ${to}.`));
  });

  admin.get("/admin/log", async (c) => {
    const page = pageNo(c.req.query("page"));
    try {
      const { rows, total } = await listLog(c.env.DB, page);
      return html(auditLogPage(origin(c), rows, page, total));
    } catch {
      return unavailable(c);
    }
  });

  const waitUntil = (c: { executionCtx: ExecutionContext }, p: Promise<unknown>) => {
    try {
      c.executionCtx.waitUntil(p);
    } catch {
      p.catch(() => {});
    }
  };
  registerAdminComments(admin, { origin, html, unavailable, csrf, pageNo, positiveId, waitUntil });
  registerBrandAdmin(admin, { origin, html, csrf, unavailable, waitUntil });
  registerPriceAdmin(admin, {
    origin,
    html,
    csrf,
    unavailable,
    waitUntil,
    pageNo,
  });

  // Anything else under /admin is a 404 inside the guard, never the public 404 page.
  admin.all("/admin/*", () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } }));
}
