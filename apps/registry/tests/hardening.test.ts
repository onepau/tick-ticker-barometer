import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import worker from "../src/index.ts";
import { resetAccessCache } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { hmacHex, sha256Hex } from "../src/auth/crypto.ts";
import { createSession, loadSession } from "../src/auth/session.ts";
import { setUserStatus } from "../src/auth/status.ts";
import { makeToken } from "../src/contact.ts";
import { FakeMailer } from "../src/mail/index.ts";
import { DAILY_NEURON_CAP, estimateNeurons, parseVerdict, scoreItem } from "../src/ugc/ai.ts";
import { runCleanup } from "../src/ugc/cleanup.ts";
import { DEFAULT_CONFIG, flagCountSql, parseConfig, parseFlags, spamFlags, type SpamInput } from "../src/ugc/spam.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { seedPrices } from "./price-seed.ts";
import { FakeR2 } from "./r2.ts";

const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "test-secret";
const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-tag-123";
const ADMIN_SECRET = "admin-secret-for-tests";
const REF = "omega/310-30-42-50-01-001";
const DISCUSS = `/discuss/${REF}`;
const app = createRegistryApp();

// ── Pure heuristics ─────────────────────────────────────────────────────────

const OLD = 10 * 86_400_000;
const flags = (text: string, over: Partial<SpamInput> = {}, cfg = DEFAULT_CONFIG) => spamFlags({ text, accountAgeMs: OLD, duplicate: false, ...over }, cfg);

describe("spam heuristics", () => {
  it("flags nothing in an ordinary comment", () => {
    expect(flags("Bought mine at the boutique in Geneva last week, the bracelet was included.")).toEqual([]);
    expect(flags("OMEGA 310.30.42.50.01.001")).toEqual([]); // short, not enough letters to count as shouting
  });
  it("counts links, with or without a scheme, and the price's source link", () => {
    expect(flags("see https://a.example/x")).toEqual([]);
    expect(flags("see https://a.example/x and www.b.example/y")).toContain("links");
    expect(flags("see shop.example/a and other.example/b")).toContain("links");
    expect(flags("my price", { urls: ["https://a.example/p", "https://b.example/q"] })).toContain("links");
    expect(flags("same link https://a.example/x https://a.example/x")).toEqual([]); // one distinct link
  });
  it("flags URL shorteners, with and without a scheme and on subdomains", () => {
    expect(flags("go to https://bit.ly/abc")).toContain("shortener");
    expect(flags("go to bit.ly/abc")).toContain("shortener");
    expect(flags("https://www.tinyurl.com/x")).toContain("shortener");
    expect(flags("a rabbit.lyric is not one")).not.toContain("shortener");
  });
  it("flags the domain blocklist, including subdomains, and honours site_text", () => {
    expect(flags("write me on t.me/dealer")).toContain("blocklist");
    expect(flags("https://sub.linktr.ee/x")).toContain("blocklist");
    expect(flags("https://fine.example/x")).not.toContain("blocklist");
    const cfg = parseConfig({ "spam-blocklist": "# mine\nBad.Example\nhttps://www.worse.example/path\nnot a domain", "spam-shorteners": "sh.example" });
    expect(cfg.blocklist).toEqual(["bad.example", "worse.example"]);
    expect(flags("see https://x.bad.example/1", {}, cfg)).toContain("blocklist");
    expect(flags("see https://t.me/x", {}, cfg)).not.toContain("blocklist"); // the list replaces the default
    expect(flags("https://sh.example/a", {}, cfg)).toContain("shortener");
    expect(flags("https://bit.ly/a", {}, cfg)).not.toContain("shortener");
  });
  it("flags repeated characters and mostly capitals", () => {
    expect(flags("amazing!!!!!!!!!!")).toContain("repeat-chars");
    expect(flags("sooooooooo good")).toContain("repeat-chars");
    expect(flags("amazing!!!")).not.toContain("repeat-chars");
    expect(flags("BUY NOW THE BEST PRICE ANYWHERE")).toContain("all-caps");
    expect(flags("Buy now, the best price anywhere")).not.toContain("all-caps");
    expect(flags("OK THANKS")).not.toContain("all-caps"); // below the minimum number of letters
  });
  it("flags duplicates and accounts younger than 24 hours", () => {
    expect(flags("hello", { duplicate: true })).toContain("duplicate");
    expect(flags("hello", { accountAgeMs: 3_600_000 })).toContain("new-account");
    expect(flags("hello", { accountAgeMs: 25 * 3_600_000 })).not.toContain("new-account");
  });
  it("reads thresholds from site_text and ignores bad values", () => {
    const cfg = parseConfig({ "spam-thresholds": "link-flag-at=1\nrepeat-run=4\ncaps-ratio=0.5\nnew-account-hours=1\nbogus=3\nrepeat-run=1\ncaps-min-letters=abc" });
    expect(cfg).toMatchObject({ linkFlagAt: 1, repeatRun: 4, capsRatio: 0.5, newAccountHours: 1, capsMinLetters: 12 });
    expect(flags("see https://a.example/x", {}, cfg)).toContain("links");
    expect(parseConfig({})).toEqual(DEFAULT_CONFIG);
  });
  it("round-trips the stored form and counts flags in SQL", () => {
    expect(parseFlags("links,new-account")).toEqual(["links", "new-account"]);
    expect(parseFlags(null)).toEqual([]);
    const t = createTestD1();
    const n = (v: string | null) => (t.raw.prepare(`SELECT ${flagCountSql("x")} AS n FROM (SELECT ? AS x)`).get(v) as { n: number }).n;
    expect([n(null), n(""), n("a"), n("a,b,c")]).toEqual([0, 0, 1, 3]);
  });
});

// ── App fixtures ────────────────────────────────────────────────────────────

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
let mailer: FakeMailer;
let r2: FakeR2;
let pending: Promise<unknown>[];
let ai: { calls: unknown[]; reply: unknown; fail: boolean } | undefined;
let nextIp = 0;

beforeEach(() => {
  resetAccessCache();
  t = createTestD1();
  seedPrices(t);
  mailer = new FakeMailer();
  r2 = new FakeR2();
  pending = [];
  ai = undefined;
  nextIp = 0;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(jwks), { status: 200 })));
});

const ctx = () => ({ waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
const settle = async () => {
  await Promise.all(pending);
  pending = [];
};
const fakeAi = (reply: unknown = { response: "safe" }) => {
  ai = { calls: [], reply, fail: false };
  return {
    run: async (model: string, input: unknown) => {
      ai!.calls.push({ model, input });
      if (ai!.fail) throw new Error("boom");
      return ai!.reply;
    },
  };
};
const env = (extra: Record<string, unknown> = {}) => ({
  DB: t.db, PUBLIC_ORIGIN: ORIGIN, UGC_ENABLED: "1", PRICES_PUBLIC: "1", AUTH_SECRET: SECRET, MAILER: mailer, UGC: r2,
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_SECRET, ...extra,
});
interface Reader { id: number; cookie: string; csrf: string }
async function reader(name: string, o: { status?: string; ageDays?: number; notify?: boolean } = {}): Promise<Reader> {
  const id = Number(
    t.raw
      .prepare(`INSERT INTO users (email, display_name, status, created_at, notify_decisions) VALUES (?, ?, ?, datetime('now', ?), ?)`)
      .run(`${name.toLowerCase().replace(/\W/g, "")}@example.com`, name, o.status ?? "active", `-${o.ageDays ?? 30} days`, o.notify ? 1 : 0).lastInsertRowid,
  );
  const { cookie } = await createSession(t.db, id, Math.floor(Date.now() / 1000));
  const pairStr = cookie.split(";")[0]!;
  return { id, cookie: pairStr, csrf: await hmacHex(SECRET, `csrf:${await sha256Hex(pairStr.split("=")[1]!)}`) };
}
const get = (path: string, cookie?: string, e: Record<string, unknown> = {}) => app.request(path, { headers: cookie ? { cookie } : {} }, env(e), ctx());
const post = (path: string, r: Reader, fields: Record<string, string>, e: Record<string, unknown> = {}) =>
  app.request(
    path,
    { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie: r.cookie, "cf-connecting-ip": `198.51.100.${(nextIp % 200) + 1}` }, body: new URLSearchParams(fields) },
    env(e),
    ctx(),
  );
const commentTok = () => makeToken(`${SECRET}:comment`, Date.now() - 30_000);
const priceTok = () => makeToken(`${SECRET}:form`, Date.now() - 30_000);
async function comment(r: Reader, body: string, e: Record<string, unknown> = {}) {
  return post(DISCUSS, r, { body, csrf: r.csrf, website: "", t: await commentTok() }, e);
}
const today = () => new Date().toISOString().slice(0, 10);
async function price(r: Reader, over: Record<string, string> = {}, e: Record<string, unknown> = {}) {
  return post(
    "/contribute/price",
    r,
    { brand: "Omega", reference: "310.30.42.50.01.001", model: "Speedmaster", amount: "8,765", currency: "CHF", market: "CH", source_url: "", source_text: "Boutique Geneva", seen_on: today(), website: "", csrf: r.csrf, t: await priceTok(), ...over },
    e,
  );
}
const comments = () => t.raw.prepare(`SELECT * FROM comments ORDER BY id`).all() as Record<string, any>[];
const prices = () => t.raw.prepare(`SELECT * FROM user_prices ORDER BY id`).all() as Record<string, any>[];
const addComment = (userId: number | null, body: string, status = "approved", extra = "") =>
  Number(t.raw.prepare(`INSERT INTO comments (user_id, reference_id, body, status${extra ? ", spam_flags" : ""}) VALUES (?, 1, ?, ?${extra ? ", ?" : ""})`).run(...([userId, body, status, ...(extra ? [extra] : [])] as any[])).lastInsertRowid);
const addPrice = (userId: number | null, over: Record<string, any> = {}) => {
  const v: Record<string, any> = { status: "pending", spam_flags: null, created_at: null, ...over };
  return Number(
    t.raw
      .prepare(`INSERT INTO user_prices (user_id, brand_text, reference_text, model_text, amount_minor, currency, source_text, seen_on, status, spam_flags, ip_hash, created_at) VALUES (?, 'Omega', 'x', 'y', 100000, 'CHF', 'shop', '2026-01-01', ?, ?, ?, coalesce(?, datetime('now')))`)
      .run(userId, v.status, v.spam_flags, v.ip_hash ?? null, v.created_at).lastInsertRowid,
  );
};
async function adminPost(path: string, fields: Record<string, string> = {}, e: Record<string, unknown> = {}) {
  const headers = { "content-type": "application/x-www-form-urlencoded", "Cf-Access-Jwt-Assertion": await jwt(), Origin: ORIGIN };
  return app.request(path, { method: "POST", headers, body: new URLSearchParams({ csrf: await csrfToken(ADMIN_SECRET, "paul@example.com"), ...fields }) }, env(e), ctx());
}
const adminGet = async (path: string) => app.request(path, { headers: { "Cf-Access-Jwt-Assertion": await jwt() } }, env(), ctx());

// ── Flags are stored and sort the queues ───────────────────────────────────

describe("stored spam flags and queue order", () => {
  it("stores flags on a new comment, recomputes them on an edit and clears on delete", async () => {
    const r = await reader("Alice", { ageDays: 0 });
    expect((await comment(r, "visit bit.ly/x and also t.me/y now")).status).toBe(303);
    expect(parseFlags(comments()[0]!.spam_flags).sort()).toEqual(["blocklist", "links", "new-account", "shortener"]);
    const id = comments()[0]!.id;
    expect((await comment(r, "visit bit.ly/x and also t.me/y now")).status).toBe(303);
    expect(parseFlags(comments()[1]!.spam_flags)).toContain("duplicate");
    await post(`${DISCUSS}/edit/${id}`, r, { csrf: r.csrf, body: "A calm and ordinary comment." });
    expect(parseFlags(comments()[0]!.spam_flags)).toEqual(["new-account"]);
    await post(`${DISCUSS}/delete/${id}`, r, { csrf: r.csrf });
    expect(comments()[0]).toMatchObject({ spam_flags: null, body: "" });
  });
  it("stores flags on a price report, including duplicates of the same report", async () => {
    const r = await reader("Alice", { ageDays: 0 });
    expect((await price(r, { source_url: "https://bit.ly/abc", source_text: "BUY NOW BEST PRICE ANYWHERE" })).status).toBe(303);
    expect(parseFlags(prices()[0]!.spam_flags).sort()).toEqual(["all-caps", "new-account", "shortener"]);
    expect((await price(r, { source_url: "https://bit.ly/abc", source_text: "BUY NOW BEST PRICE ANYWHERE" })).status).toBe(303);
    expect(parseFlags(prices()[1]!.spam_flags)).toContain("duplicate");
  });
  it("lists the pending comment queue most-flagged first, then AI score, then oldest, and shows flags", async () => {
    const u = await reader("Alice");
    const plain = addComment(u.id, "plain one", "pending");
    const two = addComment(u.id, "two flags", "pending", "links,shortener");
    const one = addComment(u.id, "one flag", "pending", "all-caps");
    const oneAi = addComment(u.id, "one flag, AI says unsafe", "pending", "all-caps");
    t.raw.exec(`UPDATE comments SET ai_score = 1, ai_label = 'S2' WHERE id = ${oneAi}`);
    const html = await (await adminGet("/admin/comments")).text();
    const order = [two, oneAi, one, plain].map((id) => html.indexOf(`id="c${id}"`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).toContain("flags: links, shortener");
    expect(html).toContain("AI: unsafe (S2)");
    expect(html).toContain("AI: unscored");
  });
  it("lists the pending price queue the same way and the detail page shows both", async () => {
    const u = await reader("Alice");
    const a = addPrice(u.id);
    const b = addPrice(u.id, { spam_flags: "links,blocklist" });
    const c = addPrice(u.id, { spam_flags: "duplicate" });
    const html = await (await adminGet("/admin/prices")).text();
    expect([b, c, a].map((id) => html.indexOf(`/admin/prices/${id}"`))).toEqual([...[b, c, a].map((id) => html.indexOf(`/admin/prices/${id}"`))].sort((x, y) => x - y));
    expect(html.indexOf(`/admin/prices/${b}"`)).toBeLessThan(html.indexOf(`/admin/prices/${a}"`));
    expect(html).toContain("links, blocklist");
    const detail = await (await adminGet(`/admin/prices/${b}`)).text();
    expect(detail).toContain("Spam flags");
    expect(detail).toContain("unscored");
  });
});

// ── Rate limits ─────────────────────────────────────────────────────────────

describe("rate limits", () => {
  it("allows 5 price reports a day, then answers 429 with a clear page", async () => {
    const r = await reader("Alice");
    for (let i = 0; i < 5; i++) expect((await price(r, { amount: `${9000 + i}` })).status).toBe(303);
    const res = await price(r, { amount: "9100" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(await res.text()).toContain("5 price reports a day");
    expect(prices()).toHaveLength(5);
  });
  it("allows only 2 a day for an account under 24 hours old", async () => {
    const r = await reader("Newbie", { ageDays: 0 });
    for (let i = 0; i < 2; i++) expect((await price(r, { amount: `${9000 + i}` })).status).toBe(303);
    const res = await price(r, { amount: "9100" });
    expect(res.status).toBe(429);
    expect(await res.text()).toContain("New accounts can send 2");
  });
  it("counts only the last 24 hours", async () => {
    const r = await reader("Alice");
    for (let i = 0; i < 5; i++) addPrice(r.id, { status: "rejected", created_at: new Date(Date.now() - 25 * 3_600_000).toISOString().replace("T", " ").slice(0, 19) });
    expect((await price(r)).status).toBe(303);
  });
  it("allows 20 price reports a day per IP hash across readers", async () => {
    const ip = await sha256Hex(`198.51.100.1:${SECRET}`);
    const other = await reader("Other");
    for (let i = 0; i < 20; i++) addPrice(other.id, { status: "rejected", ip_hash: ip });
    const r = await reader("Alice");
    const res = await price(r);
    expect(res.status).toBe(429);
    expect(await res.text()).toContain("your network");
    nextIp = 5; // another address is fine
    expect((await price(r)).status).toBe(303);
  });
  it("allows 10 comments a day per user (deleted ones count)", async () => {
    const r = await reader("Alice");
    for (let i = 0; i < 9; i++) addComment(r.id, `old ${i}`, "rejected");
    addComment(r.id, "gone", "deleted");
    const res = await comment(r, "the eleventh");
    expect(res.status).toBe(429);
    expect(await res.text()).toContain("a lot of comments");
    expect(comments()).toHaveLength(10);
  });
  it("caps pending prices and comments together at 20", async () => {
    const r = await reader("Alice");
    for (let i = 0; i < 12; i++) addPrice(r.id, { created_at: "2026-01-01 00:00:00" });
    for (let i = 0; i < 8; i++) addComment(r.id, `waiting ${i}`, "pending");
    t.raw.exec(`UPDATE comments SET created_at = '2026-01-01 00:00:00'`);
    const p = await price(r);
    expect(p.status).toBe(429);
    expect(await p.text()).toContain("20 prices and comments");
    const c = await comment(r, "one more");
    expect(c.status).toBe(429);
    expect(prices()).toHaveLength(12);
    expect(comments()).toHaveLength(8);
    // 19 waiting is still fine
    t.raw.exec(`DELETE FROM comments WHERE id = (SELECT MAX(id) FROM comments)`);
    expect((await comment(r, "now it fits")).status).toBe(303);
  });
});

// ── Suspended and banned readers ────────────────────────────────────────────

describe("suspended and banned readers", () => {
  it("cannot post, edit or report comments, or report prices", async () => {
    const r = await reader("Alice");
    const own = addComment(r.id, "mine", "approved");
    const other = await reader("Bob");
    const theirs = addComment(other.id, "theirs", "approved");
    t.raw.exec(`UPDATE users SET status = 'suspended' WHERE id = ${r.id}`);
    expect((await comment(r, "hello there")).status).toBe(403);
    expect((await get(`${DISCUSS}/edit/${own}`, r.cookie)).status).toBe(403);
    expect((await post(`${DISCUSS}/edit/${own}`, r, { csrf: r.csrf, body: "changed text" })).status).toBe(403);
    expect((await get(`${DISCUSS}/report/${theirs}`, r.cookie)).status).toBe(403);
    expect((await post(`${DISCUSS}/report/${theirs}`, r, { csrf: r.csrf })).status).toBe(403);
    expect((await get("/contribute/price", r.cookie)).status).toBe(403);
    expect((await price(r)).status).toBe(403);
    expect(comments().find((c) => c.id === own)!.body).toBe("mine");
    expect(prices()).toHaveLength(0);
    // but they can still sign in and delete their own comment
    expect((await get("/account", r.cookie)).status).toBe(200);
    expect((await post(`${DISCUSS}/delete/${own}`, r, { csrf: r.csrf })).status).toBe(303);
  });
  it("banning revokes every session; suspending does not; reinstating works", async () => {
    const r = await reader("Alice");
    await createSession(t.db, r.id, Math.floor(Date.now() / 1000));
    const count = () => (t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?`).get(r.id) as { n: number }).n;
    expect(count()).toBe(2);
    expect(await setUserStatus(t.db, r.id, "suspended")).toMatchObject({ ok: true, from: "active" });
    expect(count()).toBe(2);
    expect(await setUserStatus(t.db, r.id, "banned")).toMatchObject({ ok: true, from: "suspended" });
    expect(count()).toBe(0);
    expect(await loadSession(t.db, r.cookie.split("=")[1]!, Math.floor(Date.now() / 1000))).toBeNull();
    expect((await get("/account", r.cookie)).status).toBe(303); // signed out
    expect(await setUserStatus(t.db, r.id, "active")).toMatchObject({ ok: true });
    expect(await setUserStatus(t.db, 9999, "banned")).toEqual({ ok: false });
    t.raw.exec(`UPDATE users SET status = 'deleted' WHERE id = ${r.id}`);
    expect(await setUserStatus(t.db, r.id, "active")).toEqual({ ok: false });
  });
  it("the admin can ban, suspend and reinstate, and it is logged", async () => {
    const r = await reader("Alice");
    expect((await adminPost("/admin/users/status", { user: String(r.id), to: "banned", reason: "spam ring" })).status).toBe(200);
    expect((t.raw.prepare(`SELECT status FROM users WHERE id = ?`).get(r.id) as any).status).toBe("banned");
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?`).get(r.id) as any).n).toBe(0);
    expect((await adminPost("/admin/users/status", { user: String(r.id), to: "active" })).status).toBe(200);
    expect((await adminPost("/admin/users/status", { user: "nope", to: "active" })).status).toBe(400);
    expect((await adminPost("/admin/users/status", { user: "9999", to: "banned" })).status).toBe(404);
    const log = t.raw.prepare(`SELECT action, target_type, target_id, reason FROM moderation_log ORDER BY id`).all();
    expect(log).toEqual([
      { action: "user.ban", target_type: "user", target_id: String(r.id), reason: "spam ring" },
      { action: "user.reinstate", target_type: "user", target_id: String(r.id), reason: null },
    ]);
  });
  it("hides approved comments of suspended or banned readers on public pages, but their prices stay", async () => {
    const good = await reader("Gerald");
    const bad = await reader("Mallory");
    addComment(good.id, "Comment from Gerald");
    addComment(bad.id, "Comment from Mallory");
    t.raw
      .prepare(`INSERT INTO user_prices (user_id, brand_id, brand_text, reference_id, reference_text, model_text, amount_minor, currency, source_text, seen_on, status) VALUES (?, 1, 'Omega', 1, 'r', 'm', 876500, 'CHF', 'shop', '2026-12-01', 'approved')`)
      .run(bad.id);
    const page = async () => (await get(`/prices/${REF}`)).text();
    let html = await page();
    expect(html).toContain("Comment from Mallory");
    for (const status of ["suspended", "banned"]) {
      t.raw.exec(`UPDATE users SET status = '${status}' WHERE id = ${bad.id}`);
      html = (await page()).replace(/ /g, " ");
      expect(html, status).not.toContain("Comment from Mallory");
      expect(html, status).toContain("Comment from Gerald");
      expect(html, status).toContain("CHF 8,765");
    }
    t.raw.exec(`UPDATE users SET status = 'active' WHERE id = ${bad.id}`);
    expect(await page()).toContain("Comment from Mallory");
  });
});

// ── Workers AI triage ───────────────────────────────────────────────────────

describe("Workers AI triage", () => {
  it("parses both answer shapes and refuses anything else", () => {
    expect(parseVerdict({ response: "safe" })).toEqual({ score: 0, label: "safe" });
    expect(parseVerdict({ response: "unsafe\nS2,S10" })).toEqual({ score: 1, label: "S2,S10" });
    expect(parseVerdict({ response: { safe: false, categories: ["s5"] } })).toEqual({ score: 1, label: "S5" });
    expect(parseVerdict({ response: { safe: true, categories: [] } })).toEqual({ score: 0, label: "safe" });
    expect(parseVerdict({ response: "maybe" })).toBeNull();
    expect(parseVerdict(null)).toBeNull();
  });
  it("estimates neurons from the published model rates", () => {
    // 300 prompt tokens + 100 text tokens at 44,003 per million, plus 20 output tokens
    expect(estimateNeurons(300)).toBe(Math.ceil((400 * 44_003 + 20 * 2_730) / 1e6));
    expect(estimateNeurons(0)).toBeGreaterThanOrEqual(1);
    expect(estimateNeurons(50_000)).toBe(estimateNeurons(2_000)); // long text is truncated before sending
  });
  it("scores a new comment after the response and stores score and label", async () => {
    const r = await reader("Alice");
    const binding = fakeAi({ response: "unsafe\nS2" });
    await comment(r, "an ordinary looking comment", { AI: binding });
    await settle();
    expect(comments()[0]).toMatchObject({ ai_score: 1, ai_label: "S2" });
    expect(ai!.calls[0]).toMatchObject({ model: "@cf/meta/llama-guard-3-8b" });
    expect(JSON.stringify(ai!.calls[0])).toContain("an ordinary looking comment");
    // it never changes the status
    expect(comments()[0]!.status).toBe("pending");
  });
  it("scores a price report, and an edit resets then rescoring replaces the score", async () => {
    const r = await reader("Alice");
    const binding = fakeAi({ response: "safe" });
    await price(r, {}, { AI: binding });
    await settle();
    expect(prices()[0]).toMatchObject({ ai_score: 0, ai_label: "safe", status: "pending" });
    await comment(r, "first text", { AI: binding });
    await settle();
    ai!.reply = { response: "unsafe\nS1" };
    const id = comments()[0]!.id;
    await post(`${DISCUSS}/edit/${id}`, r, { csrf: r.csrf, body: "second text" }, { AI: binding });
    await settle();
    expect(comments()[0]).toMatchObject({ ai_score: 1, ai_label: "S1" });
  });
  it("leaves the item unscored without a binding, on failure and on an unreadable answer", async () => {
    const r = await reader("Alice");
    await comment(r, "no binding here");
    await settle();
    expect(comments()[0]!.ai_score).toBeNull();
    const binding = fakeAi();
    ai!.fail = true;
    expect((await comment(r, "the model is down", { AI: binding })).status).toBe(303);
    await settle();
    expect(comments()[1]).toMatchObject({ ai_score: null, status: "pending" });
    ai!.fail = false;
    ai!.reply = { response: "what?" };
    await comment(r, "garbled answer", { AI: binding });
    await settle();
    expect(comments()[2]!.ai_score).toBeNull();
  });
  it("counts neurons per day and refuses the call that would pass 9,000", async () => {
    const binding = fakeAi();
    const day = new Date().toISOString().slice(0, 10);
    const id = addComment(null, "text", "pending");
    t.raw.prepare(`INSERT INTO ai_usage (day, neurons, calls) VALUES (?, ?, 5)`).run(day, DAILY_NEURON_CAP - 5);
    expect(await scoreItem({ DB: t.db, AI: binding }, "comments", id, "hello world")).toBeNull();
    expect(ai!.calls).toHaveLength(0);
    expect((t.raw.prepare(`SELECT neurons, calls FROM ai_usage WHERE day = ?`).get(day) as any)).toEqual({ neurons: DAILY_NEURON_CAP - 5, calls: 5 });
    // yesterday's usage does not count today
    t.raw.exec(`DELETE FROM ai_usage`);
    t.raw.prepare(`INSERT INTO ai_usage (day, neurons, calls) VALUES ('2000-01-01', 9000, 300)`).run();
    expect(await scoreItem({ DB: t.db, AI: binding }, "comments", id, "hello world")).toBe(0);
    expect((t.raw.prepare(`SELECT neurons FROM ai_usage WHERE day = ?`).get(day) as any).neurons).toBe(estimateNeurons(11));
  });
});

// ── Notices ─────────────────────────────────────────────────────────────────

describe("approve and reject notices", () => {
  it("is off by default and switched on from the account page", async () => {
    const r = await reader("Alice");
    expect(await (await get("/account", r.cookie)).text()).toContain("Email me when something I posted");
    expect((t.raw.prepare(`SELECT notify_decisions AS n FROM users WHERE id = ?`).get(r.id) as any).n).toBe(0);
    const res = await post("/account/notify", r, { csrf: r.csrf, notify: "1" });
    expect(res.status).toBe(303);
    expect((t.raw.prepare(`SELECT notify_decisions AS n FROM users WHERE id = ?`).get(r.id) as any).n).toBe(1);
    expect(await (await get("/account", r.cookie)).text()).toContain("checked");
    await post("/account/notify", r, { csrf: r.csrf });
    expect((t.raw.prepare(`SELECT notify_decisions AS n FROM users WHERE id = ?`).get(r.id) as any).n).toBe(0);
    expect((await post("/account/notify", { ...r, csrf: "bad" }, { csrf: "bad", notify: "1" })).status).toBe(403);
  });
  it("emails an opted-in reader when a comment is approved or rejected (with the reason)", async () => {
    const r = await reader("Alice", { notify: true });
    const a = addComment(r.id, "first", "pending");
    const b = addComment(r.id, "second", "pending");
    await adminPost(`/admin/comments/${a}/approve`);
    await adminPost(`/admin/comments/${b}/reject`, { reason: "Off topic <b>here</b>" });
    await settle();
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent[0]).toMatchObject({ to: "alice@example.com", subject: "Your contribution was approved" });
    expect(mailer.sent[1]!.subject).toBe("Your contribution was not published");
    expect(mailer.sent[1]!.text).toContain("Reason: Off topic <b>here</b>");
    expect(mailer.sent[1]!.html).toContain("Off topic &lt;b&gt;here&lt;/b&gt;");
    expect(mailer.sent[1]!.text).toContain(`${ORIGIN}/account`);
  });
  it("emails for prices too, and not for readers who did not opt in", async () => {
    const yes = await reader("Alice", { notify: true });
    const no = await reader("Bob");
    const p1 = addPrice(yes.id);
    const p2 = addPrice(no.id);
    await adminPost(`/admin/prices/${p1}/approve`);
    await adminPost(`/admin/prices/${p2}/approve`);
    await settle();
    expect(mailer.sent.map((m) => m.to)).toEqual(["alice@example.com"]);
    expect(mailer.sent[0]!.text).toContain("price report for Omega x");
  });
  it("counts against the global daily mail cap and skips silently when it is reached", async () => {
    const r = await reader("Alice", { notify: true });
    const now = Math.floor(Date.now() / 1000);
    for (let i = 0; i < 79; i++) t.raw.prepare(`INSERT INTO mail_log (kind, to_hash, ip_hash, sent, created_at) VALUES ('login', ?, 'ip', 1, ?)`).run(`h${i}`, now - 60);
    const a = addComment(r.id, "one", "pending");
    const b = addComment(r.id, "two", "pending");
    expect((await adminPost(`/admin/comments/${a}/approve`)).status).toBe(303);
    expect((await adminPost(`/admin/comments/${b}/approve`)).status).toBe(303); // the decision still goes through
    await settle();
    expect(mailer.sent).toHaveLength(1);
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM mail_log WHERE sent = 1`).get() as any).n).toBe(80);
    expect(comments().map((c) => c.status)).toEqual(["approved", "approved"]);
    // a notice never counts against the reader's own sign-in limits
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM mail_log WHERE kind = 'notice' AND to_hash = '-' AND ip_hash = '-'`).get() as any).n).toBe(1);
  });
  it("a failing mailer does not break moderation and frees the slot", async () => {
    const r = await reader("Alice", { notify: true });
    mailer.failWith = new Error("resend down");
    const a = addComment(r.id, "one", "pending");
    expect((await adminPost(`/admin/comments/${a}/approve`)).status).toBe(303);
    await settle();
    expect(mailer.sent).toHaveLength(0);
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM mail_log WHERE sent = 1`).get() as any).n).toBe(0);
  });
  it("sends nothing to a banned reader or one with no mail provider configured", async () => {
    const banned = await reader("Alice", { notify: true });
    const a = addComment(banned.id, "one", "pending");
    t.raw.exec(`UPDATE users SET status = 'banned'`);
    await adminPost(`/admin/comments/${a}/approve`);
    await settle();
    expect(mailer.sent).toHaveLength(0);
    t.raw.exec(`UPDATE users SET status = 'active'`);
    const b = addComment(banned.id, "two", "pending");
    await adminPost(`/admin/comments/${b}/approve`, {}, { MAILER: undefined });
    await settle();
    expect(mailer.sent).toHaveLength(0);
  });
});

// ── Clean-up ────────────────────────────────────────────────────────────────

const OLD_TS = "datetime('now', '-91 days')";
const NEW_TS = "datetime('now', '-10 days')";

describe("clean-up", () => {
  async function fixture() {
    const u = await reader("Alice");
    const ids = {
      rejectedOld: addPrice(u.id, { status: "rejected" }),
      rejectedNew: addPrice(u.id, { status: "rejected" }),
      withdrawnOld: addPrice(u.id, { status: "withdrawn" }),
      approvedOld: addPrice(u.id, { status: "approved", ip_hash: "keepme" }),
      pendingOld: addPrice(u.id, { status: "pending" }),
      cRejectedOld: addComment(u.id, "rejected old", "rejected"),
      cDeletedOld: addComment(u.id, "", "deleted"),
      cRejectedNew: addComment(u.id, "rejected new", "rejected"),
      cApprovedOld: addComment(u.id, "approved old", "approved"),
    };
    const set = (table: string, id: number, ts: string) => t.raw.exec(`UPDATE ${table} SET created_at = ${ts}, ip_hash = coalesce(ip_hash, 'h') WHERE id = ${id}`);
    for (const k of ["rejectedOld", "withdrawnOld", "approvedOld", "pendingOld"] as const) set("user_prices", ids[k], OLD_TS);
    set("user_prices", ids.rejectedNew, NEW_TS);
    for (const k of ["cRejectedOld", "cDeletedOld", "cApprovedOld"] as const) set("comments", ids[k], OLD_TS);
    set("comments", ids.cRejectedNew, NEW_TS);
    const other = await reader("Bob");
    t.raw.prepare(`INSERT INTO comment_reports (comment_id, reporter_id) VALUES (?, ?), (?, ?), (?, ?)`).run(ids.cRejectedOld, other.id, ids.cDeletedOld, other.id, ids.cApprovedOld, other.id);
    return { u, ids };
  }

  it("deletes old rejected, withdrawn and deleted content and their reports, and nothing else", async () => {
    const { ids } = await fixture();
    const res = await runCleanup({ DB: t.db, UGC: r2 as unknown as R2Bucket });
    expect(res).toMatchObject({ prices: 2, comments: 2, reports: 2, more: false });
    const kept = (table: string) => (t.raw.prepare(`SELECT id FROM ${table} ORDER BY id`).all() as { id: number }[]).map((r) => r.id);
    expect(kept("user_prices")).toEqual([ids.rejectedNew, ids.approvedOld, ids.pendingOld]);
    expect(kept("comments")).toEqual([ids.cRejectedNew, ids.cApprovedOld]);
    expect((t.raw.prepare(`SELECT comment_id FROM comment_reports`).all() as any[]).map((r) => r.comment_id)).toEqual([ids.cApprovedOld]);
  });
  it("nulls IP hashes older than 90 days only", async () => {
    const { ids } = await fixture();
    t.raw.exec(`UPDATE users SET ip_hash = 'u', created_at = ${OLD_TS} WHERE display_name = 'Alice'`);
    t.raw.exec(`UPDATE users SET ip_hash = 'u' WHERE display_name = 'Bob'`);
    const res = await runCleanup({ DB: t.db });
    expect(res.ipHashes).toBe(3); // the old user's hash is cleared by the shared auth purge
    const ip = (table: string, id: number) => (t.raw.prepare(`SELECT ip_hash FROM ${table} WHERE id = ?`).get(id) as any).ip_hash;
    expect(ip("user_prices", ids.approvedOld)).toBeNull();
    expect(ip("comments", ids.cApprovedOld)).toBeNull();
    expect(ip("user_prices", ids.rejectedNew)).toBe("h");
    expect(ip("comments", ids.cRejectedNew)).toBe("h");
    const users = t.raw.prepare(`SELECT display_name, ip_hash FROM users ORDER BY id`).all();
    expect(users).toEqual([{ display_name: "Alice", ip_hash: null }, { display_name: "Bob", ip_hash: "u" }]);
  });
  it("deletes the R2 photos of old rejected prices in one batch, and keeps rows whose delete failed", async () => {
    const u = await reader("Alice");
    const a = addPrice(u.id, { status: "rejected" });
    const b = addPrice(u.id, { status: "withdrawn" });
    const c = addPrice(u.id, { status: "approved" });
    for (const [id, key] of [[a, "p/a"], [b, "p/b"], [c, "p/c"]] as const) {
      await r2.put(key, new Uint8Array([1]));
      t.raw.exec(`UPDATE user_prices SET photo_key = '${key}', photo_type = 'image/jpeg', created_at = ${OLD_TS} WHERE id = ${id}`);
    }
    r2.failDelete = true;
    await runCleanup({ DB: t.db, UGC: r2 as unknown as R2Bucket });
    expect(r2.keys().sort()).toEqual(["p/a", "p/b", "p/c"]);
    expect(prices()).toHaveLength(3); // rows stay while their photo does
    r2.failDelete = false;
    const res = await runCleanup({ DB: t.db, UGC: r2 as unknown as R2Bucket });
    expect(res.photos).toBe(2);
    expect(r2.keys()).toEqual(["p/c"]); // the approved price keeps its photo
    expect(prices().map((p) => p.id)).toEqual([c]);
  });
  it("removes expired tokens and sessions, old mail_log rows, unconfirmed users and old AI usage", async () => {
    const live = await reader("Alice");
    const pend = Number(t.raw.prepare(`INSERT INTO users (email, display_name, status, created_at) VALUES ('p@example.com', 'Pat', 'pending', datetime('now', '-8 days'))`).run().lastInsertRowid);
    const fresh = Number(t.raw.prepare(`INSERT INTO users (email, display_name, status) VALUES ('f@example.com', 'Fay', 'pending')`).run().lastInsertRowid);
    const now = Math.floor(Date.now() / 1000);
    const tok = t.raw.prepare(`INSERT INTO login_tokens (token_hash, user_id, purpose, created_at, expires_at) VALUES (?, ?, 'login', ?, ?)`);
    tok.run("old", live.id, now - 5 * 86_400, now - 4 * 86_400);
    tok.run("new", live.id, now, now + 900);
    t.raw.prepare(`INSERT INTO sessions (id, user_id, created_at, issued_at, last_seen_at, expires_at) VALUES ('dead', ?, 1, 1, 1, ?)`).run(live.id, now - 10);
    const ml = t.raw.prepare(`INSERT INTO mail_log (kind, to_hash, ip_hash, sent, created_at) VALUES ('login', 'h', 'i', 1, ?)`);
    ml.run(now - 100 * 86_400);
    ml.run(now - 3_600);
    t.raw.prepare(`INSERT INTO ai_usage (day, neurons, calls) VALUES ('2000-01-01', 5, 1), (date('now'), 5, 1)`).run();
    const res = await runCleanup({ DB: t.db });
    expect(res).toMatchObject({ unconfirmedUsers: 1, sessions: 1, mailLog: 1, aiUsage: 1 });
    expect((t.raw.prepare(`SELECT token_hash FROM login_tokens`).all() as any[]).map((r) => r.token_hash)).toEqual(["new"]);
    expect((t.raw.prepare(`SELECT id FROM users WHERE id IN (?, ?)`).all(pend, fresh) as any[]).map((r) => r.id)).toEqual([fresh]);
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions WHERE id = 'dead'`).get() as any).n).toBe(0);
    expect((t.raw.prepare(`SELECT COUNT(*) AS n FROM ai_usage`).get() as any).n).toBe(1);
  });
  it("is capped per run and says when more remains", async () => {
    const u = await reader("Alice");
    t.raw.exec(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 600)
      INSERT INTO user_prices (user_id, brand_text, reference_text, model_text, amount_minor, currency, source_text, seen_on, status, created_at)
      SELECT ${u.id}, 'O', 'x', 'y', 100000, 'CHF', 's', '2026-01-01', 'rejected', ${OLD_TS} FROM n`);
    const first = await runCleanup({ DB: t.db });
    expect(first).toMatchObject({ prices: 500, more: true });
    const second = await runCleanup({ DB: t.db });
    expect(second).toMatchObject({ prices: 100, more: false });
    expect(prices()).toHaveLength(0);
  });
  it("runs from the daily cron trigger", async () => {
    const u = await reader("Alice");
    const id = addPrice(u.id, { status: "rejected" });
    t.raw.exec(`UPDATE user_prices SET created_at = ${OLD_TS} WHERE id = ${id}`);
    const waits: Promise<unknown>[] = [];
    await worker.scheduled!({} as ScheduledController, env() as any, { waitUntil: (p: Promise<unknown>) => void waits.push(p) } as unknown as ExecutionContext);
    await Promise.all(waits);
    expect(prices()).toHaveLength(0);
  });
  it("has a 'Run clean-up now' button in /admin that logs to moderation_log, and refuses anyone else", async () => {
    const u = await reader("Alice");
    const id = addPrice(u.id, { status: "rejected" });
    t.raw.exec(`UPDATE user_prices SET created_at = ${OLD_TS} WHERE id = ${id}`);
    expect(await (await adminGet("/admin")).text()).toContain("Run clean-up now");
    const res = await adminPost("/admin/cleanup");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("prices=1");
    expect(prices()).toHaveLength(0);
    expect(t.raw.prepare(`SELECT action, target_type FROM moderation_log`).all()).toEqual([{ action: "cleanup.run", target_type: "system" }]);
    // no Access token: forbidden
    const anon = await app.request("/admin/cleanup", { method: "POST", headers: { Origin: ORIGIN } }, env(), ctx());
    expect(anon.status).toBe(403);
  });
});
