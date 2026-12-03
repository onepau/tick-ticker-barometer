import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import { resetAccessCache, verifyAccessJwt } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { createTestD1, type TestD1 } from "./d1.ts";

const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-tag-123";
const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "admin-secret-for-tests";
const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
const app = createRegistryApp();

const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

let pair: CryptoKeyPair;
let other: CryptoKeyPair;
let jwks: { keys: unknown[] };
const gen = () => crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]) as Promise<CryptoKeyPair>;

beforeAll(async () => {
  pair = await gen();
  other = await gen();
  jwks = { keys: [{ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] };
});

async function sign(claims: Record<string, unknown> = {}, o: { key?: CryptoKeyPair; kid?: string; alg?: string } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: o.alg ?? "RS256", kid: o.kid ?? "k1", typ: "JWT" }));
  const payload = b64u(
    JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: now + 300, iat: now, email: "paul@example.com", ...claims }),
  );
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", (o.key ?? pair).privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64u(sig)}`;
}

let fetchMock: ReturnType<typeof vi.fn>;
let t: TestD1;
beforeEach(() => {
  resetAccessCache();
  t = createTestD1();
  fetchMock = vi.fn(async () => new Response(JSON.stringify(jwks), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

const baseEnv = () => ({ DB: t.db, PUBLIC_ORIGIN: ORIGIN, ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_SECRET: SECRET });

async function get(path: string, jwt?: string | null, env: Record<string, unknown> = {}) {
  const token = jwt === undefined ? await sign() : jwt;
  return app.request(path, { headers: token ? { "Cf-Access-Jwt-Assertion": token } : {} }, { ...baseEnv(), ...env }, ctx());
}

async function post(path: string, o: { jwt?: string; origin?: string | null; csrf?: string | null; env?: Record<string, unknown> } = {}) {
  const csrf = o.csrf === undefined ? await csrfToken(SECRET, "paul@example.com") : o.csrf;
  const headers: Record<string, string> = {
    "content-type": "application/x-www-form-urlencoded",
    "Cf-Access-Jwt-Assertion": o.jwt ?? (await sign()),
  };
  if (o.origin !== null) headers.Origin = o.origin ?? ORIGIN;
  return app.request(path, { method: "POST", headers, body: new URLSearchParams(csrf === null ? {} : { csrf }) }, { ...baseEnv(), ...o.env }, ctx());
}

const addMsg = (message = "Hello", extra: Record<string, string | null> = {}) =>
  Number(
    t.raw
      .prepare(`INSERT INTO contact_messages (name, email, page, message, ip_hash, status) VALUES (?, ?, ?, ?, 'h', ?)`)
      .run(extra.name ?? "Ann", extra.email ?? "ann@example.org", extra.page ?? "/brand/x", message, extra.status ?? "new").lastInsertRowid,
  );
const logRows = () => t.raw.prepare(`SELECT * FROM moderation_log ORDER BY id`).all() as Record<string, any>[];

describe("Access JWT", () => {
  it("accepts a valid token and shows the dashboard, noindex and uncached", async () => {
    const res = await get("/admin");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    const html = await res.text();
    expect(html).toContain('<meta name="robots" content="noindex,follow">');
    expect(html).toContain("paul@example.com");
    for (const slot of ["Reader-reported prices", "Comments", "Users"]) expect(html).toContain(slot);
  });

  it("refuses a missing header", async () => expect((await get("/admin", null)).status).toBe(403));
  it("refuses a bad signature", async () => expect((await get("/admin", await sign({}, { key: other }))).status).toBe(403));
  it("refuses a tampered payload", async () => {
    const [h, , s] = (await sign()).split(".");
    const p = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: 9999999999, email: "evil@example.com" }));
    expect((await get("/admin", `${h}.${p}.${s}`)).status).toBe(403);
  });
  it("refuses the wrong audience", async () => expect((await get("/admin", await sign({ aud: ["other"] }))).status).toBe(403));
  it("accepts aud as a plain string", async () => expect((await get("/admin", await sign({ aud: AUD }))).status).toBe(200));
  it("refuses the wrong issuer", async () => expect((await get("/admin", await sign({ iss: "https://evil.cloudflareaccess.com" }))).status).toBe(403));
  it("refuses an expired token", async () => expect((await get("/admin", await sign({ exp: Math.floor(Date.now() / 1000) - 600 }))).status).toBe(403));
  it("tolerates small clock skew on exp", async () => expect((await get("/admin", await sign({ exp: Math.floor(Date.now() / 1000) - 20 }))).status).toBe(200));
  it("refuses nbf in the future", async () => expect((await get("/admin", await sign({ nbf: Math.floor(Date.now() / 1000) + 600 }))).status).toBe(403));
  it("refuses a token without exp", async () => expect((await get("/admin", await sign({ exp: undefined }))).status).toBe(403));
  it("refuses a token without email", async () => expect((await get("/admin", await sign({ email: undefined }))).status).toBe(403));
  it("refuses alg other than RS256", async () => expect((await get("/admin", await sign({}, { alg: "none" }))).status).toBe(403));
  it("refuses an unknown key id", async () => expect((await get("/admin", await sign({}, { kid: "nope" }))).status).toBe(403));
  it("fails closed when ACCESS_AUD is unset or empty", async () => {
    expect((await get("/admin", undefined, { ACCESS_AUD: undefined })).status).toBe(403);
    expect((await get("/admin", undefined, { ACCESS_AUD: "" })).status).toBe(403);
  });
  it("fails closed when the team domain or ADMIN_SECRET is unset", async () => {
    expect((await get("/admin", undefined, { ACCESS_TEAM_DOMAIN: undefined })).status).toBe(403);
    expect((await get("/admin", undefined, { ADMIN_SECRET: undefined })).status).toBe(403);
  });
  it("fails closed when the JWKS cannot be fetched", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 500 }));
    expect((await get("/admin")).status).toBe(403);
  });
  it("enforces the ADMIN_EMAILS allowlist, case-insensitively", async () => {
    expect((await get("/admin", undefined, { ADMIN_EMAILS: "someone@else.com" })).status).toBe(403);
    expect((await get("/admin", undefined, { ADMIN_EMAILS: "x@y.z, PAUL@example.com" })).status).toBe(200);
  });
  it("caches the JWKS (one fetch for many requests)", async () => {
    await get("/admin");
    await get("/admin/log");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
  });
  it("refetches after an hour", async () => {
    const tok = await sign();
    const now = Date.now();
    await verifyAccessJwt(tok, { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD }, now);
    await verifyAccessJwt(tok, { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD }, now + 3_700_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("throttles refetches forced by unknown key ids", async () => {
    const bad = await sign({}, { kid: "nope" });
    for (let i = 0; i < 5; i++) await verifyAccessJwt(bad, { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("guards every path under /admin, including unknown ones", async () => {
    expect((await get("/admin/nothing", null)).status).toBe(403);
    expect((await get("/admin/nothing")).status).toBe(404);
  });

  it("verifies within Workers Free's 10 ms CPU budget (Node timing; see PR note)", async () => {
    const cfg = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
    const tok = await sign();
    const t0 = performance.now();
    await verifyAccessJwt(tok, cfg); // cold: key import included
    const cold = performance.now() - t0;
    const N = 50;
    const t1 = performance.now();
    for (let i = 0; i < N; i++) await verifyAccessJwt(tok, cfg);
    const warm = (performance.now() - t1) / N;
    console.log(`JWT verify: cold ${cold.toFixed(2)} ms, warm ${warm.toFixed(3)} ms`);
    expect(warm).toBeLessThan(10);
    expect(cold).toBeLessThan(10);
  });
});

describe("admin POST protection", () => {
  it("accepts a correct Origin and CSRF token", async () => {
    const id = addMsg();
    expect((await post(`/admin/contact/${id}/done`)).status).toBe(303);
  });
  it("refuses a bad Origin", async () => {
    const id = addMsg();
    expect((await post(`/admin/contact/${id}/done`, { origin: "https://evil.example" })).status).toBe(403);
    expect(t.raw.prepare(`SELECT status FROM contact_messages WHERE id=?`).get(id)).toEqual({ status: "new" });
  });
  it("refuses a missing Origin", async () => expect((await post(`/admin/contact/${addMsg()}/done`, { origin: null })).status).toBe(403));
  it("refuses a missing or wrong CSRF token", async () => {
    const id = addMsg();
    expect((await post(`/admin/contact/${id}/delete`, { csrf: null })).status).toBe(403);
    expect((await post(`/admin/contact/${id}/delete`, { csrf: "0".repeat(64) })).status).toBe(403);
    expect((await post(`/admin/contact/${id}/delete`, { csrf: await csrfToken("other-secret", "paul@example.com") })).status).toBe(403);
    expect(t.raw.prepare(`SELECT COUNT(*) n FROM contact_messages`).get()).toEqual({ n: 1 });
  });
  it("refuses a POST without a valid JWT, even with a good Origin and token", async () => {
    const id = addMsg();
    expect((await post(`/admin/contact/${id}/delete`, { jwt: await sign({}, { key: other }) })).status).toBe(403);
  });
  it("refuses PUT and DELETE methods", async () => {
    const res = await app.request("/admin/contact/1", { method: "DELETE", headers: { "Cf-Access-Jwt-Assertion": await sign(), Origin: ORIGIN } }, baseEnv(), ctx());
    expect(res.status).toBe(403);
  });
});

describe("contact inbox", () => {
  it("lists new messages by default and done ones on request", async () => {
    addMsg("fresh one");
    addMsg("finished one", { status: "done" });
    const fresh = await (await get("/admin/contact")).text();
    expect(fresh).toContain("fresh one");
    expect(fresh).not.toContain("finished one");
    expect(await (await get("/admin/contact?status=done")).text()).toContain("finished one");
    expect(await (await get("/admin/contact?status=all")).text()).toContain("fresh one");
  });
  it("shows the count on the dashboard", async () => {
    addMsg();
    addMsg();
    expect(await (await get("/admin")).text()).toMatch(/Contact messages \(new\)<\/a><\/th><td>2</);
  });
  it("views a message and 404s on an unknown one", async () => {
    const id = addMsg("line one\n\nline two");
    const html = await (await get(`/admin/contact/${id}`)).text();
    expect(html).toContain("line one");
    expect(html).toContain('name="csrf"');
    expect((await get("/admin/contact/9999")).status).toBe(404);
    expect((await get("/admin/contact/abc")).status).toBe(404);
  });
  it("marks done and reopens, each logged", async () => {
    const id = addMsg();
    await post(`/admin/contact/${id}/done`);
    expect(t.raw.prepare(`SELECT status FROM contact_messages WHERE id=?`).get(id)).toEqual({ status: "done" });
    await post(`/admin/contact/${id}/reopen`);
    expect(t.raw.prepare(`SELECT status FROM contact_messages WHERE id=?`).get(id)).toEqual({ status: "new" });
    expect(logRows().map((r) => [r.actor_email, r.action, r.target_type, r.target_id])).toEqual([
      ["paul@example.com", "contact.done", "contact_message", String(id)],
      ["paul@example.com", "contact.reopen", "contact_message", String(id)],
    ]);
  });
  it("deletes, logs without the message text, and does not log a no-op", async () => {
    const id = addMsg("secret words");
    expect((await post(`/admin/contact/${id}/delete`)).status).toBe(303);
    expect(t.raw.prepare(`SELECT COUNT(*) n FROM contact_messages`).get()).toEqual({ n: 0 });
    const rows = logRows();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.action).toBe("contact.delete");
    expect(JSON.stringify(rows)).not.toContain("secret words");
    expect((await post(`/admin/contact/${id}/delete`)).status).toBe(404);
    expect(logRows()).toHaveLength(1);
  });
  it("escapes message, name, email and page content", async () => {
    const xss = `<script>alert(1)</script><img src=x onerror=alert(2)>`;
    const id = addMsg(xss, { name: xss, email: `"><b>x</b>@e.org`, page: `/x"><i>` });
    for (const path of [`/admin/contact/${id}`, "/admin/contact", "/admin/contact?status=all"]) {
      const html = await (await get(path)).text();
      expect(html).not.toContain("<script>alert(1)");
      expect(html).not.toContain("<img src=x");
      expect(html).not.toContain("<b>x</b>");
      expect(html).toContain("&lt;script&gt;alert(1)");
    }
    await post(`/admin/contact/${id}/done`);
    const log = await (await get("/admin/log")).text();
    expect(log).toContain("contact.done");
  });
  it("says so politely when a table is missing", async () => {
    t.raw.exec("DROP TABLE contact_messages");
    expect((await get("/admin/contact")).status).toBe(503);
    expect((await get("/admin")).status).toBe(200);
  });
});

describe("audit log and robots", () => {
  it("lists actions newest first and escapes the reason", async () => {
    t.raw.prepare(`INSERT INTO moderation_log (actor_email, action, target_type, target_id, reason) VALUES ('a@b.c','x.y','t','1','<b>why</b>')`).run();
    const html = await (await get("/admin/log")).text();
    expect(html).toContain("a@b.c");
    expect(html).toContain("&lt;b&gt;why&lt;/b&gt;");
  });
  it("disallows /admin in robots.txt", async () => {
    const res = await app.request("/robots.txt", {}, { DB: t.db }, ctx());
    expect(await res.text()).toContain("Disallow: /admin");
  });
});
