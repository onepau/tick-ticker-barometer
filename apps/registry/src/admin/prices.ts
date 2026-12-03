/** /admin/prices: the moderation queue for reader-reported prices. Registered inside registerAdmin's guard. */
import type { Hono } from "hono";
import { adminMessagePage } from "../render/admin/views.ts";
import { priceDetailPage, pricesListPage } from "../render/admin/prices.ts";
import type { Page } from "../render/pages.ts";
import { MAX_REASON, approvePrice, countByStatus, getAdminPrice, listAdmin, matchPrice, purgeReferencePage, rejectPrice, type AdminFilter } from "../ugc/prices.ts";
import { PHOTO_HEADERS } from "../routes/media.ts";
import { notifyDecision } from "../ugc/notify.ts";
import { logAction } from "./log.ts";

export interface PriceAdminDeps {
  origin: (c: any) => string;
  html: (p: Page, status?: number) => Response;
  csrf: (c: any) => Promise<string>;
  unavailable: (c: any) => Response;
  waitUntil: (c: any, p: Promise<unknown>) => void;
  pageNo: (s: string | undefined) => number;
}

const positiveId = (s: string): number | null => (/^[1-9]\d{0,9}$/.test(s) ? Number(s) : null);
const FILTERS = ["pending", "approved", "rejected", "withdrawn", "all"];

export function registerPriceAdmin(admin: Hono<any>, d: PriceAdminDeps): void {
  admin.get("/admin/prices", async (c) => {
    const q = c.req.query("status") ?? "pending";
    const status = (FILTERS.includes(q) ? q : "pending") as AdminFilter;
    const page = d.pageNo(c.req.query("page"));
    try {
      const [list, counts] = await Promise.all([listAdmin(c.env.DB, status, page), countByStatus(c.env.DB)]);
      return d.html(pricesListPage(d.origin(c), list.rows, status, page, list.total, counts));
    } catch {
      return d.unavailable(c);
    }
  });

  admin.get("/admin/prices/:id", async (c) => {
    const id = positiveId(c.req.param("id"));
    try {
      const p = id ? await getAdminPrice(c.env.DB, id) : null;
      if (!p) return d.html(adminMessagePage(d.origin(c), "Not found", "No such price."), 404);
      return d.html(priceDetailPage(d.origin(c), p, await d.csrf(c), c.req.query("done") ? "Saved." : ""));
    } catch {
      return d.unavailable(c);
    }
  });

  // Preview for the moderator, whatever the status (the admin area is behind Access). Never cached.
  admin.get("/admin/prices/:id/photo", async (c) => {
    const id = positiveId(c.req.param("id"));
    try {
      const p = id ? await getAdminPrice(c.env.DB, id) : null;
      const obj = p?.photo_key && p.photo_type && c.env.UGC ? await c.env.UGC.get(p.photo_key) : null;
      if (!p || !obj) return d.html(adminMessagePage(d.origin(c), "Not found", "No photo for this price."), 404);
      return new Response(obj.body, { headers: { ...PHOTO_HEADERS, "Content-Type": p.photo_type!, "Cache-Control": "private, no-store" } });
    } catch {
      return d.unavailable(c);
    }
  });

  const nothing = (c: any) => d.html(adminMessagePage(d.origin(c), "Nothing changed", "The price does not exist or is not in a state where that is possible."), 404);

  admin.post("/admin/prices/:id/approve", async (c) => {
    const id = positiveId(c.req.param("id"));
    try {
      const r = id ? await approvePrice(c.env.DB, id, c.get("admin")) : false;
      if (!r) return nothing(c);
      await logAction(c.env.DB, c.get("admin"), "price.approve", "user_price", id!);
      d.waitUntil(c, purgeReferencePage(d.origin(c), [r.slug]));
      d.waitUntil(c, notifyDecision(c.env, "price", id!, "approved", null, d.origin(c)));
    } catch {
      return d.unavailable(c);
    }
    return c.redirect(`/admin/prices/${id}?done=1`, 303);
  });

  admin.post("/admin/prices/:id/reject", async (c) => {
    const id = positiveId(c.req.param("id"));
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const reason = (typeof body.reason === "string" ? body.reason : "").replace(/\s+/g, " ").trim().slice(0, MAX_REASON);
    if (!reason) return d.html(adminMessagePage(d.origin(c), "A reason is needed", "Please go back and give a reason for rejecting this price."), 400);
    try {
      const r = id ? await rejectPrice(c.env.DB, id, c.get("admin"), reason, c.env.UGC) : false;
      if (!r) return nothing(c);
      await logAction(c.env.DB, c.get("admin"), "price.reject", "user_price", id!, reason);
      d.waitUntil(c, purgeReferencePage(d.origin(c), [r.slug]));
      d.waitUntil(c, notifyDecision(c.env, "price", id!, "rejected", reason, d.origin(c)));
    } catch {
      return d.unavailable(c);
    }
    return c.redirect(`/admin/prices/${id}?done=1`, 303);
  });

  admin.post("/admin/prices/:id/match", async (c) => {
    const id = positiveId(c.req.param("id"));
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const field = (k: string) => (typeof body[k] === "string" ? (body[k] as string).trim().slice(0, 150) : "");
    const brand = field("brand");
    const reference = field("reference");
    try {
      const r = id ? await matchPrice(c.env.DB, id, brand, reference) : null;
      if (!r) return nothing(c);
      if (!r.ok) return d.html(adminMessagePage(d.origin(c), "Not matched", r.error), 400);
      await logAction(c.env.DB, c.get("admin"), "price.match", "user_price", id!, [brand && `brand=${brand}`, reference && `reference=${reference}`].filter(Boolean).join(" ") || null);
      d.waitUntil(c, purgeReferencePage(d.origin(c), r.purge));
    } catch {
      return d.unavailable(c);
    }
    return c.redirect(`/admin/prices/${id}?done=1`, 303);
  });
}
