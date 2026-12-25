/**
 * /admin/brands: hide registry entries that are not watch brands, or merge them into the
 * brand they belong to (migration 0018). Nothing is deleted; every action can be undone
 * with "Restore" and is written to the audit log. Registered inside registerAdmin's guard.
 */
import type { Hono } from "hono";
import { adminMessagePage } from "../render/admin/views.ts";
import { brandDetailPage, brandsAdminPage } from "../render/admin/brands.ts";
import type { Page } from "../render/pages.ts";
import { logAction } from "./log.ts";

export const MAX_HIDE_REASON = 200;
export const BRAND_SEARCH_LIMIT = 100;

export interface AdminBrandRow {
  id: number;
  slug: string;
  name: string;
  status: string | null;
  hidden_reason: string | null;
  hidden_at: string | null;
  target_slug: string | null;
  target_name: string | null;
}

export interface AdminBrandDetail extends AdminBrandRow {
  aliases: number;
  references: number;
  merged_here: number;
}

export type BrandFilter = "listed" | "hidden";

const SELECT = `SELECT b.id, b.slug, b.name, b.status, b.hidden_reason, b.hidden_at,
                       t.slug AS target_slug, t.name AS target_name
                  FROM brands b LEFT JOIN brands t ON t.id = b.merged_into_id`;

/** Brands whose name or slug contains `q` (all of them when q is empty), A–Z. */
export async function searchBrands(
  db: D1Database,
  q: string,
  filter: BrandFilter,
): Promise<{ rows: AdminBrandRow[]; total: number }> {
  const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
  const where = `(b.name LIKE ?1 ESCAPE '\\' OR b.slug LIKE ?1 ESCAPE '\\') AND b.hidden_reason IS ${filter === "hidden" ? "NOT " : ""}NULL`;
  const [{ results }, count] = await Promise.all([
    db
      .prepare(
        `${SELECT} WHERE ${where} ORDER BY b.name COLLATE NOCASE, b.slug LIMIT ${BRAND_SEARCH_LIMIT}`,
      )
      .bind(like)
      .all<AdminBrandRow>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM brands b WHERE ${where}`)
      .bind(like)
      .first<{ n: number }>(),
  ]);
  return { rows: results, total: count?.n ?? 0 };
}

export async function getAdminBrand(
  db: D1Database,
  slug: string,
): Promise<AdminBrandDetail | null> {
  return db
    .prepare(
      `${SELECT.replace(
        "FROM brands b",
        `, (SELECT COUNT(*) FROM brand_aliases a WHERE a.brand_id = b.id) AS aliases,
           (SELECT COUNT(*) FROM watch_references r WHERE r.brand_id = b.id) AS "references",
           (SELECT COUNT(*) FROM brands m WHERE m.merged_into_id = b.id) AS merged_here
           FROM brands b`,
      )} WHERE b.slug = ?`,
    )
    .bind(slug)
    .first<AdminBrandDetail>();
}

/** Hide a listed brand that is not a watch brand. False when it is already hidden or missing. */
export async function hideBrand(
  db: D1Database,
  id: number,
  reason: string,
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE brands SET hidden_reason = ?, merged_into_id = NULL, hidden_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND hidden_reason IS NULL`,
    )
    .bind(reason, id)
    .run();
  return r.meta.changes === 1;
}

/**
 * Merge a listed brand into another listed brand: hidden, with a 301 from its page and its
 * aliases resolving to the target. Entries already merged into it move to the target too,
 * so there are never chains.
 */
export async function mergeBrand(
  db: D1Database,
  id: number,
  targetSlug: string,
): Promise<
  | {
      ok: true;
      target: { id: number; slug: string; name: string };
      moved: number;
    }
  | { ok: false; error: string }
> {
  const target = await db
    .prepare(
      `SELECT id, slug, name FROM brands WHERE slug = ? AND hidden_reason IS NULL`,
    )
    .bind(targetSlug.toLowerCase())
    .first<{ id: number; slug: string; name: string }>();
  if (!target)
    return { ok: false, error: `No listed brand with slug “${targetSlug}”.` };
  if (target.id === id)
    return { ok: false, error: "A brand cannot be merged into itself." };
  const merged = await db
    .prepare(`UPDATE brands SET hidden_reason = ?, merged_into_id = ?, hidden_at = datetime('now'), updated_at = datetime('now') WHERE id = ? AND hidden_reason IS NULL`)
    .bind(`merged into ${target.name}`.slice(0, MAX_HIDE_REASON), target.id, id)
    .run();
  if (merged.meta.changes !== 1) return { ok: false, error: "The brand does not exist or is already hidden." };
  const moved = await db
    .prepare(`UPDATE brands SET merged_into_id = ?, updated_at = datetime('now') WHERE merged_into_id = ?`)
    .bind(target.id, id)
    .run();
  return { ok: true, target, moved: moved.meta.changes };
}

/** List a hidden or merged brand again. False when it was not hidden. */
/** Database statuses; "dead" is shown publicly as "defunct". */
export const BRAND_STATUSES = ["active", "dormant", "dead", "revived"] as const;
export type AdminBrandStatus = (typeof BRAND_STATUSES)[number] | null;

/** Set a listed brand's status (null = not yet researched). False when nothing changed. */
export async function setBrandStatus(db: D1Database, id: number, status: AdminBrandStatus): Promise<boolean> {
  const r = await db
    .prepare(`UPDATE brands SET status = ?, updated_at = datetime('now') WHERE id = ? AND hidden_reason IS NULL AND status IS NOT ?`)
    .bind(status, id, status)
    .run();
  return r.meta.changes === 1;
}

export async function restoreBrand(
  db: D1Database,
  id: number,
): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE brands SET hidden_reason = NULL, merged_into_id = NULL, hidden_at = NULL, updated_at = datetime('now') WHERE id = ? AND hidden_reason IS NOT NULL`,
    )
    .bind(id)
    .run();
  return r.meta.changes === 1;
}

/** Drop this datacentre's cached copies of the pages a change affects; elsewhere they expire within 5 minutes. */
export async function purgeBrandPages(
  origin: string,
  slugs: string[],
): Promise<void> {
  if (typeof caches === "undefined" || !("default" in caches)) return;
  const cache = (caches as unknown as { default: Cache }).default;
  const paths = [
    ...slugs.map((s) => `/brand/${s}`),
    "/brands",
    "/brands/dormant-and-defunct",
    "/sitemap.xml",
    "/api/registry/v1/brands.json",
    "/api/registry/v1/groups.json",
  ];
  for (const p of paths)
    await cache
      .delete(new Request(`${origin}${p}`, { method: "GET" }))
      .catch(() => {});
}

export interface BrandAdminDeps {
  origin: (c: any) => string;
  html: (p: Page, status?: number) => Response;
  csrf: (c: any) => Promise<string>;
  unavailable: (c: any) => Response;
  waitUntil: (c: any, p: Promise<unknown>) => void;
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const clean = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "").replace(/\s+/g, " ").trim().slice(0, max);

export function registerBrandAdmin(admin: Hono<any>, d: BrandAdminDeps): void {
  admin.get("/admin/brands", async (c) => {
    const q = clean(c.req.query("q"), 100);
    const filter: BrandFilter =
      c.req.query("show") === "hidden" ? "hidden" : "listed";
    try {
      const { rows, total } = await searchBrands(c.env.DB, q, filter);
      return d.html(brandsAdminPage(d.origin(c), rows, total, q, filter));
    } catch {
      return d.unavailable(c);
    }
  });

  admin.get("/admin/brands/:slug", async (c) => {
    const slug = c.req.param("slug");
    try {
      const b = SLUG.test(slug) ? await getAdminBrand(c.env.DB, slug) : null;
      if (!b)
        return d.html(
          adminMessagePage(d.origin(c), "Not found", "No such brand."),
          404,
        );
      return d.html(
        brandDetailPage(
          d.origin(c),
          b,
          await d.csrf(c),
          c.req.query("done") ? "Saved." : "",
        ),
      );
    } catch {
      return d.unavailable(c);
    }
  });

  const load = async (c: any) => {
    const slug = c.req.param("slug");
    return SLUG.test(slug) ? getAdminBrand(c.env.DB, slug) : null;
  };
  const nothing = (c: any, text: string) =>
    d.html(adminMessagePage(d.origin(c), "Nothing changed", text), 404);

  admin.post("/admin/brands/:slug/hide", async (c) => {
    const body = await c.req
      .parseBody()
      .catch(() => ({}) as Record<string, unknown>);
    const reason = clean(body.reason, MAX_HIDE_REASON);
    if (!reason)
      return d.html(
        adminMessagePage(
          d.origin(c),
          "A reason is needed",
          "Please go back and say what this entry is (a person, an association, a retailer…).",
        ),
        400,
      );
    try {
      const b = await load(c);
      if (!b || !(await hideBrand(c.env.DB, b.id, reason)))
        return nothing(c, "The brand does not exist or is already hidden.");
      await logAction(
        c.env.DB,
        c.get("admin"),
        "brand.hide",
        "brand",
        b.id,
        `${b.slug}: ${reason}`,
      );
      d.waitUntil(c, purgeBrandPages(d.origin(c), [b.slug]));
      return c.redirect(`/admin/brands/${b.slug}?done=1`, 303);
    } catch {
      return d.unavailable(c);
    }
  });

  admin.post("/admin/brands/:slug/merge", async (c) => {
    const body = await c.req
      .parseBody()
      .catch(() => ({}) as Record<string, unknown>);
    const target = clean(body.target, 100).toLowerCase();
    if (!SLUG.test(target))
      return d.html(
        adminMessagePage(
          d.origin(c),
          "A brand is needed",
          "Please go back and give the slug of the brand to merge into, e.g. alpina.",
        ),
        400,
      );
    try {
      const b = await load(c);
      if (!b) return nothing(c, "No such brand.");
      const r = await mergeBrand(c.env.DB, b.id, target);
      if (!r.ok)
        return d.html(
          adminMessagePage(d.origin(c), "Not merged", r.error),
          400,
        );
      await logAction(
        c.env.DB,
        c.get("admin"),
        "brand.merge",
        "brand",
        b.id,
        `${b.slug} -> ${r.target.slug}${r.moved ? ` (+${r.moved} moved)` : ""}`,
      );
      d.waitUntil(c, purgeBrandPages(d.origin(c), [b.slug, r.target.slug]));
      return c.redirect(`/admin/brands/${b.slug}?done=1`, 303);
    } catch {
      return d.unavailable(c);
    }
  });

  admin.post("/admin/brands/:slug/restore", async (c) => {
    try {
      const b = await load(c);
      if (!b || !(await restoreBrand(c.env.DB, b.id)))
        return nothing(c, "The brand does not exist or is already listed.");
      await logAction(
        c.env.DB,
        c.get("admin"),
        "brand.restore",
        "brand",
        b.id,
        b.slug,
      );
      d.waitUntil(
        c,
        purgeBrandPages(d.origin(c), [
          b.slug,
          ...(b.target_slug ? [b.target_slug] : []),
        ]),
      );
      return c.redirect(`/admin/brands/${b.slug}?done=1`, 303);
    } catch {
      return d.unavailable(c);
    }
  });

  admin.post("/admin/brands/:slug/status", async (c) => {
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
    const v = typeof body.status === "string" ? body.status : "";
    const status: AdminBrandStatus | undefined =
      v === "unknown" ? null : (BRAND_STATUSES as readonly string[]).includes(v) ? (v as AdminBrandStatus) : undefined;
    if (status === undefined) return d.html(adminMessagePage(d.origin(c), "Nothing changed", "Choose a status from the list."), 400);
    try {
      const b = await load(c);
      if (!b || !(await setBrandStatus(c.env.DB, b.id, status)))
        return nothing(c, "The brand does not exist, is hidden, or already has that status.");
      await logAction(c.env.DB, c.get("admin"), "brand.status", "brand", b.id, `${b.slug}: ${b.status ?? "unknown"} -> ${status ?? "unknown"}`);
      d.waitUntil(c, purgeBrandPages(d.origin(c), [b.slug]));
      return c.redirect(`/admin/brands/${b.slug}?done=1`, 303);
    } catch {
      return d.unavailable(c);
    }
  });
}
