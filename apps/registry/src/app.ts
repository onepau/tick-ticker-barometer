/**
 * Routes of the public brand registry Worker (working hostname prices.tick-ticker.com).
 *
 * Serves the registry feed that the GPHG, Only Watch and blog sites link from:
 *   GET /api/registry/v1/brands.json
 *   GET /api/registry/v1/groups.json
 * Slugs and canonical URLs are precomputed in the feed so consumers never run their
 * own copy of slugifyBrand.
 *
 * The Worker entry point (index.ts) wraps this app in a plain `{ fetch }` export,
 * which also serves service bindings.
 */
import { Hono, type Context } from "hono";
import {
  REGISTRY_ORIGIN,
  feed,
  getBrandVisibility,
  listBrandFeedRows,
  listSitemapRows,
  listGroupFeedRows,
  toBrandFeedItem,
  toGroupFeedItem,
} from "@baromontres/shared/registry";

import {
  PRICE_REPORTS,
  findPriceReport,
  getPublicPriceChanges,
  listBrandSlugsWithPublicPrices,
  listPriceSitemapRows,
  listReferenceFeedRows,
  pricesEnabled,
} from "@baromontres/shared/price-public";
import { registerAdmin } from "./admin/index.ts";
import { errorPageHtml } from "./render/html.ts";
import { ugcEnabled, type AuthEnv } from "./auth/config.ts";
import { registerAuthRoutes } from "./routes/auth.ts";
import { registerDiscussRoutes } from "./routes/discuss.ts";
import { parseCommentPage } from "./render/comments.ts";
import { registerContributeRoutes } from "./routes/contribute.ts";
import { registerMediaRoutes } from "./routes/media.ts";
import { llmsTxt } from "./render/llms.ts";
import { DEFAULT_SALT, MAX_BODY_BYTES, cleanPage, makeToken, readValues, submitContact } from "./contact.ts";
import { contactMessagePage, contactPage, contactThanksPage } from "./render/contact.ts";
import {
  increasesPage,
  methodologyPage,
  parseSort,
  DEFAULT_DIR,
  DEFAULT_SORT,
  pricesComingSoonHtml,
  pricesIndexPage,
} from "./render/price-hub.ts";
import { GALAXY_PATH, galaxyPage, loadGalaxy } from "./render/galaxy.ts";
import galaxyClient from "./galaxy/client.js.txt";
import { referencePricePage } from "./render/price-pages.ts";
import {
  brandPage,
  brandsIndexPage,
  dormantAndDefunctPage,
  groupPage,
  INDEPENDENT_SLUG,
  type Page,
  type PageOpts,
} from "./render/pages.ts";

export interface RegistryEnv extends AuthEnv {
  DB: D1Database;
  /** R2 bucket for reader photos (U5). Optional: without it the price form has no photo field. */
  UGC?: R2Bucket;
  /** Workers AI (U6): optional; without it nothing is scored and queues show "unscored". */
  AI?: Ai;
  /** Public origin for canonical URLs and the sitemap; defaults to REGISTRY_ORIGIN. */
  PUBLIC_ORIGIN?: string;
  /**
   * Feature flag for everything public about prices. "1" turns it on; anything else
   * (including unset) leaves the price routes as 404s and hides prices everywhere else.
   * Each brand also needs brands.prices_public = 1.
   */
  PRICES_PUBLIC?: string;
  /** Access team domain, Access application AUD, admin email allowlist and CSRF secret: see src/admin. */
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
  ADMIN_SECRET?: string;
  /** Salt for the contact form's signed timestamp and IP hash; a default is used if unset. */
  CONTACT_SALT?: string;
}

type Env = { Bindings: RegistryEnv };

/** Browsers and the edge keep a feed for an hour; consumers should cache it too. */
export const FEED_CACHE_CONTROL = "public, max-age=3600";

const FEED_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": FEED_CACHE_CONTROL,
  // Open data: any site may fetch it from the browser.
  "Access-Control-Allow-Origin": "*",
};

/** The Workers Cache API, when the runtime has one (absent in Node tests and on workers.dev). */
function edgeCache(): Cache | null {
  return typeof caches !== "undefined" && "default" in caches
    ? (caches as unknown as { default: Cache }).default
    : null;
}

function waitUntil(c: Context<Env>, promise: Promise<unknown>): void {
  try {
    c.executionCtx.waitUntil(promise);
  } catch {
    // No execution context (unit tests): let the promise run on its own.
    promise.catch(() => {});
  }
}

/**
 * Serve a JSON feed through the Cache API: a hit skips D1 entirely; a miss builds the
 * body, returns it and stores a copy for the next request.
 */
async function cachedJson(
  c: Context<Env>,
  build: () => Promise<unknown>,
): Promise<Response> {
  const cache = edgeCache();
  // Key on the path only so query strings can't fragment or bypass the cache.
  const key = new Request(new URL(c.req.path, c.req.url).toString(), {
    method: "GET",
  });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const res = new Response(JSON.stringify(await build()), {
    status: 200,
    headers: FEED_HEADERS,
  });
  if (cache) waitUntil(c, cache.put(key, res.clone()));
  return res;
}

/** HTML pages are cached briefly: a data fix shows up within minutes, D1 is spared. */
export const PAGE_CACHE_CONTROL = "public, max-age=300";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": PAGE_CACHE_CONTROL,
  "X-Content-Type-Options": "nosniff",
};

const originOf = (c: Context<Env>): string => c.env.PUBLIC_ORIGIN ?? REGISTRY_ORIGIN;
const pageOpts = (c: Context<Env>): PageOpts => ({ prices: pricesEnabled(c.env) });

/**
 * Serve a page through the Cache API. `keyQuery` is the already-normalised query string
 * (only the parameters a page understands), so stray parameters can't fragment the cache.
 * Only 200s are stored; a null page is the caller's 404.
 */
async function cachedPage(
  c: Context<Env>,
  keyQuery: string,
  contentType: string,
  build: () => Promise<{ body: string } | null>,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  const cache = edgeCache();
  const keyUrl = new URL(c.req.path, c.req.url);
  keyUrl.search = keyQuery;
  const key = new Request(keyUrl.toString(), { method: "GET" });
  if (cache) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  const built = await build();
  if (!built) return notFoundPage(c);
  const res = new Response(withSignInLink(c, contentType, built.body), {
    status: 200,
    headers: { ...HTML_HEADERS, "Content-Type": contentType, ...extraHeaders },
  });
  if (cache) waitUntil(c, cache.put(key, res.clone()));
  return res;
}

/**
 * While accounts are on, cached HTML gets a plain "Sign in" link in the masthead. It is the
 * same bytes for every visitor: cached pages never read the session cookie.
 */
function withSignInLink(c: Context<Env>, contentType: string, body: string): string {
  if (!ugcEnabled(c.env) || !contentType.startsWith("text/html")) return body;
  return body.replace("</nav>\n</div></header>", '<a href="/auth/login">Sign in</a></nav>\n</div></header>');
}

/** 410 for a registry entry that was removed because it is not a watch brand. */
function gonePage(c: Context<Env>): Response {
  return new Response(
    errorPageHtml(
      originOf(c),
      410,
      "Not listed",
      "This name was removed from the registry because it is not a watch brand.",
    ),
    {
      status: 410,
      headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=300", "X-Robots-Tag": "noindex" },
    },
  );
}

function notFoundPage(c: Context<Env>): Response {
  return new Response(
    errorPageHtml(
      originOf(c),
      404,
      "Page not found",
      "There is no brand, group or page at this address.",
    ),
    {
      status: 404,
      headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=60" },
    },
  );
}

/** Every /prices address while PRICES_PUBLIC is off: a 404 that says what launches in January. */
function pricesOffPage(c: Context<Env>): Response {
  return new Response(pricesComingSoonHtml(originOf(c)), {
    status: 404,
    headers: { ...HTML_HEADERS, "Cache-Control": "public, max-age=60" },
  });
}

const htmlPage = (
  c: Context<Env>,
  keyQuery: string,
  build: () => Promise<Page | null>,
): Promise<Response> =>
  cachedPage(c, keyQuery, HTML_HEADERS["Content-Type"], async () => {
    const p = await build();
    return p ? { body: p.html } : null;
  });

const xmlEscape = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function createRegistryApp(): Hono<Env> {
  const app = new Hono<Env>();

  app.get("/api/registry/v1/brands.json", (c) =>
    cachedJson(c, async () => {
      // price_url is filled only while PRICES_PUBLIC is on, for brands with public prices.
      const priceSlugs = pricesEnabled(c.env)
        ? await listBrandSlugsWithPublicPrices(c.env.DB)
        : new Set<string>();
      return feed(
        (await listBrandFeedRows(c.env.DB)).map((r) =>
          toBrandFeedItem(r, originOf(c), priceSlugs),
        ),
      );
    }),
  );

  // References with a public price page (404 while prices are off): GPHG and Only Watch
  // match their watches against `ref_code` and link to `url`.
  app.get("/api/registry/v1/references.json", (c) =>
    pricesEnabled(c.env)
      ? cachedJson(c, async () =>
          feed(
            (await listReferenceFeedRows(c.env.DB)).map((r) => ({
              id: r.id,
              slug: r.slug,
              brand: { slug: r.brand_slug, name: r.brand_name, url: `${originOf(c)}/brand/${r.brand_slug}` },
              ref_code: r.ref_code,
              family: r.family,
              name: r.name,
              markets: r.markets.split(","),
              last_checked: r.last_checked.slice(0, 10),
              url: `${originOf(c)}/prices/${r.slug}`,
            })),
          ),
        )
      : c.json({ error: "not_found" }, 404),
  );

  app.get("/api/registry/v1/groups.json", (c) =>
    cachedJson(c, async () =>
      feed((await listGroupFeedRows(c.env.DB)).map((r) =>
        toGroupFeedItem(r, originOf(c)),
      )),
    ),
  );

  app.get("/api/registry/v1", (c) =>
    c.json(
      {
        version: 1,
        endpoints: [
          "/api/registry/v1/brands.json",
          "/api/registry/v1/groups.json",
          ...(pricesEnabled(c.env) ? ["/api/registry/v1/references.json"] : []),
        ],
      },
      200,
      {
        "Cache-Control": FEED_CACHE_CONTROL,
        "Access-Control-Allow-Origin": "*",
      },
    ),
  );

  // ── Pages (server-rendered HTML, English only) ──────────────────────────────

  app.get("/", (c) => c.redirect("/brands", 302));

  app.get("/brand/:slug", async (c) => {
    const slug = c.req.param("slug");
    // GPHG lower-cases slugs; send an upper-case URL to its canonical form.
    if (slug !== slug.toLowerCase()) return c.redirect(`/brand/${slug.toLowerCase()}`, 301);
    // Hidden entries (0018): merged ones move to their brand, the rest are gone.
    const v = await getBrandVisibility(c.env.DB, slug);
    if (v?.hidden_reason != null) {
      if (v.target_slug) return c.redirect(`/brand/${v.target_slug}`, 301);
      return gonePage(c);
    }
    return htmlPage(c, "", () => brandPage(c.env.DB, originOf(c), slug, pageOpts(c)));
  });

  app.get("/group/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (slug !== slug.toLowerCase()) return c.redirect(`/group/${slug.toLowerCase()}`, 301);
    return htmlPage(c, "", () => groupPage(c.env.DB, originOf(c), slug, pageOpts(c)));
  });

  app.get("/brands", (c) => {
    const q = new URL(c.req.url).searchParams;
    // "dead" is the database word; the public one is "defunct".
    if (q.get("status") === "dead") {
      q.set("status", "defunct");
      return c.redirect(`/brands?${q}`, 301);
    }
    // Cache key: only the two filter parameters, in a fixed order.
    const norm = new URLSearchParams();
    for (const k of ["status", "group"]) {
      const v = q.get(k);
      if (v) norm.set(k, v);
    }
    return htmlPage(c, norm.toString(), async () =>
      brandsIndexPage(c.env.DB, originOf(c), norm, pageOpts(c)),
    );
  });

  app.get("/brands/dormant-and-dead", (c) =>
    c.redirect("/brands/dormant-and-defunct", 301),
  );

  app.get("/brands/dormant-and-defunct", (c) =>
    htmlPage(c, "", () => dormantAndDefunctPage(c.env.DB, originOf(c), pageOpts(c))),
  );

  // ── Prices (behind PRICES_PUBLIC; 404 while the flag is off) ───────────────

  app.get("/prices", (c) =>
    pricesEnabled(c.env) ? htmlPage(c, "", () => pricesIndexPage(c.env.DB, originOf(c))) : pricesOffPage(c),
  );

  // Registered before /prices/:slug so "methodology" is not read as a report.
  app.get("/prices/methodology", (c) =>
    pricesEnabled(c.env) ? htmlPage(c, "", async () => methodologyPage(originOf(c))) : pricesOffPage(c),
  );

  // The price galaxy: page, data and script, all three gated. The data reads every countable
  // price, so it is cached for an hour, like the feeds.
  const today = () => new Date().toISOString().slice(0, 10);
  app.get(GALAXY_PATH, (c) =>
    pricesEnabled(c.env)
      ? cachedPage(c, "", HTML_HEADERS["Content-Type"], async () => ({ body: (await galaxyPage(c.env.DB, originOf(c), today())).html }), {
          "Cache-Control": FEED_CACHE_CONTROL,
        })
      : pricesOffPage(c),
  );
  app.get(`${GALAXY_PATH}.json`, (c) =>
    pricesEnabled(c.env)
      ? cachedJson(c, () => loadGalaxy(c.env.DB, today()))
      : c.json({ error: "not_found" }, 404),
  );
  app.get(`${GALAXY_PATH}.js`, (c) =>
    pricesEnabled(c.env)
      ? c.body(galaxyClient, 200, {
          "Content-Type": "text/javascript; charset=utf-8",
          "Cache-Control": FEED_CACHE_CONTROL,
          "X-Content-Type-Options": "nosniff",
        })
      : c.json({ error: "not_found" }, 404),
  );

  // Yearly report, e.g. /prices/increases-2027; sorting is a query string (sort, dir).
  app.get("/prices/:slug", (c) => {
    const report = findPriceReport(c.req.param("slug"));
    if (!pricesEnabled(c.env)) return pricesOffPage(c);
    if (!report) return notFoundPage(c);
    const q = new URL(c.req.url).searchParams;
    const { sort, dir } = parseSort(q);
    // Cache key: the sort order only, normalised, so stray parameters cannot fragment it.
    const key = sort === DEFAULT_SORT && dir === DEFAULT_DIR ? "" : `sort=${sort}&dir=${dir}`;
    return htmlPage(c, key, () =>
      increasesPage(c.env.DB, originOf(c), report, new URLSearchParams(key)),
    );
  });

  app.get("/prices/:brand/:ref", async (c) => {
    if (!pricesEnabled(c.env)) return pricesOffPage(c);
    const { brand, ref } = c.req.param();
    const slug = `${brand}/${ref}`;
    if (slug !== slug.toLowerCase()) return c.redirect(`/prices/${slug.toLowerCase()}`, 301);
    // Comment pages ("older comments") are part of the cache key; page 1 keeps the plain key.
    const cpage = ugcEnabled(c.env) ? parseCommentPage(c.req.query("cpage")) : 1;
    return htmlPage(c, cpage > 1 ? `cpage=${cpage}` : "", () =>
      referencePricePage(c.env.DB, originOf(c), slug, {
        readerPrices: ugcEnabled(c.env),
        comments: { enabled: ugcEnabled(c.env), page: cpage },
      }),
    );
  });

  app.get("/sitemap.xml", (c) =>
    cachedPage(c, "", "application/xml; charset=utf-8", async () => {
      const origin = originOf(c);
      const rows = await listSitemapRows(c.env.DB);
      const url = (loc: string, lastmod?: string) =>
        `<url><loc>${xmlEscape(origin + loc)}</loc>${
          lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ""
        }</url>`;
      const urls = [
        url("/brands"),
        url("/brands/dormant-and-defunct"),
        url(`/group/${INDEPENDENT_SLUG}`),
        ...rows.map((r) => url(`/${r.kind}/${r.slug}`, r.updated_at)),
      ];
      if (pricesEnabled(c.env)) {
        // Price pages only while the flag is on; lastmod is the latest snapshot.
        const refs = await listPriceSitemapRows(c.env.DB);
        if (refs.length) {
          const latest = refs.map((r) => r.lastmod).sort().pop();
          urls.push(url("/prices", latest), url(GALAXY_PATH, latest), url("/prices/methodology"));
          // A report with no changes is noindex, so it stays out of the sitemap.
          for (const report of PRICE_REPORTS) {
            const changes = await getPublicPriceChanges(c.env.DB, report);
            if (changes.length)
              urls.push(url(`/prices/${report.slug}`, changes.map((x) => x.current_captured_at).sort().pop()));
          }
          urls.push(...refs.map((r) => url(`/prices/${r.slug}`, r.lastmod)));
        }
      }
      return {
        body: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`,
      };
    }),
  );

  // ── Contact form (not behind PRICES_PUBLIC; noindex, not in the sitemap) ────

  const NO_STORE = { ...HTML_HEADERS, "Cache-Control": "no-store" };
  const salt = (c: Context<Env>) => c.env.CONTACT_SALT || DEFAULT_SALT;

  app.get("/contact", async (c) => {
    const page = cleanPage(new URL(c.req.url).searchParams.get("page"));
    const token = await makeToken(salt(c), Date.now());
    return new Response(
      contactPage(originOf(c), token, { name: "", email: "", page, message: "" }).html,
      { status: 200, headers: NO_STORE },
    );
  });

  app.get("/contact/thanks", (c) =>
    new Response(contactThanksPage(originOf(c)).html, { status: 200, headers: NO_STORE }),
  );

  app.post("/contact", async (c) => {
    const length = Number(c.req.header("content-length") ?? 0);
    if (length > MAX_BODY_BYTES)
      return new Response(
        contactMessagePage(originOf(c), "Message too long", "Please shorten your message and try again.").html,
        { status: 413, headers: NO_STORE },
      );
    let body: Record<string, unknown> = {};
    try {
      body = await c.req.parseBody();
    } catch {
      /* an unreadable body is treated as empty and fails validation */
    }
    const now = Date.now();
    const result = await submitContact({
      db: c.env.DB,
      salt: salt(c),
      ip: c.req.header("cf-connecting-ip") ?? "unknown",
      now,
      body,
    });
    const respond = (page: { html: string }, status: number) =>
      new Response(page.html, { status, headers: NO_STORE });
    switch (result.kind) {
      case "stored":
      case "silent":
        // POST-redirect-GET; a bot that tripped a defence sees exactly the same.
        return c.redirect("/contact/thanks", 303);
      case "errors":
        return respond(
          contactPage(originOf(c), await makeToken(salt(c), now), readValues(body), result.errors),
          400,
        );
      case "limited":
        return respond(
          contactMessagePage(originOf(c), "Too many messages", "You have sent several messages in the last hour. Please try again later."),
          429,
        );
      default:
        return respond(
          contactMessagePage(originOf(c), "Contact form unavailable", "We could not save your message just now. Please try again later."),
          503,
        );
    }
  });

  // ── Reader accounts (/auth/*, /account*; 404 unless UGC_ENABLED) and /privacy, /terms ──
  registerAuthRoutes(app, {
    originOf,
    notFound: notFoundPage,
    waitUntil,
    cached: (c, build) => htmlPage(c, "", build),
  });
  registerDiscussRoutes(app, { originOf, notFound: notFoundPage, waitUntil });
  registerContributeRoutes(app, { originOf, notFound: notFoundPage, waitUntil });
  registerMediaRoutes(app, { notFound: notFoundPage });
  registerAdmin(app);

  app.get("/llms.txt", (c) =>
    c.text(llmsTxt(originOf(c), pricesEnabled(c.env)), 200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    }),
  );

  app.get("/robots.txt", (c) =>
    c.text(`User-agent: *\nAllow: /\nDisallow: /auth/\nDisallow: /account\nDisallow: /contribute/\nDisallow: /discuss/\nDisallow: /media/r/\nDisallow: /admin\n\nSitemap: ${originOf(c)}/sitemap.xml\n`, 200, {
      "Cache-Control": "public, max-age=3600",
    }),
  );

  app.notFound((c) =>
    c.req.path.startsWith("/api/") ? c.json({ error: "not_found" }, 404) : notFoundPage(c),
  );

  app.onError((err, c) => {
    console.error("registry error", err);
    if (!c.req.path.startsWith("/api/"))
      return new Response(
        errorPageHtml(originOf(c), 500, "Something went wrong", "Please try again in a moment."),
        { status: 500, headers: { ...HTML_HEADERS, "Cache-Control": "no-store" } },
      );
    return c.json({ error: "internal_error" }, 500, {
      "Cache-Control": "no-store",
    });
  });

  return app;
}
