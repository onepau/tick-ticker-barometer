import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import { resetAccessCache } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { exportAccount, deleteAccount } from "../src/auth/account.ts";
import { hmacHex, sha256Hex } from "../src/auth/crypto.ts";
import { createSession } from "../src/auth/session.ts";
import { makeToken } from "../src/contact.ts";
import { BODY_MAX, cleanBody, commentHtml, countUrls } from "../src/comments/text.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { seedPrices } from "./price-seed.ts";

const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "test-secret";
const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-tag-123";
const ADMIN_SECRET = "admin-secret-for-tests";
const REF = "omega/310-30-42-50-01-001";
const PAGE = `/prices/${REF}`;
const DISCUSS = `/discuss/${REF}`;
const app = createRegistryApp();
const ctx = () => ({ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;

const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
let pair: CryptoKeyPair;
let jwks: { keys: unknown[] };
beforeAll(async () => {
  pair = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  jwks = { keys: [{ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] };
});
async function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64u(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }));
  const payload = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: now + 300, iat: now, email: "paul@example.com" }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${header}.${payload}`));
  return `${header}.${payload}.${b64u(sig)}`;
}

let t: TestD1;
beforeEach(() => {
  resetAccessCache();
  t = createTestD1();
  seedPrices(t);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(jwks), { status: 200 })));
});

const env = (extra: Record<string, unknown> = {}) => ({
  DB: t.db, PUBLIC_ORIGIN: ORIGIN, UGC_ENABLED: "1", PRICES_PUBLIC: "1", AUTH_SECRET: SECRET,
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_SECRET, ...extra,
});
const get = (path: string, cookie?: string, e: Record<string, unknown> = {}) =>
  app.request(path, { headers: cookie ? { cookie } : {} }, env(e), ctx());

interface Reader { id: number; cookie: string; csrf: string }
let nextIp = 0;
async function reader(name: string, status = "active"): Promise<Reader> {
  const id = Number(t.raw.prepare(`INSERT INTO users (email, display_name, status) VALUES (?, ?, ?)`).run(`${name.toLowerCase().replace(/\W/g, "")}@example.com`, name, status).lastInsertRowid);
  const { cookie } = await createSession(t.db, id, Math.floor(Date.now() / 1000));
  const pairStr = cookie.split(";")[0]!;
  const value = pairStr.split("=")[1]!;
  return { id, cookie: pairStr, csrf: await hmacHex(SECRET, `csrf:${await sha256Hex(value)}`) };
}
const post = (path: string, r: Reader | null, fields: Record<string, string>, o: { origin?: string | null; e?: Record<string, unknown> } = {}) => {
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded", "cf-connecting-ip": `198.51.100.${++nextIp % 200}` };
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (r) headers.cookie = r.cookie;
  return app.request(path, { method: "POST", headers, body: new URLSearchParams(fields) }, env(o.e), ctx());
};
const goodToken = () => makeToken(`${SECRET}:comment`, Date.now() - 30_000);
async function send(r: Reader, body: string, extra: Record<string, string> = {}) {
  return post(DISCUSS, r, { body, csrf: r.csrf, website: "", t: await goodToken(), ...extra });
}
const rows = () => t.raw.prepare(`SELECT * FROM comments ORDER BY id`).all() as Record<string, any>[];
const addComment = (userId: number | null, body: string, status = "approved", ref = 1) =>
  Number(t.raw.prepare(`INSERT INTO comments (user_id, reference_id, body, status) VALUES (?, ?, ?, ?)`).run(userId, ref, body, status).lastInsertRowid);

async function adminPost(path: string, fields: Record<string, string> = {}) {
  const headers = { "content-type": "application/x-www-form-urlencoded", "Cf-Access-Jwt-Assertion": await jwt(), Origin: ORIGIN };
  const csrf = await csrfToken(ADMIN_SECRET, "paul@example.com");
  return app.request(path, { method: "POST", headers, body: new URLSearchParams({ csrf, ...fields }) }, env(), ctx());
}
async function adminGet(path: string) {
  return app.request(path, { headers: { "Cf-Access-Jwt-Assertion": await jwt() } }, env(), ctx());
}
const logRows = () => t.raw.prepare(`SELECT * FROM moderation_log ORDER BY id`).all() as Record<string, any>[];

describe("comment text rules", () => {
  it("enforces 2 to 2,000 characters", () => {
    expect(cleanBody("a").ok).toBe(false);
    expect(cleanBody("  a  ").ok).toBe(false);
    expect(cleanBody("ok").ok).toBe(true);
    expect(cleanBody("x".repeat(BODY_MAX)).ok).toBe(true);
    expect(cleanBody("x".repeat(BODY_MAX + 1)).ok).toBe(false);
    expect(cleanBody("😀".repeat(BODY_MAX)).ok).toBe(true); // characters, not UTF-16 units
    expect(cleanBody(undefined).ok).toBe(false);
  });
  it("allows one URL and rejects two", () => {
    expect(cleanBody("See https://example.org/a for details").ok).toBe(true);
    expect(cleanBody("See https://example.org/a and https://example.org/b").ok).toBe(false);
    expect(cleanBody("see example.com and other-site.net").ok).toBe(false);
    expect(cleanBody("visit www.a.com or www.b.com").ok).toBe(false);
    expect(countUrls("Omega 3861 movement, ref. 310.30.42.50.01.001, e.g. nice")).toBe(0);
  });
  it("drops control and bidi characters", () => {
    const r = cleanBody("he\u0000llo‮ wor​ld");
    expect(r.ok && r.body).toBe("hello world");
  });
  it("escapes everything and links at most one URL with nofollow ugc noopener", () => {
    const h = commentHtml(`<script>alert(1)</script> "x" https://example.org/a?b=1&c=2.`);
    expect(h).not.toContain("<script>");
    expect(h).toContain("&lt;script&gt;");
    expect(h).toContain('rel="nofollow ugc noopener"');
    expect(h).toContain('href="https://example.org/a?b=1&amp;c=2"');
    expect((h.match(/<a /g) ?? []).length).toBe(1);
    expect(commentHtml('javascript:alert(1) "><img src=x onerror=alert(1)>')).not.toContain("<img");
  });
});

describe("master switch and flags", () => {
  it("answers 404 on every /discuss route unless UGC_ENABLED is 1", async () => {
    const r = await reader("Alice");
    for (const e of [{ UGC_ENABLED: "0" }, { UGC_ENABLED: undefined }]) {
      for (const p of [DISCUSS, `${DISCUSS}/edit/1`, `${DISCUSS}/report/1`]) expect((await get(p, r.cookie, e)).status, p).toBe(404);
      for (const p of [DISCUSS, `${DISCUSS}/edit/1`, `${DISCUSS}/delete/1`, `${DISCUSS}/report/1`])
        expect((await post(p, r, { csrf: r.csrf, body: "hello there" }, { e })).status, p).toBe(404);
    }
    expect(rows()).toHaveLength(0);
  });
  it("answers 404 while prices are not public, or for a reference that is not public", async () => {
    const r = await reader("Alice");
    expect((await get(DISCUSS, r.cookie, { PRICES_PUBLIC: "0" })).status).toBe(404);
    expect((await get("/discuss/tissot/t137-407", r.cookie)).status).toBe(404); // brand not public
    expect((await get("/discuss/omega/no-prices", r.cookie)).status).toBe(404); // no price yet
    expect((await get("/discuss/omega/nope", r.cookie)).status).toBe(404);
  });
  it("leaves the reference page without a comments section when comments are off", async () => {
    addComment(null, "A visible comment");
    for (const e of [{ UGC_ENABLED: "0" }, { UGC_ENABLED: undefined }]) {
      const html = await (await get(PAGE, undefined, e)).text();
      expect(html).not.toContain('id="comments"');
      expect(html).not.toContain("A visible comment");
      expect(html).not.toContain("/discuss/");
    }
  });
  it("shows no comments while the migration is missing", async () => {
    t.raw.exec("DROP TABLE comment_reports; DROP TABLE comments;");
    const res = await get(PAGE);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Add a comment");
  });
});

describe("posting", () => {
  it("requires a signed-in reader", async () => {
    const anon = await get(DISCUSS);
    expect(anon.status).toBe(303);
    expect(anon.headers.get("location")).toBe("/auth/login");
    const res = await post(DISCUSS, null, { body: "hello there", website: "", t: await goodToken() });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/login");
    expect(rows()).toHaveLength(0);
  });
  it("rejects a wrong Origin and a wrong or missing CSRF token", async () => {
    const r = await reader("Alice");
    expect((await send({ ...r, csrf: "0".repeat(64) }, "hello there")).status).toBe(403);
    expect((await send({ ...r, csrf: "" }, "hello there")).status).toBe(403);
    expect((await post(DISCUSS, r, { body: "hello there", csrf: r.csrf, website: "", t: await goodToken() }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(DISCUSS, r, { body: "hello there", csrf: r.csrf, website: "", t: await goodToken() }, { origin: null })).status).toBe(403);
    // another reader's token does not work either
    const other = await reader("Bob");
    expect((await send({ ...r, csrf: other.csrf }, "hello there")).status).toBe(403);
    expect(rows()).toHaveLength(0);
  });
  it("stores a valid comment as pending, with a PRG redirect and a hashed IP", async () => {
    const r = await reader("Alice");
    const res = await send(r, "Lovely watch.\n\nWorn it for a year.");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe(`${DISCUSS}?done=sent`);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const [c] = rows();
    expect(c).toMatchObject({ user_id: r.id, reference_id: 1, status: "pending", body: "Lovely watch.\n\nWorn it for a year." });
    expect(c!.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(c!.ip_hash).not.toContain("198.51");
  });
  it("shows validation errors and keeps the draft", async () => {
    const r = await reader("Alice");
    for (const [body, msg] of [["a", "at least"], ["x".repeat(2001), "under"], ["https://a.example/1 https://b.example/2", "at most one link"]] as const) {
      const res = await send(r, body);
      expect(res.status).toBe(400);
      expect(await res.text()).toContain(msg);
    }
    expect(rows()).toHaveLength(0);
  });
  it("drops honeypot posts silently and refuses missing, fast or forged timing tokens", async () => {
    const r = await reader("Alice");
    const hp = await send(r, "hello there", { website: "http://spam.example" });
    expect(hp.status).toBe(303);
    expect(rows()).toHaveLength(0);
    expect((await send(r, "hello there", { t: await makeToken(`${SECRET}:comment`, Date.now()) })).status).toBe(400); // too fast
    expect((await send(r, "hello there", { t: "" })).status).toBe(400);
    expect((await send(r, "hello there", { t: await makeToken("other-salt", Date.now() - 30_000) })).status).toBe(400);
    expect((await send(r, "hello there", { t: await makeToken(`${SECRET}:comment`, Date.now() - 48 * 3_600_000) })).status).toBe(400); // expired
    expect(rows()).toHaveLength(0);
  });
  it("refuses an oversized body with 413", async () => {
    const r = await reader("Alice");
    const res = await post(DISCUSS, r, { body: "x".repeat(40_000), csrf: r.csrf, website: "", t: await goodToken() });
    expect(res.status).toBe(413);
  });
  it("caps pending and daily comments per reader", async () => {
    const r = await reader("Alice");
    for (let i = 0; i < 20; i++) addComment(r.id, `pending number ${i}`, "pending");
    expect((await send(r, "one more please")).status).toBe(429);
    const b = await reader("Bob");
    for (let i = 0; i < 10; i++) addComment(b.id, `approved number ${i}`, "approved");
    expect((await send(b, "one more please")).status).toBe(429);
  });
  it("does not let a suspended reader post", async () => {
    const r = await reader("Sus", "suspended");
    expect((await send(r, "hello there")).status).toBe(403);
    expect((await get(DISCUSS, r.cookie)).status).toBe(200);
    expect(rows()).toHaveLength(0);
  });
});

describe("what the reference page renders", () => {
  it("never renders pending, rejected or deleted comments", async () => {
    const a = await reader("Alice");
    addComment(a.id, "PENDING-TEXT", "pending");
    addComment(a.id, "REJECTED-TEXT", "rejected");
    addComment(a.id, "", "deleted");
    const html = await (await get(PAGE)).text();
    expect(html).toContain('id="comments"');
    expect(html).not.toContain("PENDING-TEXT");
    expect(html).not.toContain("REJECTED-TEXT");
    expect(html).toContain("No comments yet.");
    expect(html).toContain(`href="/discuss/${REF}"`);
  });
  it("renders approved comments oldest first with a Report link and the escaped display name", async () => {
    const a = await reader("<b>Al</b> & co");
    const b = await reader("Bob");
    const one = addComment(a.id, "First <script>alert(1)</script>");
    const two = addComment(b.id, "Second one\n\nwith a gap");
    const html = await (await get(PAGE)).text();
    expect(html.indexOf("First")).toBeLessThan(html.indexOf("Second one"));
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)");
    expect(html).toContain("&lt;b&gt;Al&lt;/b&gt; &amp; co");
    expect(html).toContain(`href="/discuss/${REF}/report/${one}"`);
    expect(html).toContain(`href="/discuss/${REF}/report/${two}"`);
    expect(html).not.toContain("@example.com");
  });
  it("shows deleted-reader wording when the author is gone", async () => {
    const a = await reader("Alice");
    addComment(a.id, "From a reader");
    t.raw.prepare(`UPDATE users SET status = 'deleted', display_name = 'Deleted reader', email = NULL WHERE id = ?`).run(a.id);
    expect(await (await get(PAGE)).text()).toContain("Deleted reader");
    addComment(null, "Orphan");
    expect(await (await get(PAGE)).text()).toContain("Orphan");
  });
  it("is byte-identical with and without a session cookie, and across readers", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    addComment(a.id, "Public comment");
    addComment(a.id, "Mine, pending", "pending");
    const anon = await (await get(PAGE)).text();
    expect(await (await get(PAGE, a.cookie)).text()).toBe(anon);
    expect(await (await get(PAGE, b.cookie)).text()).toBe(anon);
    expect(await (await get(PAGE, "__Host-tt_sid=garbage")).text()).toBe(anon);
    const res = await get(PAGE, a.cookie);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
  });
  it("pages 50 at a time, oldest first within a page, with an Older link", async () => {
    for (let i = 1; i <= 120; i++) addComment(null, `Comment number ${String(i).padStart(3, "0")}`);
    const p1 = await (await get(PAGE)).text();
    expect(p1).toContain("Comment number 120");
    expect(p1).toContain("Comment number 071");
    expect(p1).not.toContain("Comment number 070");
    expect(p1.indexOf("number 071")).toBeLessThan(p1.indexOf("number 120"));
    expect(p1).toContain(`?cpage=2#comments`);
    expect(p1).not.toContain("Newer comments");
    expect(p1).not.toContain('content="noindex');
    const p2 = await (await get(`${PAGE}?cpage=2`)).text();
    expect(p2).toContain("Comment number 070");
    expect(p2).toContain("Comment number 021");
    expect(p2).not.toContain("Comment number 071");
    expect(p2).toContain("Newer comments");
    expect(p2).toContain('content="noindex');
    expect(p2).toContain(`<link rel="canonical" href="${ORIGIN}${PAGE}">`);
    const p3 = await (await get(`${PAGE}?cpage=3`)).text();
    expect(p3).toContain("Comment number 001");
    expect(p3).not.toContain("Older comments");
    expect(await (await get(`${PAGE}?cpage=9`)).text()).toContain("No comments on this page.");
    // junk values fall back to page 1
    expect(await (await get(`${PAGE}?cpage=abc`)).text()).toBe(p1);
  });
  it("keeps comments out of JSON-LD, the sitemap, llms.txt and the registry feeds", async () => {
    addComment(null, "UNIQUE-COMMENT-MARKER https://example.org/x");
    const html = await (await get(PAGE)).text();
    const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("");
    expect(ld).not.toContain("UNIQUE-COMMENT-MARKER");
    expect(ld).not.toContain("comment");
    for (const p of ["/sitemap.xml", "/llms.txt", "/api/registry/v1/references.json", "/api/registry/v1/brands.json"]) {
      const text = await (await get(p)).text();
      expect(text, p).not.toContain("UNIQUE-COMMENT-MARKER");
      expect(text, p).not.toContain("/discuss");
    }
    expect(await (await get("/robots.txt")).text()).toContain("Disallow: /discuss/");
  });
});

describe("the reader's own page", () => {
  it("shows the reader's own pending comment only to them, with the form", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    addComment(a.id, "MINE-PENDING", "pending");
    const mine = await get(DISCUSS, a.cookie);
    expect(mine.headers.get("cache-control")).toBe("no-store");
    expect(mine.headers.get("x-robots-tag")).toBe("noindex");
    const html = await mine.text();
    expect(html).toContain("MINE-PENDING");
    expect(html).toContain("Waiting for review");
    expect(html).toContain('name="website"');
    expect(html).toContain('name="t"');
    expect(await (await get(DISCUSS, b.cookie)).text()).not.toContain("MINE-PENDING");
  });
  it("shows a rejection reason to the author", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Hmm", "rejected");
    t.raw.prepare(`UPDATE comments SET reject_reason = 'Off topic' WHERE id = ?`).run(id);
    expect(await (await get(DISCUSS, a.cookie)).text()).toContain("Not published: Off topic");
  });
});

describe("edit and delete", () => {
  it("returns an edited approved comment to pending and takes it off the page", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Original text");
    expect(await (await get(PAGE)).text()).toContain("Original text");
    expect((await get(`${DISCUSS}/edit/${id}`, a.cookie)).status).toBe(200);
    const res = await post(`${DISCUSS}/edit/${id}`, a, { body: "Changed text", csrf: a.csrf });
    expect(res.status).toBe(303);
    expect(rows()[0]).toMatchObject({ status: "pending", body: "Changed text" });
    expect(rows()[0]!.edited_at).toBeTruthy();
    const html = await (await get(PAGE)).text();
    expect(html).not.toContain("Changed text");
    expect(html).not.toContain("Original text");
  });
  it("validates edits and refuses other people's comments, a bad CSRF and a wrong Origin", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    const id = addComment(a.id, "Alice wrote this");
    expect((await post(`${DISCUSS}/edit/${id}`, a, { body: "x", csrf: a.csrf })).status).toBe(400);
    expect((await post(`${DISCUSS}/edit/${id}`, b, { body: "Bob was here", csrf: b.csrf })).status).toBe(404);
    expect((await get(`${DISCUSS}/edit/${id}`, b.cookie)).status).toBe(404);
    expect((await post(`${DISCUSS}/edit/${id}`, a, { body: "Edited fine", csrf: "bad" })).status).toBe(403);
    expect((await post(`${DISCUSS}/edit/${id}`, a, { body: "Edited fine", csrf: a.csrf }, { origin: "https://evil.example" })).status).toBe(403);
    expect(rows()[0]).toMatchObject({ status: "approved", body: "Alice wrote this" });
  });
  it("lets a rejected comment be edited and re-sent", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Rude", "rejected");
    await post(`${DISCUSS}/edit/${id}`, a, { body: "Polite now", csrf: a.csrf });
    expect(rows()[0]).toMatchObject({ status: "pending", body: "Polite now", reject_reason: null });
  });
  it("deletes own comment: status deleted, body wiped, gone from the page", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    const id = addComment(a.id, "Remove me");
    expect((await post(`${DISCUSS}/delete/${id}`, b, { csrf: b.csrf })).status).toBe(404);
    expect(rows()[0]!.status).toBe("approved");
    expect((await post(`${DISCUSS}/delete/${id}`, a, { csrf: a.csrf })).status).toBe(303);
    expect(rows()[0]).toMatchObject({ status: "deleted", body: "" });
    expect(await (await get(PAGE)).text()).not.toContain("Remove me");
    expect((await post(`${DISCUSS}/delete/${id}`, a, { csrf: a.csrf })).status).toBe(404);
  });
});

describe("reports", () => {
  it("needs a signed-in reader and CSRF", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Reportable");
    const b = await reader("Bob");
    expect((await get(`${DISCUSS}/report/${id}`)).status).toBe(303);
    const form = await get(`${DISCUSS}/report/${id}`, b.cookie);
    expect(form.status).toBe(200);
    expect(await form.text()).toContain("Reportable");
    expect((await post(`${DISCUSS}/report/${id}`, null, { csrf: "x" })).status).toBe(303);
    expect((await post(`${DISCUSS}/report/${id}`, b, { csrf: "bad" })).status).toBe(403);
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM comment_reports`).get()).toMatchObject({ n: 0 });
  });
  it("counts one report per reader and refuses reporting your own comment", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    const id = addComment(a.id, "Reportable");
    const first = await post(`${DISCUSS}/report/${id}`, b, { csrf: b.csrf, reason: "spam" });
    expect(first.headers.get("location")).toBe(`${DISCUSS}?done=reported`);
    const again = await post(`${DISCUSS}/report/${id}`, b, { csrf: b.csrf });
    expect(again.headers.get("location")).toBe(`${DISCUSS}?done=duplicate`);
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM comment_reports`).get()).toMatchObject({ n: 1 });
    expect((await post(`${DISCUSS}/report/${id}`, a, { csrf: a.csrf })).status).toBe(400);
    expect(rows()[0]!.status).toBe("approved");
  });
  it("hides a comment back to pending at the third distinct report", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Contested remark");
    for (const name of ["R1", "R2"]) {
      const r = await reader(name);
      await post(`${DISCUSS}/report/${id}`, r, { csrf: r.csrf });
      expect(rows()[0]!.status).toBe("approved");
    }
    const r1 = await reader("R1b");
    await post(`${DISCUSS}/report/${id}`, r1, { csrf: r1.csrf });
    expect(rows()[0]!.status).toBe("pending");
    expect(await (await get(PAGE)).text()).not.toContain("Contested remark");
    const queue = await (await adminGet("/admin/comments/reported")).text();
    expect(queue).toContain("Contested remark");
    expect(queue).toContain("3 open reports");
    // a hidden comment cannot be reported any more
    const r2 = await reader("R4");
    expect(((await post(`${DISCUSS}/report/${id}`, r2, { csrf: r2.csrf })).status)).toBe(404);
  });
  it("closes reports when the comment is edited, so old reports do not count twice", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Something");
    for (const n of ["R1", "R2"]) { const r = await reader(n); await post(`${DISCUSS}/report/${id}`, r, { csrf: r.csrf }); }
    await post(`${DISCUSS}/edit/${id}`, a, { body: "Something better", csrf: a.csrf });
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM comment_reports WHERE resolved_at IS NULL`).get()).toMatchObject({ n: 0 });
  });
});

describe("admin moderation", () => {
  it("is closed without an Access token and the queue renders escaped text", async () => {
    addComment(null, "<img src=x onerror=alert(1)> queued", "pending");
    const anon = await app.request("/admin/comments", {}, env(), ctx());
    expect(anon.status).toBe(403);
    const html = await (await adminGet("/admin/comments")).text();
    expect(html).toContain("&lt;img src=x");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("Approve");
  });
  it("approves, shows the comment, and logs it", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Waiting for Paul", "pending");
    expect(await (await get(PAGE)).text()).not.toContain("Waiting for Paul");
    const res = await adminPost(`/admin/comments/${id}/approve`);
    expect(res.status).toBe(303);
    expect(rows()[0]).toMatchObject({ status: "approved", moderated_by: "paul@example.com" });
    expect(await (await get(PAGE)).text()).toContain("Waiting for Paul");
    expect(logRows()).toMatchObject([{ actor_email: "paul@example.com", action: "comment.approve", target_type: "comment", target_id: String(id) }]);
    expect(JSON.stringify(logRows())).not.toContain("Waiting for Paul"); // no content in the log
    expect((await adminPost(`/admin/comments/${id}/approve`)).status).toBe(404); // already approved
    expect(logRows()).toHaveLength(1);
  });
  it("rejects with a mandatory reason that the author can read, and logs it", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Buy now", "pending");
    expect((await adminPost(`/admin/comments/${id}/reject`, { reason: "  " })).status).toBe(400);
    expect(rows()[0]!.status).toBe("pending");
    expect((await adminPost(`/admin/comments/${id}/reject`, { reason: "Advertising" })).status).toBe(303);
    expect(rows()[0]).toMatchObject({ status: "rejected", reject_reason: "Advertising" });
    expect(logRows()).toMatchObject([{ action: "comment.reject", reason: "Advertising" }]);
    expect(await (await get(PAGE)).text()).not.toContain("Buy now");
    expect(await (await get(DISCUSS, a.cookie)).text()).toContain("Advertising");
  });
  it("can reject a published comment, and dismiss reports without changing it", async () => {
    const a = await reader("Alice");
    const id = addComment(a.id, "Public one");
    expect((await adminPost(`/admin/comments/${id}/reject`, { reason: "On reflection, no" })).status).toBe(303);
    expect(await (await get(PAGE)).text()).not.toContain("Public one");
    const id2 = addComment(a.id, "Public two");
    const r = await reader("R1");
    await post(`${DISCUSS}/report/${id2}`, r, { csrf: r.csrf });
    expect((await adminPost(`/admin/comments/${id2}/dismiss`)).status).toBe(303);
    expect(rows()[1]!.status).toBe("approved");
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM comment_reports WHERE resolved_at IS NULL`).get()).toMatchObject({ n: 0 });
    expect(logRows().map((l) => l.action)).toEqual(["comment.reject", "comment.dismiss"]);
  });
  it("needs a CSRF token and an Origin on POST", async () => {
    const id = addComment(null, "Queued", "pending");
    const headers = { "content-type": "application/x-www-form-urlencoded", "Cf-Access-Jwt-Assertion": await jwt(), Origin: ORIGIN };
    expect((await app.request(`/admin/comments/${id}/approve`, { method: "POST", headers, body: new URLSearchParams({ csrf: "bad" }) }, env(), ctx())).status).toBe(403);
    expect(rows()[0]!.status).toBe("pending");
  });
  it("fills the dashboard slot with queue counts", async () => {
    addComment(null, "One", "pending");
    addComment(null, "Two", "pending");
    const html = await (await adminGet("/admin")).text();
    expect(html).toContain('href="/admin/comments"');
    expect(html).toMatch(/Comments \(pending\)<\/a><\/th><td>2</);
    expect(html).toContain("Comments (reported)");
  });
});

describe("export and account deletion", () => {
  it("exports the reader's comments and reports and deletes them with the account", async () => {
    const a = await reader("Alice");
    const b = await reader("Bob");
    const mine = addComment(a.id, "Alice pending", "pending");
    const gone = addComment(a.id, "", "deleted");
    const bobs = addComment(b.id, "Bob public");
    await post(`${DISCUSS}/report/${bobs}`, a, { csrf: a.csrf, reason: "meh" });
    const r2 = await reader("R2");
    await post(`${DISCUSS}/report/${mine}`, r2, { csrf: r2.csrf }); // not possible: still pending
    const user = { id: a.id, email: "alice@example.com", display_name: "Alice", status: "active", created_at: "", confirmed_at: null, last_login_at: null, terms_version: null };
    const out = (await exportAccount(t.db, user, new Date())) as Record<string, any>;
    expect(out.comments).toHaveLength(1);
    expect(out.comments[0]).toMatchObject({ body: "Alice pending", reference: REF, status: "pending" });
    expect(out.comment_reports).toMatchObject([{ comment_id: bobs, reason: "meh" }]);
    void gone;

    await deleteAccount(t.db, user, null);
    expect(rows().map((r) => r.user_id)).toEqual([b.id]);
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM comment_reports`).get()).toMatchObject({ n: 0 });
    expect(await (await get(PAGE)).text()).toContain("Bob public");
  });
  it("still works before migration 0015 is applied", async () => {
    t.raw.exec("DROP TABLE comment_reports; DROP TABLE comments;");
    const a = await reader("Alice");
    const user = { id: a.id, email: "a@example.com", display_name: "Alice", status: "active", created_at: "", confirmed_at: null, last_login_at: null, terms_version: null };
    expect(await exportAccount(t.db, user, new Date())).toBeTruthy();
    await expect(deleteAccount(t.db, user, null)).resolves.toBeUndefined();
  });
});
