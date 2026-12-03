import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { parsePrice as sharedParsePrice } from "@baromontres/shared/parse-price";
import { createRegistryApp } from "../src/app.ts";
import { resetAccessCache } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { makeToken } from "../src/contact.ts";
import { FakeMailer } from "../src/mail/index.ts";
import { parsePrice as pricesParsePrice } from "../../prices/src/parse.ts";
import { cleanSeenOn, cleanSourceUrl, purgeReferencePage, validatePrice, emptyValues, type PriceFormValues } from "../src/ugc/prices.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { seedPrices } from "./price-seed.ts";

const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "test-secret";
const ADMIN_SECRET = "admin-secret";
const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-1";
const REF = "omega/310-30-42-50-01-001";
const app = createRegistryApp();

let t: TestD1;
let mailer: FakeMailer;
let pending: Promise<unknown>[];
let ipCounter: number;
let pair: CryptoKeyPair;

const b64u = (b: ArrayBuffer | string) => {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
async function jwt() {
  const now = Math.floor(Date.now() / 1000);
  const h = b64u(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }));
  const p = b64u(JSON.stringify({ aud: [AUD], iss: `https://${TEAM}`, exp: now + 300, iat: now, email: "paul@example.com" }));
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64u(sig)}`;
}

beforeAll(async () => {
  pair = (await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
});

const ctx = () => ({ waitUntil: (p: Promise<unknown>) => void pending.push(p), passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;
const env = (extra: Record<string, unknown> = {}) => ({
  DB: t.db, PUBLIC_ORIGIN: ORIGIN, UGC_ENABLED: "1", PRICES_PUBLIC: "1", AUTH_SECRET: SECRET, DEV_MODE: "1", MAILER: mailer,
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_SECRET, ...extra,
});

/** The money formatter uses a no-break space ("CHF\u00a08,765"); tests read it as a plain space. */
function plainText(res: Response): Response {
  const text = res.text.bind(res);
  res.text = async () => (await text()).replace(/\u00a0/g, " ");
  return res;
}

async function req(path: string, init: RequestInit & { env?: Record<string, unknown>; ip?: string } = {}) {
  const { env: e, ip, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("cf-connecting-ip", ip ?? "198.51.100.1");
  const res = await app.request(path, { ...rest, headers }, env(e), ctx());
  await Promise.all(pending.splice(0));
  return plainText(res);
}
const formPost = (path: string, fields: Record<string, string>, o: { origin?: string | null; cookie?: string; env?: Record<string, unknown> } = {}) => {
  const headers: Record<string, string> = { "content-type": "application/x-www-form-urlencoded" };
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (o.cookie) headers.cookie = o.cookie;
  return req(path, { method: "POST", body: new URLSearchParams(fields), headers, env: o.env });
};
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;

/** Sign a reader up through the real flow and return their cookie. */
async function signUp(email = "a@example.com", name = "Alice") {
  const tok = await makeToken(`${SECRET}:form`, Date.now() - 30_000);
  await formPost("/auth/register", { email, display_name: name, terms: "1", website: "", t: tok });
  const token = new URL(mailer.lastLink()!).searchParams.get("token")!;
  const res = await formPost("/auth/verify", { token });
  expect(res.status).toBe(303);
  // An account older than a day, so the new-account limits (2 prices a day) do not apply here.
  t.raw.exec(`UPDATE users SET created_at = datetime('now', '-3 days')`);
  return cookieOf(res);
}
const csrfOf = async (cookie: string) => /name="csrf" value="([0-9a-f]+)"/.exec(await (await req("/account", { headers: { cookie } })).text())![1]!;

const today = () => new Date().toISOString().slice(0, 10);
const goodFields = (over: Record<string, string> = {}): Record<string, string> => ({
  brand: "Omega", reference: "310.30.42.50.01.001", model: "Speedmaster Moonwatch", amount: "8,765", currency: "CHF", market: "CH",
  source_url: "https://www.example-boutique.com/omega/speedmaster", source_text: "", seen_on: today(), website: "", ...over,
});
async function submit(cookie: string, over: Record<string, string> = {}, o: { token?: string } = {}) {
  return formPost(
    "/contribute/price",
    { ...goodFields(over), csrf: await csrfOf(cookie), t: o.token ?? (await makeToken(`${SECRET}:form`, Date.now() - 30_000)) },
    { cookie },
  );
}

const adminGet = async (path: string) => plainText(await app.request(path, { headers: { "Cf-Access-Jwt-Assertion": await jwt() } }, env(), ctx()));
async function adminPost(path: string, fields: Record<string, string> = {}) {
  return app.request(
    path,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "Cf-Access-Jwt-Assertion": await jwt(), Origin: ORIGIN },
      body: new URLSearchParams({ csrf: await csrfToken(ADMIN_SECRET, "paul@example.com"), ...fields }),
    },
    env(),
    ctx(),
  );
}
const rows = () => t.raw.prepare(`SELECT * FROM user_prices ORDER BY id`).all() as Record<string, any>[];
const logRows = () => t.raw.prepare(`SELECT * FROM moderation_log ORDER BY id`).all() as Record<string, any>[];
const refPage = async (cookie?: string) => (await req(`/prices/${REF}`, cookie ? { headers: { cookie } } : {})).text();

beforeEach(async () => {
  resetAccessCache();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ keys: [{ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] }))));
  t = createTestD1();
  seedPrices(t);
  mailer = new FakeMailer();
  pending = [];
  ipCounter = 0;
});
afterEach(() => vi.unstubAllGlobals());

describe("parsePrice move", () => {
  it("is one implementation, re-exported from the prices app", () => {
    expect(pricesParsePrice).toBe(sharedParsePrice);
    expect(sharedParsePrice("CHF 9’900.–")).toMatchObject({ kind: "price", amountMinor: 990000, currency: "CHF" });
    expect(sharedParsePrice("8,765", "EUR")).toMatchObject({ amountMinor: 876500, currency: "EUR" });
  });
});

describe("validation", () => {
  const v = (over: Partial<PriceFormValues> = {}) => validatePrice({ ...emptyValues(), brand: "Omega", reference: "X1", model: "M", amount: "1,000", currency: "CHF", source_url: "https://shop.example.org/x", seen_on: today(), ...over }, Date.now());
  const errs = (over: Partial<PriceFormValues>) => {
    const r = v(over);
    return r.ok ? [] : r.errors;
  };

  it("accepts a good report and parses the amount to minor units", () => {
    const r = v();
    expect(r.ok && r.clean.amount_minor).toBe(100000);
  });
  it("requires brand, reference, model", () => {
    for (const f of ["brand", "reference", "model"] as const) expect(errs({ [f]: "" }).join(" ")).toContain(f);
    expect(errs({ brand: "x".repeat(101) })).toHaveLength(1);
  });
  it("amount: a number, 1 to 10,000,000, agreeing with the currency", () => {
    expect(errs({ amount: "" })).toHaveLength(1);
    expect(errs({ amount: "cheap" })).toHaveLength(1);
    expect(errs({ amount: "Price on request" })).toHaveLength(1);
    expect(errs({ amount: "0.50" })).toHaveLength(1);
    expect(errs({ amount: "10,000,001" })).toHaveLength(1);
    expect(errs({ amount: "10,000,000" })).toHaveLength(0);
    expect(errs({ amount: "€5,000" })).toHaveLength(1);
    expect(errs({ amount: "CHF 5,000" })).toHaveLength(0);
    expect(errs({ currency: "JPY" })).toHaveLength(1);
  });
  it("market is optional but limited to CH, FR, UK, US", () => {
    expect(errs({ market: "" })).toHaveLength(0);
    expect(errs({ market: "UK" })).toHaveLength(0);
    expect(errs({ market: "DE" })).toHaveLength(1);
  });
  it("needs a source: link and/or description, description at most 300 characters", () => {
    expect(errs({ source_url: "", source_text: "" })).toHaveLength(1);
    expect(errs({ source_url: "", source_text: "Boutique in Zurich" })).toHaveLength(0);
    expect(errs({ source_url: "", source_text: "x".repeat(301) })).toHaveLength(1);
  });
  it("date seen: valid, not future, at most 2 years old", () => {
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    expect(errs({ seen_on: today() })).toHaveLength(0);
    expect(errs({ seen_on: day(1) })).toHaveLength(1);
    expect(errs({ seen_on: day(-365) })).toHaveLength(0);
    expect(errs({ seen_on: day(-740) })).toHaveLength(1);
    expect(errs({ seen_on: "2026-02-30" })).toHaveLength(1);
    expect(errs({ seen_on: "" })).toHaveLength(1);
    expect(cleanSeenOn("2026-12-01", Date.UTC(2028, 11, 2))).toBeNull();
    expect(cleanSeenOn("2026-12-02", Date.UTC(2028, 11, 2))).toBe("2026-12-02");
  });
  it("source URL: public https only", () => {
    const ok = ["https://www.example.com/a?b=1", "https://watches.example.co.uk/x", "https://xn--bcher-kva.com/x"];
    const bad = [
      "http://example.com/x", "ftp://example.com", "javascript:alert(1)", "https://localhost/x", "https://foo.localhost/x",
      "https://127.0.0.1/x", "https://192.168.1.5/x", "https://2130706433/", "https://0x7f000001/", "https://[::1]/x",
      "https://user:pw@example.com/x", "https://intranet/x", "https://printer.local/x", "https://app.internal/x",
      "https://example.com/" + "a".repeat(500), "https://example.com/a b", "https://example.com/<script>", "",
    ];
    for (const u of ok) expect(cleanSourceUrl(u), u).not.toBeNull();
    for (const u of bad) expect(cleanSourceUrl(u), u).toBeNull();
  });
});

describe("the form and its guards", () => {
  it("is 404 when UGC_ENABLED is not 1", async () => {
    const cookie = await signUp();
    for (const e of [{ UGC_ENABLED: "0" }, { UGC_ENABLED: undefined }]) {
      expect((await req("/contribute/price", { env: e, headers: { cookie } })).status).toBe(404);
      expect((await formPost("/contribute/price", {}, { env: e, cookie })).status).toBe(404);
      expect((await formPost("/account/prices/1/withdraw", {}, { env: e, cookie })).status).toBe(404);
      expect((await req("/contribute/price/thanks", { env: e, headers: { cookie } })).status).toBe(404);
    }
    expect(await (await req(`/prices/${REF}`, { env: { UGC_ENABLED: "0" } })).text()).not.toContain("Reported by readers");
  });

  it("needs a signed-in reader", async () => {
    const res = await req("/contribute/price");
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/login");
    const post = await formPost("/contribute/price", { ...goodFields(), csrf: "x", t: "y" });
    expect(post.status).toBe(303);
    expect(rows()).toHaveLength(0);
  });

  it("shows a no-store, noindex form, prefilled from ?ref=", async () => {
    const cookie = await signUp();
    const res = await req(`/contribute/price?ref=${REF}`, { headers: { cookie } });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain('<meta name="robots" content="noindex,follow">');
    expect(html).toContain('value="Omega"');
    expect(html).toContain('value="310.30.42.50.01.001"');
    expect(html).toContain('<option value="Rolex">');
    expect(html).toContain('name="website"');
  });

  it("refuses a wrong Origin, a missing Origin and a bad or missing CSRF token", async () => {
    const cookie = await signUp();
    const csrf = await csrfOf(cookie);
    const tok = await makeToken(`${SECRET}:form`, Date.now() - 30_000);
    const f = { ...goodFields(), csrf, t: tok };
    expect((await formPost("/contribute/price", f, { cookie, origin: "https://evil.example" })).status).toBe(403);
    expect((await formPost("/contribute/price", f, { cookie, origin: null })).status).toBe(403);
    expect((await formPost("/contribute/price", { ...f, csrf: "0".repeat(64) }, { cookie })).status).toBe(403);
    expect((await formPost("/contribute/price", { ...f, csrf: "" }, { cookie })).status).toBe(403);
    expect(rows()).toHaveLength(0);
    expect((await formPost("/contribute/price", f, { cookie })).status).toBe(303);
    expect(rows()).toHaveLength(1);
  });

  it("stores a pending row, matches the registry, and ends on Pending review (PRG)", async () => {
    const cookie = await signUp();
    const res = await submit(cookie, { reference: "310-30-42-50-01-001" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/contribute/price/thanks");
    const [r] = rows();
    expect(r).toMatchObject({ status: "pending", brand_id: 1, reference_id: 1, amount_minor: 876500, currency: "CHF", market: "CH", seen_on: today() });
    expect(r!.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(r!.ip_hash).not.toContain("198.51.100.1");
    const thanks = await req("/contribute/price/thanks", { headers: { cookie } });
    expect(await thanks.text()).toContain("Pending review");
  });

  it("keeps unknown brands and references as free text, unmatched", async () => {
    const cookie = await signUp();
    await submit(cookie, { brand: "Obscure Atelier", reference: "ZZ-1" });
    await submit(cookie, { brand: "omega", reference: "NOPE" });
    expect(rows().map((r) => [r.brand_id, r.reference_id, r.brand_text, r.reference_text])).toEqual([
      [null, null, "Obscure Atelier", "ZZ-1"],
      [1, null, "omega", "NOPE"],
    ]);
  });

  it("re-renders with errors and keeps what was typed; stores nothing", async () => {
    const cookie = await signUp();
    const res = await submit(cookie, { amount: "free", source_url: "http://127.0.0.1/x", brand: "Omega" });
    expect(res.status).toBe(400);
    const html = await res.text();
    expect(html).toContain("Please enter the price as a number");
    expect(html).toContain("public https address");
    expect(html).toContain('value="Omega"');
    expect(rows()).toHaveLength(0);
  });

  it("honeypot and too-fast posts get the normal redirect but store nothing", async () => {
    const cookie = await signUp();
    expect((await submit(cookie, { website: "http://spam.example" })).headers.get("location")).toBe("/contribute/price/thanks");
    expect((await submit(cookie, {}, { token: await makeToken(`${SECRET}:form`, Date.now()) })).headers.get("location")).toBe("/contribute/price/thanks");
    expect((await submit(cookie, {}, { token: "garbage" })).headers.get("location")).toBe("/contribute/price/thanks");
    expect(rows()).toHaveLength(0);
  });

  it("an expired timing token asks the reader to resend", async () => {
    const cookie = await signUp();
    const res = await submit(cookie, {}, { token: await makeToken(`${SECRET}:form`, Date.now() - 25 * 3_600_000) });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("timed out");
  });

  it("caps pending reports per reader", async () => {
    const cookie = await signUp();
    // (The daily limit would stop the form at 5, so the 20 waiting reports are inserted directly.)
    for (let i = 0; i < 20; i++)
      t.raw.exec(`INSERT INTO user_prices (user_id, brand_text, reference_text, model_text, amount_minor, currency, source_text, seen_on, created_at) VALUES (1, 'Omega', 'x', 'y', 100000, 'CHF', 'shop', '2026-01-01', datetime('now', '-3 days'))`);
    expect((await submit(cookie)).status).toBe(429);
    expect(rows()).toHaveLength(20);
  });

  it("suspended readers cannot post", async () => {
    const cookie = await signUp();
    t.raw.exec(`UPDATE users SET status = 'suspended'`);
    expect((await req("/contribute/price", { headers: { cookie } })).status).toBe(403);
    expect((await submit(cookie)).status).toBe(403);
    expect(rows()).toHaveLength(0);
  });

  it("an oversized body is refused", async () => {
    const cookie = await signUp();
    const res = await req("/contribute/price", { method: "POST", headers: { cookie, origin: ORIGIN, "content-type": "application/x-www-form-urlencoded", "content-length": "99999" }, body: "x=1" });
    expect(res.status).toBe(413);
  });
});

describe("moderation and display", () => {
  it("pending and rejected prices are never rendered; approval makes them appear, with escaping", async () => {
    const cookie = await signUp("a@example.com", "Alice");
    await submit(cookie, { source_text: `<img src=x onerror=alert(1)>`, source_url: "https://shop.example.org/a?x=1&y=<2>" .replace("<2>", "2") });
    expect(await refPage()).not.toContain("8,765");
    expect(await refPage()).toContain("Reported by readers");
    expect(await refPage()).toContain("No reader reports yet");

    // Queue and detail pages: escaped.
    const queue = await (await adminGet("/admin/prices")).text();
    expect(queue).toContain("Alice");
    const detail = await (await adminGet("/admin/prices/1")).text();
    expect(detail).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(detail).not.toContain("<img src=x");

    expect((await adminPost("/admin/prices/1/approve")).status).toBe(303);
    const html = await refPage();
    expect(html).toContain("CHF 8,765");
    expect(html).toContain("Alice");
    expect(html).toContain(`rel="nofollow ugc noopener"`);
    expect(html).toContain(">shop.example.org</a>");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("not captured or verified by tick-ticker");
    expect(html).toContain(`/contribute/price?ref=${REF}`);
  });

  it("XSS in the display name and brand text is escaped everywhere", async () => {
    t.raw.exec(`INSERT INTO users (id, email, display_name, status) VALUES (9, 'x@example.com', '<b>Evil</b>', 'active')`);
    t.raw.exec(`INSERT INTO user_prices (user_id, brand_id, brand_text, reference_id, reference_text, model_text, amount_minor, currency, source_text, seen_on, status)
                VALUES (9, 1, '<script>alert(1)</script>', 1, 'r', 'm', 100000, 'CHF', 's', '${today()}', 'approved')`);
    const html = await refPage();
    expect(html).toContain("&lt;b&gt;Evil&lt;/b&gt;");
    expect(html).not.toContain("<b>Evil");
    const detail = await (await adminGet("/admin/prices/1")).text();
    expect(detail).not.toContain("<script>alert(1)</script>");
  });

  it("the reference page is byte-identical with and without a session cookie", async () => {
    const cookie = await signUp();
    await submit(cookie);
    await adminPost("/admin/prices/1/approve");
    const anon = await refPage();
    expect(anon).toContain("CHF 8,765");
    expect(await refPage(cookie)).toBe(anon);
    expect(await refPage("__Host-tt_sid=" + "A".repeat(43))).toBe(anon);
    // The same holds in the response headers: nothing per-user, and cacheable.
    const res = await req(`/prices/${REF}`, { headers: { cookie } });
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(res.headers.get("cache-control")).toContain("public");
  });

  it("approval, rejection and matching are logged, and approval purges the cached reference page", async () => {
    const deleted: string[] = [];
    vi.stubGlobal("caches", { default: { match: async () => undefined, put: async () => {}, delete: async (r: Request) => void deleted.push(r.url) } });
    const cookie = await signUp();
    await submit(cookie);
    await submit(cookie, { brand: "Mystery", reference: "Q" });
    await submit(cookie, { amount: "1,111" });
    expect((await adminPost("/admin/prices/1/approve")).status).toBe(303);
    await Promise.all(pending.splice(0));
    expect(deleted).toEqual([`${ORIGIN}/prices/${REF}`]);

    // Reject needs a reason.
    expect((await adminPost("/admin/prices/3/reject", { reason: "  " })).status).toBe(400);
    expect((await adminPost("/admin/prices/3/reject", { reason: "Looks like a dealer price" })).status).toBe(303);
    // Match the unmatched one to Omega's reference, then approve it.
    expect((await adminPost("/admin/prices/2/match", { brand: "nope" })).status).toBe(400);
    expect((await adminPost("/admin/prices/2/match", { brand: "omega", reference: REF })).status).toBe(303);
    expect((await adminPost("/admin/prices/2/approve")).status).toBe(303);
    // Already decided: nothing changes.
    expect((await adminPost("/admin/prices/1/approve")).status).toBe(404);
    expect((await adminPost("/admin/prices/3/approve")).status).toBe(404);

    expect(logRows().map((l) => [l.actor_email, l.action, l.target_type, l.target_id, l.reason])).toEqual([
      ["paul@example.com", "price.approve", "user_price", "1", null],
      ["paul@example.com", "price.reject", "user_price", "3", "Looks like a dealer price"],
      ["paul@example.com", "price.match", "user_price", "2", `brand=omega reference=${REF}`],
      ["paul@example.com", "price.approve", "user_price", "2", null],
    ]);
    expect(rows().map((r) => r.status)).toEqual(["approved", "approved", "rejected"]);
    expect(rows()[2]).toMatchObject({ reject_reason: "Looks like a dealer price", moderated_by: "paul@example.com" });
  });

  it("an approved price for a reference that is not tracked stays admin-only", async () => {
    const cookie = await signUp();
    await submit(cookie, { brand: "Mystery", reference: "Q", amount: "4,321" });
    await adminPost("/admin/prices/1/approve");
    expect(await refPage()).not.toContain("4,321");
    expect(await (await adminGet("/admin/prices?status=approved")).text()).toContain("CHF 4,321");
    expect((await req("/prices/mystery/q")).status).toBe(404);
  });

  it("taking down an approved price removes it from the page", async () => {
    const cookie = await signUp();
    await submit(cookie);
    await adminPost("/admin/prices/1/approve");
    expect(await refPage()).toContain("CHF 8,765");
    await adminPost("/admin/prices/1/reject", { reason: "Withdrawn on request" });
    expect(await refPage()).not.toContain("CHF 8,765");
  });

  it("admin POSTs need Access, Origin and CSRF", async () => {
    const cookie = await signUp();
    await submit(cookie);
    const bare = await app.request("/admin/prices/1/approve", { method: "POST", headers: { Origin: ORIGIN } }, env(), ctx());
    expect(bare.status).toBe(403);
    expect((await app.request("/admin/prices", {}, env(), ctx())).status).toBe(403);
    expect(rows()[0]!.status).toBe("pending");
  });

  it("the dashboard shows the pending count and links to the queue", async () => {
    const cookie = await signUp();
    await submit(cookie);
    const html = await (await adminGet("/admin")).text();
    expect(html).toContain('href="/admin/prices"');
    expect(html).toMatch(/Reader-reported prices \(pending\)<\/a><\/th><td>1</);
  });
});

describe("reader prices stay out of official outputs", () => {
  it("never appear in the series, chart, JSON-LD, feeds, sitemap, llms.txt or the yearly report", async () => {
    const cookie = await signUp("a@example.com", "Zorbulon");
    await submit(cookie, { amount: "8,765.43", source_text: "UniqueSourceText" });
    await adminPost("/admin/prices/1/approve");
    const snapshotsBefore = t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get() as { n: number };

    const page = await refPage();
    expect(page).toContain("Zorbulon"); // it is in its own section...
    const [before, after] = page.split(`id="reader-prices"`);
    // ...and nowhere before that section: cards, history, chart payload, comparison.
    for (const needle of ["8,765", "876543", "8765.43", "Zorbulon", "UniqueSourceText"]) expect(before, needle).not.toContain(needle);
    expect(after).toContain("8,765.43");
    // JSON-LD and the chart payload, parsed.
    const blobs = [...page.matchAll(/<script type="application\/(?:ld\+)?json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
    expect(blobs.length).toBeGreaterThan(1);
    for (const b of blobs) for (const needle of ["8765", "Zorbulon", "UniqueSourceText", "reader"]) expect(b.toLowerCase()).not.toContain(needle.toLowerCase());

    const others = [
      "/api/registry/v1/brands.json", "/api/registry/v1/references.json", "/api/registry/v1/groups.json", "/sitemap.xml", "/llms.txt",
      "/prices", "/prices/methodology", "/prices/increases-2027", "/brand/omega", "/brands",
    ];
    for (const p of others) {
      const res = await req(p);
      expect(res.status, p).toBe(200);
      const body = await res.text();
      for (const needle of ["8,765", "876543", "8765.43", "Zorbulon", "UniqueSourceText", "Reported by readers", "/contribute"]) expect(body, `${p} ${needle}`).not.toContain(needle);
    }
    // Official snapshots are untouched.
    expect(t.raw.prepare(`SELECT COUNT(*) AS n FROM price_snapshots`).get()).toEqual(snapshotsBefore);
  });

  it("robots.txt lists /contribute/ as disallowed", async () => {
    expect(await (await req("/robots.txt")).text()).toContain("Disallow: /contribute/");
  });

  it("a missing user_prices table does not break the reference page", async () => {
    t.raw.exec(`DROP TABLE user_prices`);
    const res = await req(`/prices/${REF}`);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("Reported by readers");
  });
});

describe("the account: my submissions, withdraw, export, deletion", () => {
  it("lists my submissions and lets me withdraw while pending, only my own", async () => {
    const alice = await signUp("a@example.com", "Alice");
    const bob = await signUp("b@example.com", "Bobby");
    await submit(alice, { amount: "1,001" });
    await submit(alice, { amount: "1,002" });
    await submit(bob, { amount: "2,002" });
    const html = await (await req("/account", { headers: { cookie: alice } })).text();
    expect(html).toContain("My submissions");
    expect(html).toContain("CHF 1,001");
    expect(html).toContain("CHF 1,002");
    expect(html).not.toContain("CHF 2,002");
    expect(html).toContain("/account/prices/1/withdraw");

    const csrf = await csrfOf(alice);
    // Not mine: nothing changes.
    expect((await formPost("/account/prices/3/withdraw", { csrf }, { cookie: alice })).status).toBe(400);
    expect(rows()[2]!.status).toBe("pending");
    // CSRF and Origin are required.
    expect((await formPost("/account/prices/1/withdraw", { csrf: "bad" }, { cookie: alice })).status).toBe(403);
    expect((await formPost("/account/prices/1/withdraw", { csrf }, { cookie: alice, origin: "https://evil.example" })).status).toBe(403);
    const ok = await formPost("/account/prices/1/withdraw", { csrf }, { cookie: alice });
    expect(ok.status).toBe(303);
    expect(rows()[0]!.status).toBe("withdrawn");
    expect(await (await req("/account?done=withdrawn", { headers: { cookie: alice } })).text()).toContain("Withdrawn");
    // Once approved, a report can no longer be withdrawn by the reader.
    await adminPost("/admin/prices/2/approve");
    expect((await formPost("/account/prices/2/withdraw", { csrf }, { cookie: alice })).status).toBe(400);
    expect(rows()[1]!.status).toBe("approved");
    // A withdrawn price cannot be approved.
    expect((await adminPost("/admin/prices/1/approve")).status).toBe(404);
  });

  it("shows rejection reasons to the reader, escaped", async () => {
    const cookie = await signUp();
    await submit(cookie);
    await adminPost("/admin/prices/1/reject", { reason: "Not <b>new</b>" });
    const html = await (await req("/account", { headers: { cookie } })).text();
    expect(html).toContain("Not published");
    expect(html).toContain("Not &lt;b&gt;new&lt;/b&gt;");
  });

  it("the data export includes every submission", async () => {
    const cookie = await signUp();
    await submit(cookie, { amount: "1,001" });
    await submit(cookie, { amount: "1,002" });
    await adminPost("/admin/prices/2/reject", { reason: "no" }).catch(() => {});
    const res = await req("/account/export", { headers: { cookie } });
    const data = (await res.json()) as { prices: Record<string, any>[] };
    expect(data.prices).toHaveLength(2);
    expect(data.prices[0]).toMatchObject({ brand_text: "Omega", amount_minor: 100100, currency: "CHF", status: "pending", matched_reference: REF });
    expect(JSON.stringify(data.prices)).not.toContain("ip_hash");
  });

  it("deleting the account anonymises approved prices and deletes the rest", async () => {
    const cookie = await signUp("a@example.com", "Alice");
    await submit(cookie, { amount: "1,001" }); // 1 approved
    await submit(cookie, { amount: "1,002" }); // 2 pending
    await submit(cookie, { amount: "1,003" }); // 3 rejected
    await submit(cookie, { amount: "1,004" }); // 4 withdrawn
    await adminPost("/admin/prices/1/approve");
    await adminPost("/admin/prices/3/reject", { reason: "no" });
    await formPost("/account/prices/4/withdraw", { csrf: await csrfOf(cookie) }, { cookie });
    expect(await refPage()).toContain("Alice");

    const res = await formPost("/account/delete", { csrf: await csrfOf(cookie), confirm: "delete my account" }, { cookie });
    expect(res.status).toBe(200);

    const left = rows();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ id: 1, status: "approved", user_id: null, ip_hash: null });
    const html = await refPage();
    expect(html).toContain("CHF 1,001");
    expect(html).toContain("a reader");
    expect(html).not.toContain("Alice");
    expect(html).not.toContain("Deleted reader");
  });
});

describe("cache purge helper", () => {
  it("deletes the page's cache key and tolerates a runtime without a cache", async () => {
    await purgeReferencePage(ORIGIN, [REF]); // no caches global in Node: no-op
    const deleted: string[] = [];
    vi.stubGlobal("caches", { default: { delete: async (r: Request) => void deleted.push(r.url) } });
    await purgeReferencePage(ORIGIN, [REF, null, "rolex/126610ln"]);
    expect(deleted).toEqual([`${ORIGIN}/prices/${REF}`, `${ORIGIN}/prices/rolex/126610ln`]);
  });
});
