/**
 * GET /media/r/<id>: a reader's price photo, public only while its price is `approved`.
 *
 * The object key is `p/<id>` in R2. The image is served as the type sniffed at upload,
 * with headers that stop a browser treating it as anything else. 404 (no detail) when
 * UGC is off, the bucket is not bound, the id is malformed, the price is not approved or
 * the object is gone. Never carries cookies or per-user content.
 */
import type { Context, Hono } from "hono";
import type { RegistryEnv } from "../app.ts";
import { ugcEnabled } from "../auth/config.ts";
import { PHOTO_ID } from "../ugc/photo.ts";

type E = { Bindings: RegistryEnv };

/** Headers shared by the public route and the admin preview. */
export const PHOTO_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; sandbox",
  "X-Robots-Tag": "noindex",
};

export function registerMediaRoutes(app: Hono<E>, deps: { notFound: (c: Context<E>) => Response }): void {
  app.get("/media/r/:id", async (c) => {
    const id = c.req.param("id");
    if (!ugcEnabled(c.env) || !c.env.UGC || !PHOTO_ID.test(id)) return deps.notFound(c);
    let row: { photo_type: string | null } | null = null;
    try {
      row = await c.env.DB.prepare(`SELECT photo_type FROM user_prices WHERE photo_key = ? AND status = 'approved'`).bind(`p/${id}`).first();
    } catch {
      return deps.notFound(c);
    }
    if (!row?.photo_type) return deps.notFound(c);
    const obj = await c.env.UGC.get(`p/${id}`);
    if (!obj) return deps.notFound(c);
    return new Response(obj.body, {
      status: 200,
      headers: { ...PHOTO_HEADERS, "Content-Type": row.photo_type, "Cache-Control": "public, max-age=86400" },
    });
  });
}
