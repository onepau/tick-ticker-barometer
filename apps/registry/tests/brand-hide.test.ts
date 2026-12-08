import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { findBrandByAlias } from "@baromontres/shared/registry";
import { createRegistryApp } from "../src/app.ts";
import { resetAccessCache } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { planHide } from "../scripts/hide-brands.ts";
import { createTestD1, type TestD1 } from "./d1.ts";

const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-tag-123";
const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "admin-secret-for-tests";
const ctx = () =>
  ({
    waitUntil: () => {},
    passThroughOnException: () => {},
    props: {},
  }) as unknown as ExecutionContext;
const app = createRegistryApp();

const b64u = (b: ArrayBuffer | string) => {
  const bytes =
    typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
};

let pair: CryptoKeyPair;
let jwks: { keys: unknown[] };
beforeAll(async () => {
  pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  jwks = {
    keys: [
      {
        ...(await crypto.subtle.exportKey("jwk", pair.publicKey)),
        kid: "k1",
        alg: "RS256",
        use: "sig",
      },
    ],
  };
});

async function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }));
  const payload = b64u(
    JSON.stringify({
      aud: [AUD],
      iss: `https://${TEAM}`,
      exp: now + 300,
      iat: now,
      email: "paul@example.com",
    }),
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    pair.privateKey,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${b64u(sig)}`;
}

let t: TestD1;
const env = () => ({
  DB: t.db,
  PUBLIC_ORIGIN: ORIGIN,
  ACCESS_TEAM_DOMAIN: TEAM,
  ACCESS_AUD: AUD,
  ADMIN_SECRET: SECRET,
});
const pub = (path: string) =>
  app.request(path, {}, { DB: t.db, PUBLIC_ORIGIN: ORIGIN }, ctx());
const adminGet = async (path: string) =>
  app.request(
    path,
    { headers: { "Cf-Access-Jwt-Assertion": await jwt() } },
    env(),
    ctx(),
  );
const adminPost = async (path: string, fields: Record<string, string> = {}) =>
  app.request(
    path,
    {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "Cf-Access-Jwt-Assertion": await jwt(),
        Origin: ORIGIN,
      },
      body: new URLSearchParams({
        csrf: await csrfToken(SECRET, "paul@example.com"),
        ...fields,
      }),
    },
    env(),
    ctx(),
  );

const brand = (slug: string, name: string, extra = "") =>
  Number(
    t.raw
      .prepare(
        `INSERT INTO brands (slug, name, status, founded_year${extra ? ", group_id" : ""}) VALUES (?, ?, 'active', 1900${extra ? ", ?" : ""})`,
      )
      .run(...[slug, name, ...(extra ? [Number(extra)] : [])]).lastInsertRowid,
  );
const row = (slug: string) =>
  t.raw.prepare(`SELECT * FROM brands WHERE slug = ?`).get(slug) as Record<
    string,
    any
  >;
const hide = (slug: string, reason: string, into?: string) =>
  t.raw
    .prepare(
      `UPDATE brands SET hidden_reason = ?, merged_into_id = (SELECT id FROM brands WHERE slug = ?), hidden_at = datetime('now') WHERE slug = ?`,
    )
    .run(reason, into ?? null, slug);

beforeEach(() => {
  resetAccessCache();
  t = createTestD1();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(jwks), { status: 200 })),
  );
  const g = Number(
    t.raw
      .prepare(
        `INSERT INTO groups (slug, name) VALUES ('swatch', 'Swatch Group')`,
      )
      .run().lastInsertRowid,
  );
  brand("alpina", "Alpina");
  brand("alpina-x-watch-angels", "Alpina x Watch Angels");
  brand("alain-dominique-perrin", "Alain Dominique Perrin", String(g));
  brand("omega", "Omega", String(g));
  t.raw
    .prepare(
      `INSERT INTO brand_aliases (alias, source, brand_id) VALUES ('77', 'gphg', (SELECT id FROM brands WHERE slug = 'alpina-x-watch-angels'))`,
    )
    .run();
  t.raw
    .prepare(
      `INSERT INTO brand_aliases (alias, source, brand_id) VALUES ('88', 'gphg', (SELECT id FROM brands WHERE slug = 'alain-dominique-perrin'))`,
    )
    .run();
});

describe("public pages hide entries that are not brands", () => {
  beforeEach(() => {
    hide("alain-dominique-perrin", "a person");
    hide("alpina-x-watch-angels", "merged into Alpina", "alpina");
  });

  it("410 for a hidden entry, 301 to the target for a merged one", async () => {
    const gone = await pub("/brand/alain-dominique-perrin");
    expect(gone.status).toBe(410);
    expect(gone.headers.get("x-robots-tag")).toContain("noindex");
    const moved = await pub("/brand/alpina-x-watch-angels");
    expect(moved.status).toBe(301);
    expect(moved.headers.get("location")).toBe("/brand/alpina");
    expect((await pub("/brand/alpina")).status).toBe(200);
  });

  it("leaves the A–Z list, the group page and counts, the feed and the sitemap", async () => {
    const az = await (await pub("/brands")).text();
    expect(az).toContain("Alpina");
    expect(az).not.toContain("Alain Dominique Perrin");
    expect(az).not.toContain("Watch Angels");
    const group = await (await pub("/group/swatch")).text();
    expect(group).toContain("Omega");
    expect(group).not.toContain("Perrin");
    const feed = await (await pub("/api/registry/v1/brands.json")).text();
    expect(feed).not.toContain("alain-dominique-perrin");
    expect(feed).not.toContain("alpina-x-watch-angels");
    const groups = (await (
      await pub("/api/registry/v1/groups.json")
    ).json()) as { items: { slug: string; brand_count: number }[] };
    expect(groups.items.find((g) => g.slug === "swatch")?.brand_count).toBe(1);
    const sitemap = await (await pub("/sitemap.xml")).text();
    expect(sitemap).toContain("/brand/alpina<");
    expect(sitemap).not.toContain("perrin");
    expect(sitemap).not.toContain("watch-angels");
  });

  it("aliases follow a merge and drop a hidden entry", async () => {
    expect((await findBrandByAlias(t.db, "gphg", "77"))?.slug).toBe("alpina");
    expect(await findBrandByAlias(t.db, "gphg", "88")).toBeNull();
  });
});

describe("/admin/brands", () => {
  it("lists and searches brands behind Access", async () => {
    expect((await app.request("/admin/brands", {}, env(), ctx())).status).toBe(
      403,
    );
    const html = await (await adminGet("/admin/brands?q=alp")).text();
    expect(html).toContain("Alpina x Watch Angels");
    expect(html).not.toContain("Omega");
  });

  it("hides with a reason, logs it, and restores", async () => {
    expect(
      (await adminPost("/admin/brands/alain-dominique-perrin/hide")).status,
    ).toBe(400);
    const r = await adminPost("/admin/brands/alain-dominique-perrin/hide", {
      reason: "a person",
    });
    expect(r.status).toBe(303);
    expect(row("alain-dominique-perrin").hidden_reason).toBe("a person");
    expect((await pub("/brand/alain-dominique-perrin")).status).toBe(410);
    expect(
      await (await adminGet("/admin/brands?show=hidden")).text(),
    ).toContain("hidden: a person");
    // Hiding twice changes nothing.
    expect(
      (
        await adminPost("/admin/brands/alain-dominique-perrin/hide", {
          reason: "again",
        })
      ).status,
    ).toBe(404);
    expect(
      (await adminPost("/admin/brands/alain-dominique-perrin/restore")).status,
    ).toBe(303);
    expect(row("alain-dominique-perrin").hidden_reason).toBeNull();
    expect((await pub("/brand/alain-dominique-perrin")).status).toBe(200);
    const log = t.raw
      .prepare(`SELECT action, reason FROM moderation_log ORDER BY id`)
      .all() as { action: string; reason: string }[];
    expect(log.map((l) => l.action)).toEqual(["brand.hide", "brand.restore"]);
    expect(log[0]!.reason).toBe("alain-dominique-perrin: a person");
  });

  it("merges into a listed brand only, and moves entries already merged into it", async () => {
    expect(
      (
        await adminPost("/admin/brands/alpina-x-watch-angels/merge", {
          target: "alpina-x-watch-angels",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await adminPost("/admin/brands/alpina-x-watch-angels/merge", {
          target: "nope",
        })
      ).status,
    ).toBe(400);
    hide("alain-dominique-perrin", "a person");
    expect(
      (
        await adminPost("/admin/brands/alpina-x-watch-angels/merge", {
          target: "alain-dominique-perrin",
        })
      ).status,
    ).toBe(400);

    // Something already merged into Omega moves with it when Omega is merged into Alpina.
    hide("alain-dominique-perrin", "merged into Omega", "omega");
    expect(
      (await adminPost("/admin/brands/omega/merge", { target: "alpina" }))
        .status,
    ).toBe(303);
    expect(row("omega").merged_into_id).toBe(row("alpina").id);
    expect(row("omega").hidden_reason).toBe("merged into Alpina");
    expect(row("alain-dominique-perrin").merged_into_id).toBe(row("alpina").id);
    expect((await pub("/brand/omega")).headers.get("location")).toBe(
      "/brand/alpina",
    );
  });

  it("escapes names", async () => {
    brand("xss", `<img src=x onerror=alert(1)>`);
    const html = await (await adminGet("/admin/brands/xss")).text();
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img");
  });
});

describe("/admin/brands status", () => {
  it("sets a status, shows it publicly, logs it and refuses bad values", async () => {
    const page = await (await adminGet("/admin/brands/alpina")).text();
    expect(page).toContain('<option value="active" selected>Active</option>');
    expect((await adminPost("/admin/brands/alpina/status", { status: "bogus" })).status).toBe(400);
    expect((await adminPost("/admin/brands/alpina/status", { status: "dormant" })).status).toBe(303);
    expect(row("alpina").status).toBe("dormant");
    expect(await (await pub("/brands/dormant-and-defunct")).text()).toContain("Alpina");
    // Same status again: nothing changes.
    expect((await adminPost("/admin/brands/alpina/status", { status: "dormant" })).status).toBe(404);
    expect((await adminPost("/admin/brands/alpina/status", { status: "dead" })).status).toBe(303);
    expect((await adminPost("/admin/brands/alpina/status", { status: "unknown" })).status).toBe(303);
    expect(row("alpina").status).toBeNull();
    const log = t.raw.prepare(`SELECT action, reason FROM moderation_log ORDER BY id`).all() as { action: string; reason: string }[];
    expect(log.map((l) => l.reason)).toEqual(["alpina: active -> dormant", "alpina: dormant -> dead", "alpina: dead -> unknown"]);
    expect(new Set(log.map((l) => l.action))).toEqual(new Set(["brand.status"]));
  });

  it("does not change a hidden brand and shows no status form for it", async () => {
    hide("alain-dominique-perrin", "a person");
    expect((await adminPost("/admin/brands/alain-dominique-perrin/status", { status: "dormant" })).status).toBe(404);
    expect(await (await adminGet("/admin/brands/alain-dominique-perrin")).text()).not.toContain("/status");
  });
});

describe("bulk list (scripts/hide-brands.ts)", () => {
  const plan = (rows: Record<string, string>[]) =>
    planHide(
      rows.map((r) => ({ slug: "", action: "", value: "", note: "", ...r })),
    );

  it("hides, merges and restores, guarded and logged, and is idempotent", () => {
    const { sql, counts } = plan([
      { slug: "alain-dominique-perrin", action: "hide", value: "a person" },
      { slug: "alpina-x-watch-angels", action: "merge", value: "alpina" },
      {},
    ]);
    expect(counts).toEqual({ hide: 1, merge: 1, restore: 0 });
    t.raw.exec(sql);
    t.raw.exec(sql);
    expect(row("alain-dominique-perrin").hidden_reason).toBe("a person");
    expect(row("alpina-x-watch-angels").merged_into_id).toBe(row("alpina").id);
    expect(row("alpina-x-watch-angels").hidden_reason).toBe(
      "merged into Alpina",
    );
    const log = t.raw
      .prepare(`SELECT actor_email, action FROM moderation_log ORDER BY id`)
      .all() as { actor_email: string; action: string }[];
    expect(log).toEqual([
      { actor_email: "bulk:hide-brands", action: "brand.hide" },
      { actor_email: "bulk:hide-brands", action: "brand.merge" },
    ]);
    t.raw.exec(
      plan([{ slug: "alain-dominique-perrin", action: "restore" }]).sql,
    );
    expect(row("alain-dominique-perrin").hidden_reason).toBeNull();
  });

  it("does nothing when the merge target is missing or hidden", () => {
    t.raw.exec(
      plan([
        {
          slug: "alpina-x-watch-angels",
          action: "merge",
          value: "no-such-brand",
        },
      ]).sql,
    );
    expect(row("alpina-x-watch-angels").hidden_reason).toBeNull();
    expect(
      t.raw.prepare(`SELECT COUNT(*) AS n FROM moderation_log`).get(),
    ).toEqual({ n: 0 });
  });

  it("rejects malformed rows", () => {
    expect(() =>
      plan([{ slug: "Bad Slug", action: "hide", value: "x" }]),
    ).toThrow(/invalid slug/);
    expect(() => plan([{ slug: "a", action: "hide" }])).toThrow(
      /needs a value/,
    );
    expect(() => plan([{ slug: "a", action: "delete", value: "x" }])).toThrow(
      /unknown action/,
    );
    expect(() => plan([{ slug: "a", action: "merge", value: "a" }])).toThrow(
      /itself/,
    );
    expect(() =>
      plan([
        { slug: "a", action: "merge", value: "b" },
        { slug: "b", action: "hide", value: "x" },
      ]),
    ).toThrow(/itself hidden/);
    expect(() =>
      plan([
        { slug: "a", action: "hide", value: "x" },
        { slug: "a", action: "restore" },
      ]),
    ).toThrow(/twice/);
  });
});
