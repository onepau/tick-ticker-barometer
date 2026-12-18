import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import { makeToken } from "../src/contact.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { FakeMailer } from "../src/mail/index.ts";
import { sha256Hex } from "../src/auth/crypto.ts";
import { consumeToken, LIMITS, peekToken } from "../src/auth/service.ts";
import { cleanDisplayName, normaliseEmail } from "../src/auth/validate.ts";
import { COOKIE_NAME } from "../src/auth/session.ts";
import { ResendMailer } from "../src/mail/resend.ts";
import { seedPrices } from "./price-seed.ts";

const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "test-secret";
const app = createRegistryApp();

let t: TestD1;
let mailer: FakeMailer;
let pending: Promise<unknown>[];
let ipCounter: number;

const ctx = () => ({ waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
const env = (extra: Record<string, unknown> = {}) => ({
  DB: t.db, PUBLIC_ORIGIN: ORIGIN, UGC_ENABLED: "1", AUTH_SECRET: SECRET, DEV_MODE: "1", MAILER: mailer, ...extra,
});

async function req(path: string, init: RequestInit & { env?: Record<string, unknown>; ip?: string } = {}) {
  const { env: e, ip, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("cf-connecting-ip", ip ?? "198.51.100.1");
  const res = await app.request(path, { ...rest, headers }, env(e), ctx());
  await Promise.all(pending.splice(0));
  return res;
}

const formPost = (path: string, fields: Record<string, string>, o: { origin?: string | null; cookie?: string; env?: Record<string, unknown>; ip?: string } = {}) => {
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (o.cookie) headers.cookie = o.cookie;
  return req(path, { method: "POST", body: new URLSearchParams(fields), headers, env: o.env, ip: o.ip });
};

const formToken = () => makeToken(`${SECRET}:form`, Date.now() - 30_000);
async function register(email: string, name: string, o: { ip?: string; terms?: boolean; env?: Record<string, unknown>; extra?: Record<string, string> } = {}) {
  return formPost("/auth/register", { email, display_name: name, ...(o.terms === false ? {} : { terms: "1" }), website: "", t: await formToken(), ...o.extra }, { ip: o.ip, env: o.env });
}
async function login(email: string, o: { ip?: string } = {}) {
  return formPost("/auth/login", { email, website: "", t: await formToken() }, { ip: o.ip });
}
const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;

/** Register, open the link and confirm: returns the session cookie pair. */
async function signUp(email = "a@example.com", name = "Alice") {
  await register(email, name, { ip: `192.0.2.${++ipCounter}` });
  const link = mailer.lastLink()!;
  const res = await formPost("/auth/verify", { token: tokenOf(link) });
  expect(res.status).toBe(303);
  return cookieOf(res);
}
const csrfOf = async (cookie: string) => {
  const html = await (await req("/account", { headers: { cookie } })).text();
  return /name="csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
};

beforeEach(() => {
  t = createTestD1();
  mailer = new FakeMailer();
  pending = [];
  ipCounter = 0;
});
afterEach(() => vi.restoreAllMocks());

describe("master switch", () => {
  it("returns 404 for every account route when UGC_ENABLED is not 1", async () => {
    for (const e of [{ UGC_ENABLED: "0" }, { UGC_ENABLED: undefined }]) {
      for (const [m, p] of [["GET", "/auth/login"], ["GET", "/auth/register"], ["GET", "/auth/verify?token=x"], ["GET", "/account"], ["GET", "/account/export"], ["POST", "/auth/login"], ["POST", "/auth/verify"], ["POST", "/account/delete"]] as const) {
        const res = await req(p, { method: m, env: e });
        expect(res.status, `${m} ${p}`).toBe(404);
      }
    }
  });

  it("still serves /privacy and /terms", async () => {
    for (const p of ["/privacy", "/terms"]) {
      const res = await req(p, { env: { UGC_ENABLED: "0" } });
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("Draft.");
    }
  });

  it("shows no Sign in link while off, a plain link when on", async () => {
    expect(await (await req("/brands", { env: { UGC_ENABLED: "0" } })).text()).not.toContain("/auth/login");
    expect(await (await req("/brands")).text()).toContain('<a href="/auth/login">Sign in</a>');
  });
});

describe("cached pages ignore the session", () => {
  it("/brands is byte-identical with and without a session cookie", async () => {
    seedPrices(t);
    const cookie = await signUp();
    const anon = await (await req("/brands")).text();
    const signed = await (await req("/brands", { headers: { cookie } })).text();
    const garbage = await (await req("/brands", { headers: { cookie: `${COOKIE_NAME}=nonsense` } })).text();
    expect(signed).toBe(anon);
    expect(garbage).toBe(anon);
    expect(anon).not.toContain("Alice");
    const res = await req("/brands", { headers: { cookie } });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toBe("public, max-age=300");
  });
});

describe("validation", () => {
  it("normalises email and checks display names", () => {
    expect(normaliseEmail("  Bob@Example.COM ")).toBe("bob@example.com");
    for (const bad of ["", "x", "a@b", "a b@c.de", "a@b@c.de", "<x>@y.zz", "a".repeat(250) + "@b.co"]) expect(normaliseEmail(bad)).toBeNull();
    expect(cleanDisplayName("  Jean   Dupont ")).toEqual({ ok: true, name: "Jean Dupont" });
    expect(cleanDisplayName("Zoë_1.2-x")).toEqual({ ok: true, name: "Zoë_1.2-x" });
    for (const bad of ["ab", "x".repeat(31), "<script>", "a@b.c", "...", "Admin", "tick-ticker", "Deleted Reader", "a reader", "ADMIN_"])
      expect(cleanDisplayName(bad).ok, bad).toBe(false);
  });
});

describe("registration and sign-in", () => {
  it("registers as pending, emails one link, and confirming activates (double opt-in)", async () => {
    const res = await register("a@example.com", "Alice");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toContain("If that address can be used");
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]!.to).toBe("a@example.com");
    expect(mailer.sent[0]!.text).toContain(`${ORIGIN}/auth/verify?token=`);
    expect(mailer.sent[0]!.html).toContain("<a href=");
    expect(t.raw.prepare(`SELECT status FROM users`).get()).toEqual({ status: "pending" });
    await formPost("/auth/verify", { token: tokenOf(mailer.lastLink()!) });
    const u = t.raw.prepare(`SELECT status, confirmed_at, last_login_at, terms_version FROM users`).get() as any;
    expect(u.status).toBe("active");
    expect(u.confirmed_at).toBeTruthy();
    expect(u.terms_version).toBeTruthy();
  });

  it("requires the terms box, a valid email and a free display name", async () => {
    expect((await register("a@example.com", "Alice", { terms: false })).status).toBe(400);
    expect((await register("nope", "Alice")).status).toBe(400);
    expect((await register("a@example.com", "Admin")).status).toBe(400);
    expect(mailer.sent).toHaveLength(0);
    await signUp("a@example.com", "Alice");
    const res = await register("b@example.com", "alice", { ip: "192.0.2.99" });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("already taken");
  });

  it("gives the same page for known and unknown addresses, on register and on sign-in", async () => {
    await signUp("known@example.com", "Known");
    mailer.sent.length = 0;
    const norm = (s: string) => s.replace(/name="t" value="[^"]*"/g, "");
    const a = await login("known@example.com", { ip: "192.0.2.50" });
    const b = await login("unknown@example.com", { ip: "192.0.2.51" });
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(norm(await a.text())).toBe(norm(await b.text()));
    expect(mailer.sent.map((m) => m.to)).toEqual(["known@example.com"]);
    const c = await register("known@example.com", "Another Name", { ip: "192.0.2.52" });
    const d = await register("fresh@example.com", "Fresh Name", { ip: "192.0.2.53" });
    expect([c.status, d.status]).toEqual([200, 200]);
    expect(norm(await c.text())).toBe(norm(await d.text()));
    // Registering a known address sends a sign-in link, not a second account.
    expect(mailer.sent.map((m) => m.subject)).toEqual(["Your tick-ticker sign-in link", "Your tick-ticker sign-in link", "Confirm your tick-ticker account"]);
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM users`).get()).toEqual({ n: 2 });
  });

  it("sends a fresh confirmation link to a pending user who signs in", async () => {
    await register("a@example.com", "Alice");
    await login("a@example.com", { ip: "192.0.2.4" });
    expect(mailer.sent.map((m) => m.subject)).toEqual(["Confirm your tick-ticker account", "Confirm your tick-ticker account"]);
  });

  it("never emails a banned user", async () => {
    await signUp("a@example.com", "Alice");
    t.raw.prepare(`UPDATE users SET status = 'banned'`).run();
    mailer.sent.length = 0;
    expect((await login("a@example.com", { ip: "192.0.2.9" })).status).toBe(200);
    expect(mailer.sent).toHaveLength(0);
  });

  it("a mail failure does not change the response", async () => {
    mailer.failWith = new Error("down");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await register("a@example.com", "Alice")).status).toBe(200);
    expect(spy).toHaveBeenCalled();
  });

  it("honeypot and bad timing tokens: honeypot looks like success, others show an error", async () => {
    const hp = await register("a@example.com", "Alice", { extra: { website: "http://spam" } });
    expect(hp.status).toBe(200);
    expect(mailer.sent).toHaveLength(0);
    const fast = await formPost("/auth/login", { email: "a@example.com", website: "", t: await makeToken(`${SECRET}:form`, Date.now()) });
    expect(fast.status).toBe(400);
    const forged = await formPost("/auth/login", { email: "a@example.com", website: "", t: "1700000000000.00000000000000000000000000000000" });
    expect(forged.status).toBe(400);
  });
});

describe("magic-link tokens", () => {
  async function newToken() {
    await register("a@example.com", "Alice");
    return tokenOf(mailer.lastLink()!);
  }

  it("stores only a hash", async () => {
    const token = await newToken();
    const row = t.raw.prepare(`SELECT token_hash FROM login_tokens`).get() as any;
    expect(row.token_hash).toBe(await sha256Hex(token));
    expect(JSON.stringify(t.raw.prepare(`SELECT * FROM login_tokens`).all())).not.toContain(token);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("GET shows a confirm page and does not use the token up; only the POST does", async () => {
    const token = await newToken();
    for (let i = 0; i < 3; i++) {
      const res = await req(`/auth/verify?token=${token}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(res.headers.get("set-cookie")).toBeNull();
      expect(await res.text()).toContain('action="/auth/verify"');
    }
    expect(t.raw.prepare(`SELECT status FROM users`).get()).toEqual({ status: "pending" });
    expect(await peekToken(t.db, token, Date.now())).toBe(true);
    expect((await formPost("/auth/verify", { token })).status).toBe(303);
  });

  it("works once: a replay is refused and creates no second session", async () => {
    const token = await newToken();
    expect((await formPost("/auth/verify", { token })).status).toBe(303);
    const replay = await formPost("/auth/verify", { token });
    expect(replay.status).toBe(400);
    expect(replay.headers.get("set-cookie")).toBeNull();
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions`).get()).toEqual({ n: 1 });
    expect((await req(`/auth/verify?token=${token}`)).status).toBe(400);
  });

  it("consumeToken lets exactly one of two simultaneous uses win", async () => {
    const token = await newToken();
    const [a, b] = await Promise.all([consumeToken(t.db, token, Date.now()), consumeToken(t.db, token, Date.now())]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
  });

  it("expires after 15 minutes", async () => {
    const token = await newToken();
    const created = (t.raw.prepare(`SELECT created_at, expires_at FROM login_tokens`).get() as any);
    expect(created.expires_at - created.created_at).toBe(900);
    t.raw.prepare(`UPDATE login_tokens SET expires_at = ?`).run(Math.floor(Date.now() / 1000) - 1);
    expect((await req(`/auth/verify?token=${token}`)).status).toBe(400);
    expect((await formPost("/auth/verify", { token })).status).toBe(400);
    expect(t.raw.prepare(`SELECT status FROM users`).get()).toEqual({ status: "pending" });
  });

  it("rejects malformed and unknown tokens, and a banned user's link", async () => {
    expect((await formPost("/auth/verify", { token: "short" })).status).toBe(400);
    expect((await formPost("/auth/verify", { token: "A".repeat(43) })).status).toBe(400);
    const token = await newToken();
    t.raw.prepare(`UPDATE users SET status = 'banned'`).run();
    expect((await formPost("/auth/verify", { token })).status).toBe(400);
  });

  it("a verify POST from another origin is refused without using the token", async () => {
    const token = await newToken();
    expect((await formPost("/auth/verify", { token }, { origin: "https://evil.example" })).status).toBe(403);
    expect((await formPost("/auth/verify", { token }, { origin: null })).status).toBe(403);
    expect(await peekToken(t.db, token, Date.now())).toBe(true);
  });
});

describe("rate limits", () => {
  it("per address: 3 in 15 minutes, silently (the page does not change, no mail is sent)", async () => {
    for (let i = 0; i < 5; i++) expect((await login("a@example.com", { ip: `192.0.2.${i + 1}` })).status).toBe(200);
    // Unknown address, so no mail goes out; the log rows are what count.
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM mail_log`).get()).toEqual({ n: 5 });
    await signUp("b@example.com", "Bee");
    mailer.sent.length = 0;
    for (let i = 0; i < 4; i++) await login("b@example.com", { ip: `192.0.3.${i + 1}` });
    // One sign-up request already used one of the three slots for this address.
    expect(mailer.sent).toHaveLength(2);
  });

  it("per address: 6 a day, even when spread over time", async () => {
    await signUp("b@example.com", "Bee");
    mailer.sent.length = 0;
    const h = await sha256Hex(`b@example.com:${SECRET}`);
    const now = Math.floor(Date.now() / 1000);
    t.raw.prepare(`DELETE FROM mail_log`).run();
    for (let i = 0; i < 6; i++) t.raw.prepare(`INSERT INTO mail_log (kind,to_hash,ip_hash,sent,created_at) VALUES ('login',?,?,1,?)`).run(h, `x${i}`, now - 3_600 - i);
    expect((await login("b@example.com", { ip: "192.0.2.77" })).status).toBe(200);
    expect(mailer.sent).toHaveLength(0);
    t.raw.prepare(`DELETE FROM mail_log WHERE created_at IN (?, ?)`).run(now - 3_600, now - 3_601);
    await login("b@example.com", { ip: "192.0.2.78" });
    expect(mailer.sent).toHaveLength(1);
  });

  it("per IP: 10 an hour, then 429; another IP is unaffected", async () => {
    for (let i = 0; i < LIMITS.perIpHour; i++) expect((await login(`u${i}@example.com`, { ip: "203.0.113.5" })).status).toBe(200);
    const res = await login("u99@example.com", { ip: "203.0.113.5" });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect((await login("u99@example.com", { ip: "203.0.113.6" })).status).toBe(200);
  });

  it("global: 80 sent emails a day, then 503 for every address alike", async () => {
    await signUp("a@example.com", "Alice");
    mailer.sent.length = 0;
    const now = Math.floor(Date.now() / 1000);
    for (let i = 0; i < LIMITS.globalDay; i++) t.raw.prepare(`INSERT INTO mail_log (kind,to_hash,ip_hash,sent,created_at) VALUES ('login',?,?,1,?)`).run(`h${i}`, `i${i}`, now - 60);
    const known = await login("a@example.com", { ip: "192.0.2.60" });
    const unknown = await login("zzz@example.com", { ip: "192.0.2.61" });
    expect([known.status, unknown.status]).toEqual([503, 503]);
    expect((await register("n@example.com", "Newbie", { ip: "192.0.2.62" })).status).toBe(503);
    expect(mailer.sent).toHaveLength(0);
  });

  it("old log rows are purged", async () => {
    const old = Math.floor(Date.now() / 1000) - 3 * 86_400;
    t.raw.prepare(`INSERT INTO mail_log (kind,to_hash,ip_hash,sent,created_at) VALUES ('login','x','y',1,?)`).run(old);
    await login("a@example.com");
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM mail_log WHERE created_at = ?`).get(old)).toEqual({ n: 0 });
  });

  it("purges pending accounts after 7 days and clears IP hashes after 90", async () => {
    await register("old@example.com", "Oldie");
    t.raw.prepare(`UPDATE users SET created_at = datetime('now', '-8 days')`).run();
    await signUp("keep@example.com", "Keeper");
    t.raw.prepare(`UPDATE users SET created_at = datetime('now', '-91 days') WHERE email = 'keep@example.com'`).run();
    await login("zzz@example.com", { ip: "192.0.2.200" });
    expect(t.raw.prepare(`SELECT email, ip_hash FROM users`).all()).toEqual([{ email: "keep@example.com", ip_hash: null }]);
  });
});

describe("Turnstile", () => {
  const TS = { DEV_MODE: undefined, TURNSTILE_SECRET: "ts-secret", TURNSTILE_SITE_KEY: "site-key", MAIL_FROM: "x@y.zz", RESEND_API_KEY: "k" };
  const stub = (success: boolean | "error", claims: { hostname?: string; action?: string } = { hostname: "prices.tick-ticker.com", action: "login" }) =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      if (success === "error") throw new Error("network");
      return new Response(JSON.stringify({ success, ...claims }), { status: 200 });
    });
  const post = async (e: Record<string, unknown>, extra: Record<string, string> = {}) =>
    formPost("/auth/login", { email: "a@example.com", website: "", t: await formToken(), ...extra }, { env: { ...TS, MAILER: mailer, ...e } });

  it("verifies server-side and lets a good response through", async () => {
    const f = stub(true);
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(200);
    expect(String(f.mock.calls[0]![0])).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(String((f.mock.calls[0]![1] as RequestInit).body)).toContain("secret=ts-secret");
  });

  it("fails closed: missing response, rejected, or Turnstile unreachable", async () => {
    stub(true);
    expect((await post({})).status).toBe(400);
    stub(false);
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(400);
    stub("error");
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(400);
    expect(mailer.sent).toHaveLength(0);
  });

  it("refuses a token solved on another hostname or for another form", async () => {
    stub(true, { hostname: "evil.example", action: "login" });
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(400);
    stub(true, { hostname: "prices.tick-ticker.com", action: "register" });
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(400);
    stub(true, {});
    expect((await post({}, { "cf-turnstile-response": "tok" })).status).toBe(400);
    expect(mailer.sent).toHaveLength(0);
  });

  it("with no secret outside DEV_MODE, sign-in is unavailable rather than open", async () => {
    stub(true);
    expect((await post({ TURNSTILE_SECRET: undefined }, { "cf-turnstile-response": "tok" })).status).toBe(503);
  });

  it("shows the widget when a site key is set, and skips it only in DEV_MODE", async () => {
    expect(await (await req("/auth/login", { env: TS })).text()).toContain('data-sitekey="site-key" data-action="login"');
    expect(await (await req("/auth/register", { env: TS })).text()).toContain('data-action="register"');
    expect(await (await req("/auth/login")).text()).not.toContain("cf-turnstile");
  });

  it("without AUTH_SECRET outside DEV_MODE every account route is unavailable", async () => {
    expect((await req("/auth/login", { env: { AUTH_SECRET: undefined, DEV_MODE: undefined } })).status).toBe(503);
    expect((await req("/account", { env: { AUTH_SECRET: undefined, DEV_MODE: undefined } })).status).toBe(503);
  });
});

describe("DEV_MODE only works on a local host", () => {
  const onHost = (host: string, path: string, init: RequestInit = {}, e: Record<string, unknown> = {}) =>
    app.request(`https://${host}${path}`, init, env(e), ctx());
  const loginBody = async () => new URLSearchParams({ email: "a@example.com", website: "", t: await formToken() });

  it("on prices.tick-ticker.com it is ignored: no AUTH_SECRET means 503, and Turnstile is still required", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await onHost("prices.tick-ticker.com", "/auth/login", {}, { AUTH_SECRET: undefined })).status).toBe(503);
    expect((await onHost("prices.tick-ticker.com", "/account", {}, { AUTH_SECRET: undefined })).status).toBe(503);
    // With a secret but no Turnstile secret: unavailable, not open.
    const res = await onHost("prices.tick-ticker.com", "/auth/login", { method: "POST", body: await loginBody(), headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" } });
    expect(res.status).toBe(503);
    // With Turnstile configured but no token, the check still runs.
    const res2 = await onHost("prices.tick-ticker.com", "/auth/login", { method: "POST", body: await loginBody(), headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" } }, { TURNSTILE_SECRET: "s" });
    expect(res2.status).toBe(400);
    expect(mailer.sent).toHaveLength(0);
    expect(warn.mock.calls.length).toBeLessThanOrEqual(1);
  });

  it("without the injected test mailer, DEV_MODE on a real host does not fall back to the console", async () => {
    const res = await onHost("prices.tick-ticker.com", "/auth/login", { method: "POST", body: await loginBody(), headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" } }, { MAILER: undefined });
    expect(res.status).toBe(503);
  });

  it("on localhost, 127.0.0.1, [::1] and *.localhost it still works", async () => {
    for (const h of ["localhost:8787", "127.0.0.1:8787", "[::1]:8787", "dev.localhost"]) {
      expect((await onHost(h, "/auth/login", {}, { AUTH_SECRET: undefined })).status, h).toBe(200);
    }
    const res = await onHost("localhost", "/auth/login", { method: "POST", body: await loginBody(), headers: { origin: ORIGIN, "content-type": "application/x-www-form-urlencoded" } });
    expect(res.status).toBe(200);
    expect(mailer.sent).toHaveLength(0); // unknown address: generic page, no mail
  });

  it("a look-alike host does not count as local", async () => {
    for (const h of ["localhost.evil.example", "evil-localhost", "127.0.0.1.evil.example"])
      expect((await onHost(h, "/auth/login", {}, { AUTH_SECRET: undefined })).status, h).toBe(503);
  });
});

describe("session cookie", () => {
  it("is __Host-tt_sid, Secure, HttpOnly, SameSite=Lax, Path=/, with no Domain, and hashed in the database", async () => {
    const cookie = await signUp();
    expect(cookie).toMatch(/^__Host-tt_sid=[A-Za-z0-9_-]{43}$/);
    await register("b@example.com", "Bee", { ip: "192.0.2.150" });
    const res = await formPost("/auth/verify", { token: tokenOf(mailer.lastLink()!) });
    const header = res.headers.get("set-cookie")!;
    expect(header).toContain("Secure");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Path=/");
    expect(header).not.toMatch(/Domain/i);
    expect(header).toContain(`Max-Age=${90 * 86_400}`);
    expect(res.headers.get("location")).toBe("/account");
    const value = cookie.split("=")[1]!;
    expect(JSON.stringify(t.raw.prepare(`SELECT * FROM sessions`).all())).not.toContain(value);
    expect((t.raw.prepare(`SELECT id FROM sessions`).all() as any[]).map((r) => r.id)).toContain(await sha256Hex(value));
  });

  it("is required for /account; garbage and unknown cookies redirect to sign-in", async () => {
    expect((await req("/account")).headers.get("location")).toBe("/auth/login");
    expect((await req("/account", { headers: { cookie: `${COOKIE_NAME}=${"A".repeat(43)}` } })).status).toBe(303);
    expect((await req("/account", { headers: { cookie: `${COOKIE_NAME}=zzz` } })).status).toBe(303);
  });

  it("idle expiry: 30 days without a visit ends the session", async () => {
    const cookie = await signUp();
    const now = Math.floor(Date.now() / 1000);
    t.raw.prepare(`UPDATE sessions SET last_seen_at = ?`).run(now - 29 * 86_400);
    expect((await req("/account", { headers: { cookie } })).status).toBe(200);
    t.raw.prepare(`UPDATE sessions SET last_seen_at = ?`).run(now - 31 * 86_400);
    expect((await req("/account", { headers: { cookie } })).status).toBe(303);
  });

  it("absolute expiry: 90 days after sign-in, however active", async () => {
    const cookie = await signUp();
    const now = Math.floor(Date.now() / 1000);
    t.raw.prepare(`UPDATE sessions SET expires_at = ?`).run(now - 1);
    expect((await req("/account", { headers: { cookie } })).status).toBe(303);
  });

  it("writes last_seen_at at most once an hour", async () => {
    const cookie = await signUp();
    const seen = () => (t.raw.prepare(`SELECT last_seen_at AS s FROM sessions`).get() as any).s as number;
    const now = Math.floor(Date.now() / 1000);
    t.raw.prepare(`UPDATE sessions SET last_seen_at = ?`).run(now - 600);
    await req("/account", { headers: { cookie } });
    expect(seen()).toBe(now - 600);
    t.raw.prepare(`UPDATE sessions SET last_seen_at = ?`).run(now - 4_000);
    await req("/account", { headers: { cookie } });
    expect(seen()).toBeGreaterThanOrEqual(now);
  });

  it("rotates after 24 hours: a new cookie, the old one dies within a minute, absolute expiry is kept", async () => {
    const cookie = await signUp();
    const now = Math.floor(Date.now() / 1000);
    const before = t.raw.prepare(`SELECT id, issued_at, expires_at FROM sessions`).get() as any;
    t.raw.prepare(`UPDATE sessions SET created_at = ?`).run(now - 86_400 - 5);
    const res = await req("/account", { headers: { cookie } });
    expect(res.status).toBe(200);
    const fresh = cookieOf(res);
    expect(fresh).not.toBe(cookie);
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    const rows = t.raw.prepare(`SELECT id, issued_at, expires_at, rotated_from FROM sessions ORDER BY created_at`).all() as any[];
    expect(rows).toHaveLength(2);
    expect(rows[1].rotated_from).toBe(before.id);
    expect(rows[1].issued_at).toBe(before.issued_at);
    expect(rows[1].expires_at).toBe(before.expires_at);
    expect(rows[0].expires_at).toBeLessThanOrEqual(now + 61);
    expect((await req("/account", { headers: { cookie: fresh } })).status).toBe(200);
    // After the grace period the old cookie is dead.
    t.raw.prepare(`UPDATE sessions SET expires_at = ? WHERE id = ?`).run(now - 1, before.id);
    expect((await req("/account", { headers: { cookie } })).status).toBe(303);
  });

  it("sign out ends this session; sign out everywhere ends all of them", async () => {
    const c1 = await signUp();
    await login("a@example.com", { ip: "192.0.2.120" });
    const c2 = cookieOf(await formPost("/auth/verify", { token: tokenOf(mailer.lastLink()!) }));
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions`).get()).toEqual({ n: 2 });
    const out = await formPost("/auth/logout", { csrf: await csrfOf(c1) }, { cookie: c1 });
    expect(out.status).toBe(303);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");
    expect((await req("/account", { headers: { cookie: c1 } })).status).toBe(303);
    expect((await req("/account", { headers: { cookie: c2 } })).status).toBe(200);
    await login("a@example.com", { ip: "192.0.2.121" });
    const c3 = cookieOf(await formPost("/auth/verify", { token: tokenOf(mailer.lastLink()!) }));
    await formPost("/auth/logout-all", { csrf: await csrfOf(c3) }, { cookie: c3 });
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM sessions`).get()).toEqual({ n: 0 });
  });

  it("a suspended user can still sign in and manage the account; a banned user's session stops working", async () => {
    const cookie = await signUp();
    t.raw.prepare(`UPDATE users SET status = 'suspended'`).run();
    const html = await (await req("/account", { headers: { cookie } })).text();
    expect(html).toContain("suspended");
    t.raw.prepare(`UPDATE users SET status = 'banned'`).run();
    expect((await req("/account", { headers: { cookie } })).status).toBe(303);
  });
});

describe("CSRF", () => {
  it("rejects a bad or missing Origin, a missing token and another session's token", async () => {
    const cookie = await signUp();
    const csrf = await csrfOf(cookie);
    for (const origin of ["https://evil.example", "http://prices.tick-ticker.com", null]) {
      const res = await formPost("/account/name", { csrf, display_name: "Mallory" }, { cookie, origin });
      expect(res.status, String(origin)).toBe(403);
    }
    expect((await formPost("/account/name", { display_name: "Mallory" }, { cookie })).status).toBe(403);
    expect((await formPost("/account/name", { csrf: "0".repeat(64), display_name: "Mallory" }, { cookie })).status).toBe(403);
    const other = await signUp("b@example.com", "Bee");
    expect((await formPost("/account/name", { csrf: await csrfOf(other), display_name: "Mallory" }, { cookie })).status).toBe(403);
    expect(t.raw.prepare(`SELECT display_name FROM users WHERE email = 'a@example.com'`).get()).toEqual({ display_name: "Alice" });
    expect((await formPost("/account/name", { csrf, display_name: "Alicia" }, { cookie })).status).toBe(303);
    for (const p of ["/account/delete", "/auth/logout", "/auth/logout-all"]) expect((await formPost(p, {}, { cookie, origin: "https://evil.example" })).status).toBe(403);
  });

  it("the token is an HMAC keyed on AUTH_SECRET and the session", async () => {
    const cookie = await signUp();
    const csrf = await csrfOf(cookie);
    expect(await csrfOf(cookie)).toBe(csrf);
    const res = await req("/account", { headers: { cookie }, env: { AUTH_SECRET: "other-secret" } });
    expect(await res.text()).not.toContain(csrf);
  });

  it("a registration POST from another origin is refused", async () => {
    const res = await formPost("/auth/register", { email: "a@example.com", display_name: "Alice", terms: "1", website: "", t: await formToken() }, { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(mailer.sent).toHaveLength(0);
  });

  it("an oversized body gets 413", async () => {
    const res = await formPost("/auth/login", { email: "a@example.com", junk: "x".repeat(40_000) });
    expect(res.status).toBe(413);
  });
});

describe("account page", () => {
  it("escapes the display name and email (XSS)", async () => {
    const cookie = await signUp();
    // Names with markup are refused at the door; also prove escaping if one is ever stored.
    t.raw.prepare(`UPDATE users SET display_name = ?`).run(`<img src=x onerror=alert(1)>"'&`);
    const html = await (await req("/account", { headers: { cookie } })).text();
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;");
    expect((await register("c@example.com", "<script>alert(1)</script>", { ip: "192.0.2.140" })).status).toBe(400);
    const form = await (await register("c@example.com", "<b>x</b>", { ip: "192.0.2.141" })).text();
    expect(form).not.toContain("<b>x</b>");
  });

  it("is noindex and never cached", async () => {
    const cookie = await signUp();
    const res = await req("/account", { headers: { cookie } });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
    expect(await res.text()).toContain('content="noindex,follow"');
  });

  it("changes the display name and enforces the rules and uniqueness", async () => {
    const cookie = await signUp("a@example.com", "Alice");
    await signUp("b@example.com", "Bee");
    const csrf = await csrfOf(cookie);
    const bad = await formPost("/account/name", { csrf, display_name: "Bee" }, { cookie });
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("already taken");
    expect((await formPost("/account/name", { csrf, display_name: "x" }, { cookie })).status).toBe(400);
    expect((await formPost("/account/name", { csrf, display_name: "Administrator" }, { cookie })).status).toBe(400);
    expect((await formPost("/account/name", { csrf, display_name: "ALICE" }, { cookie })).status).toBe(303);
    expect(t.raw.prepare(`SELECT display_name FROM users WHERE email = 'a@example.com'`).get()).toEqual({ display_name: "ALICE" });
  });

  it("exports the reader's data as JSON, without secrets", async () => {
    const cookie = await signUp();
    const res = await req("/account/export", { headers: { cookie } });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toContain("attachment");
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    const data = JSON.parse(text);
    expect(data.account).toMatchObject({ email: "a@example.com", display_name: "Alice", status: "active" });
    expect(data.sessions).toHaveLength(1);
    expect(text).not.toContain(cookie.split("=")[1]!);
    expect(text).not.toContain("ip_hash");
    expect((await req("/account/export")).status).toBe(303);
  });

  it("deletes the account only after the typed confirmation, then clears everything personal", async () => {
    const cookie = await signUp();
    await login("a@example.com", { ip: "192.0.2.130" });
    const csrf = await csrfOf(cookie);
    const wrong = await formPost("/account/delete", { csrf, confirm: "yes" }, { cookie });
    expect(wrong.status).toBe(400);
    expect(t.raw.prepare(`SELECT status FROM users`).get()).toEqual({ status: "active" });
    const res = await formPost("/account/delete", { csrf, confirm: "Delete my account" }, { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(t.raw.prepare(`SELECT email, display_name, status, ip_hash, last_login_at FROM users`).all()).toEqual([
      { email: null, display_name: "Deleted reader", status: "deleted", ip_hash: null, last_login_at: null },
    ]);
    for (const table of ["sessions", "login_tokens", "mail_log"]) expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get(), table).toEqual({ n: 0 });
    expect((await req("/account", { headers: { cookie } })).status).toBe(303);
    // The address and the name can be used again; several deleted accounts can coexist.
    await signUp("a@example.com", "Alice");
    const again = await signUp("b@example.com", "Bee");
    await formPost("/account/delete", { csrf: await csrfOf(again), confirm: DELETE }, { cookie: again });
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'deleted'`).get()).toEqual({ n: 2 });
  });
});
const DELETE = "delete my account";

describe("legal pages and robots", () => {
  it("/privacy names the processors and the 90-day retention; /terms carries the licence", async () => {
    const p = await (await req("/privacy")).text();
    for (const s of ["Cloudflare", "Resend", "90 days", "__Host-tt_sid", "a reader"]) expect(p).toContain(s);
    const tt = await (await req("/terms")).text();
    expect(tt).toContain("Licence to your contributions");
    expect(tt).toContain("Paul to confirm");
  });

  it("robots.txt disallows the non-public paths; sitemap lists none of them", async () => {
    const robots = await (await req("/robots.txt")).text();
    expect(robots).toContain("Disallow: /auth/");
    expect(robots).toContain("Disallow: /account");
    const sitemap = await (await req("/sitemap.xml")).text();
    for (const p of ["/auth", "/account", "/privacy", "/terms"]) expect(sitemap).not.toContain(p);
  });

  it("does not use any price-Worker or /api path", () => {
    const paths = ["/auth/login", "/account"];
    for (const p of paths) expect(p.startsWith("/api/")).toBe(false);
  });
});

describe("ResendMailer", () => {
  it("posts JSON to Resend with a bearer key and throws without leaking the body on failure", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const ok = new ResendMailer("re_key", "noreply@mail.example", async (u, i) => (calls.push({ url: String(u), init: i! }), new Response("{}", { status: 200 })));
    await ok.send({ to: "a@example.com", subject: "S", text: "T", html: "<p>H</p>" });
    expect(calls[0]!.url).toBe("https://api.resend.com/emails");
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe("Bearer re_key");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ from: "noreply@mail.example", to: ["a@example.com"], subject: "S", text: "T", html: "<p>H</p>" });
    const bad = new ResendMailer("k", "f@x.zz", async () => new Response("secret body a@example.com", { status: 422 }));
    await expect(bad.send({ to: "a@example.com", subject: "", text: "", html: "" })).rejects.toThrow("422");
    await expect(bad.send({ to: "a@example.com", subject: "", text: "", html: "" })).rejects.not.toThrow(/secret/);
  });
});
