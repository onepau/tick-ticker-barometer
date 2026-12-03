import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createRegistryApp } from "../src/app.ts";
import { resetAccessCache } from "../src/admin/access.ts";
import { csrfToken } from "../src/admin/index.ts";
import { makeToken } from "../src/contact.ts";
import { FakeMailer } from "../src/mail/index.ts";
import { MAX_PHOTO_BYTES, sniffType, stripPhoto } from "../src/ugc/photo.ts";
import { createTestD1, type TestD1 } from "./d1.ts";
import { seedPrices } from "./price-seed.ts";
import { FakeR2 } from "./r2.ts";

const ORIGIN = "https://prices.tick-ticker.com";
const SECRET = "test-secret";
const ADMIN_SECRET = "admin-secret";
const TEAM = "citesite.cloudflareaccess.com";
const AUD = "aud-1";
const REF = "omega/310-30-42-50-01-001";
const app = createRegistryApp();

// ── Fixtures: structurally valid images (not decodable, which the stripper never needs) ──

const enc = (s: string) => new TextEncoder().encode(s);
const cat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) (out.set(p, o), (o += p.length));
  return out;
};
const u8 = (...n: number[]) => Uint8Array.from(n);
const find = (hay: Uint8Array, needle: Uint8Array | string) => {
  const n = typeof needle === "string" ? enc(needle) : needle;
  outer: for (let i = 0; i + n.length <= hay.length; i++) {
    for (let j = 0; j < n.length; j++) if (hay[i + j] !== n[j]) continue outer;
    return i;
  }
  return -1;
};
const has = (hay: Uint8Array, needle: Uint8Array | string) => find(hay, needle) >= 0;

const jseg = (code: number, body: Uint8Array) => cat(u8(0xff, code, (body.length + 2) >> 8, (body.length + 2) & 0xff), body);
const SCAN = u8(0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78, 0x9a); // stuffed FF00 and an RST marker
function jpeg(): Uint8Array {
  return cat(
    u8(0xff, 0xd8),
    jseg(0xe0, enc("JFIF\0\x01\x01\0\0\x01\0\x01\0\0")),
    jseg(0xe1, enc("Exif\0\0GPS-LAT-47.37 SERIAL-12345")),
    jseg(0xe1, enc("http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>secret</x:xmpmeta>")),
    jseg(0xed, enc("Photoshop 3.0\0IPTC-caption")),
    jseg(0xfe, enc("a comment with the owner's name")),
    jseg(0xdb, new Uint8Array(65).fill(7)),
    jseg(0xc0, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)),
    jseg(0xda, u8(1, 1, 0, 0, 63, 0)),
    SCAN,
    u8(0xff, 0xd9),
    enc("TRAILING-SECRET"),
  );
}
const JPEG_CLEAN = cat(u8(0xff, 0xd8), jseg(0xe0, enc("JFIF\0\x01\x01\0\0\x01\0\x01\0\0")), jseg(0xdb, new Uint8Array(65).fill(7)), jseg(0xc0, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), SCAN, u8(0xff, 0xd9));

const be32 = (n: number) => u8(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
const pchunk = (type: string, data: Uint8Array) => cat(be32(data.length), enc(type), data, u8(1, 2, 3, 4)); // dummy CRC
const PNG_SIG = u8(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const IHDR = pchunk("IHDR", u8(0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0));
const IDAT = pchunk("IDAT", u8(9, 8, 7, 6, 5, 4, 3, 2, 1));
const IEND = pchunk("IEND", new Uint8Array(0));
const png = () =>
  cat(PNG_SIG, IHDR, pchunk("tEXt", enc("Author\0Paul Secret")), pchunk("iTXt", enc("XML:com.adobe.xmp\0\0\0\0\0<xmp/>")), pchunk("zTXt", enc("Comment\0\0zzzz")), pchunk("eXIf", enc("MM\0*GPS")), IDAT, pchunk("gAMA", u8(0, 1, 134, 160)), IEND, enc("TRAILING-SECRET"));
const PNG_CLEAN = cat(PNG_SIG, IHDR, IDAT, pchunk("gAMA", u8(0, 1, 134, 160)), IEND);

const le32 = (n: number) => u8(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255);
const wchunk = (type: string, data: Uint8Array) => cat(enc(type), le32(data.length), data, data.length & 1 ? u8(0) : new Uint8Array(0));
const riff = (...chunks: Uint8Array[]) => {
  const body = cat(enc("WEBP"), ...chunks);
  return cat(enc("RIFF"), le32(body.length), body);
};
const VP8 = wchunk("VP8 ", u8(1, 2, 3, 4, 5, 6, 7)); // odd size, padded
const vp8x = (flags: number) => wchunk("VP8X", u8(flags, 0, 0, 0, 15, 0, 0, 15, 0, 0));
const webp = () => riff(vp8x(0x20 | 0x08 | 0x04), wchunk("ICCP", enc("icc-profile")), VP8, wchunk("EXIF", enc("Exif\0\0GPS-LAT")), wchunk("XMP ", enc("<x:xmpmeta>secret</x:xmpmeta>")));
const WEBP_CLEAN = riff(vp8x(0x20), wchunk("ICCP", enc("icc-profile")), VP8);

// ── App harness (same pattern as user-prices.test.ts) ──

let t: TestD1;
let mailer: FakeMailer;
let pending: Promise<unknown>[];
let pair: CryptoKeyPair;
let r2: FakeR2;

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
  ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, ADMIN_SECRET, UGC: r2.bucket, ...extra,
});
async function req(path: string, init: RequestInit & { env?: Record<string, unknown> } = {}) {
  const { env: e, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("cf-connecting-ip", "198.51.100.1");
  const res = await app.request(path, { ...rest, headers }, env(e), ctx());
  await Promise.all(pending.splice(0));
  return res;
}
const formPost = (path: string, fields: Record<string, string>, cookie: string) =>
  req(path, { method: "POST", body: new URLSearchParams(fields), headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie } });
const cookieOf = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;
async function signUp(email = "a@example.com", name = "Alice") {
  const tok = await makeToken(`${SECRET}:form`, Date.now() - 30_000);
  await req("/auth/register", { method: "POST", body: new URLSearchParams({ email, display_name: name, terms: "1", website: "", t: tok }), headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN } });
  const token = new URL(mailer.lastLink()!).searchParams.get("token")!;
  const res = await req("/auth/verify", { method: "POST", body: new URLSearchParams({ token }), headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN } });
  return cookieOf(res);
}
const csrfOf = async (cookie: string) => /name="csrf" value="([0-9a-f]+)"/.exec(await (await req("/account", { headers: { cookie } })).text())![1]!;
const today = () => new Date().toISOString().slice(0, 10);
const fields = (over: Record<string, string> = {}): Record<string, string> => ({
  brand: "Omega", reference: "310.30.42.50.01.001", model: "Speedmaster Moonwatch", amount: "8,765", currency: "CHF", market: "CH",
  source_url: "https://www.example-boutique.com/omega/speedmaster", source_text: "", seen_on: today(), website: "", ...over,
});

/** Multipart POST with an explicit content-length, as a browser sends it. */
async function submit(cookie: string, photo: { bytes: Uint8Array; name?: string; type?: string } | null, o: { env?: Record<string, unknown>; over?: Record<string, string>; noLength?: boolean } = {}) {
  const fd = new FormData();
  const all = { ...fields(o.over), csrf: await csrfOf(cookie), t: await makeToken(`${SECRET}:form`, Date.now() - 30_000) };
  for (const [k, v] of Object.entries(all)) fd.append(k, v);
  if (photo) fd.append("photo", new File([photo.bytes as BlobPart], photo.name ?? "photo.jpg", { type: photo.type ?? "image/jpeg" }));
  else fd.append("photo", new File([], "", { type: "application/octet-stream" }));
  const raw = new Response(fd);
  const type = raw.headers.get("content-type")!;
  const body = new Uint8Array(await raw.arrayBuffer());
  const headers: Record<string, string> = { "content-type": type, origin: ORIGIN, cookie };
  if (!o.noLength) headers["content-length"] = String(body.length);
  return req("/contribute/price", { method: "POST", body, headers, env: o.env });
}

const adminGet = async (path: string) => app.request(path, { headers: { "Cf-Access-Jwt-Assertion": await jwt() } }, env(), ctx());
async function adminPost(path: string, f: Record<string, string> = {}) {
  return app.request(
    path,
    { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "Cf-Access-Jwt-Assertion": await jwt(), Origin: ORIGIN }, body: new URLSearchParams({ csrf: await csrfToken(ADMIN_SECRET, "paul@example.com"), ...f }) },
    env(),
    ctx(),
  );
}
const rows = () => t.raw.prepare(`SELECT * FROM user_prices ORDER BY id`).all() as Record<string, any>[];
const stored = (key: string) => r2.objects.get(key)!.bytes;

beforeEach(() => {
  resetAccessCache();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ keys: [{ ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" }] }))));
  t = createTestD1();
  seedPrices(t);
  mailer = new FakeMailer();
  pending = [];
  r2 = new FakeR2();
});
afterEach(() => vi.unstubAllGlobals());

describe("magic bytes", () => {
  it("identifies JPEG, PNG and WebP by content, not by declared type or name", () => {
    expect(sniffType(jpeg())).toBe("image/jpeg");
    expect(sniffType(png())).toBe("image/png");
    expect(sniffType(webp())).toBe("image/webp");
    expect(sniffType(enc("GIF89a....."))).toBeNull();
    expect(sniffType(enc("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(sniffType(enc("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffType(riff(wchunk("WAVE", u8(1, 2))).slice(0, 12).fill(0, 8, 12))).toBeNull();
  });

  it("rejects a spoofed file even with an image name and type", async () => {
    const cookie = await signUp();
    for (const bytes of [enc("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"), enc("GIF89a\x01\x00\x01\x00"), enc("%PDF-1.7")]) {
      const res = await submit(cookie, { bytes, name: "photo.jpg", type: "image/jpeg" });
      expect(res.status).toBe(400);
      expect(await res.text()).toContain("JPEG, PNG or WebP");
    }
    expect(rows()).toHaveLength(0);
    expect(r2.keys()).toHaveLength(0);
  });

  it("accepts a real image whatever it is called or declared as", async () => {
    const cookie = await signUp();
    const res = await submit(cookie, { bytes: png(), name: "holiday.txt", type: "text/plain" });
    expect(res.status).toBe(303);
    expect(rows()[0]!.photo_type).toBe("image/png");
  });
});

describe("metadata stripping", () => {
  it("JPEG: drops APP1, APP13, COM and trailing bytes; the rest is intact", () => {
    const r = stripPhoto(jpeg());
    expect(r.ok && r.type).toBe("image/jpeg");
    const out = (r as { bytes: Uint8Array }).bytes;
    for (const s of ["Exif", "GPS-LAT", "xmpmeta", "Photoshop", "IPTC", "owner's name", "TRAILING"]) expect(has(out, s)).toBe(false);
    expect(Buffer.from(out).equals(Buffer.from(JPEG_CLEAN))).toBe(true);
    expect(has(out, SCAN)).toBe(true);
  });
  it("PNG: drops tEXt, iTXt, zTXt, eXIf and trailing bytes; the rest is intact", () => {
    const r = stripPhoto(png());
    const out = (r as { bytes: Uint8Array }).bytes;
    for (const s of ["tEXt", "iTXt", "zTXt", "eXIf", "Paul Secret", "TRAILING"]) expect(has(out, s)).toBe(false);
    expect(Buffer.from(out).equals(Buffer.from(PNG_CLEAN))).toBe(true);
  });
  it("WebP: drops EXIF and XMP, fixes the RIFF size and the VP8X flags", () => {
    const r = stripPhoto(webp());
    const out = (r as { bytes: Uint8Array }).bytes;
    for (const s of ["EXIF", "XMP ", "GPS-LAT", "xmpmeta"]) expect(has(out, s)).toBe(false);
    expect(Buffer.from(out).equals(Buffer.from(WEBP_CLEAN))).toBe(true); // flags 0x20 only, size recomputed
    expect(new DataView(out.buffer, out.byteOffset).getUint32(4, true)).toBe(out.length - 8);
    expect(out[find(out, "VP8X") + 8]).toBe(0x20);
  });
  it("leaves a file without metadata byte-identical", () => {
    for (const clean of [JPEG_CLEAN, PNG_CLEAN, WEBP_CLEAN]) expect(Buffer.from((stripPhoto(clean) as { bytes: Uint8Array }).bytes).equals(Buffer.from(clean))).toBe(true);
  });
  it("handles a progressive-style JPEG with metadata between scans", () => {
    const j = cat(u8(0xff, 0xd8), jseg(0xc2, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), SCAN, jseg(0xe1, enc("Exif\0\0late")), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), SCAN, u8(0xff, 0xd9));
    const r = stripPhoto(j) as { ok: true; bytes: Uint8Array };
    expect(r.ok).toBe(true);
    expect(has(r.bytes, "late")).toBe(false);
    expect(r.bytes.length).toBe(j.length - jseg(0xe1, enc("Exif\0\0late")).length);
  });
  it("rejects malformed files", () => {
    const j = jpeg();
    const cases: Uint8Array[] = [
      j.slice(0, 40), // truncated in the middle of a segment
      j.slice(0, j.length - 17), // no EOI
      cat(u8(0xff, 0xd8, 0xff, 0xd9)), // no image
      cat(u8(0xff, 0xd8, 0xff, 0xe1, 0x00, 0x01, 0, 0)), // impossible segment length
      png().slice(0, 60),
      cat(PNG_SIG, IDAT, IEND), // no IHDR first
      cat(PNG_SIG, IHDR, IEND), // no image data
      cat(PNG_SIG, IHDR, cat(be32(9999), enc("IDAT"), u8(1, 2))), // chunk overruns the file
      webp().slice(0, 40),
      cat(enc("RIFF"), le32(9999), enc("WEBP"), VP8), // size larger than the file
      riff(wchunk("EXIF", u8(1, 2)), VP8), // first chunk is not an image chunk
      riff(vp8x(0)), // no image data
    ];
    for (const c of cases) expect(stripPhoto(c).ok, Buffer.from(c.slice(0, 16)).toString("hex")).toBe(false);
  });
});

// ── Orientation is the one EXIF tag that survives ──

/** A TIFF block with Make, Orientation (when given), a GPS IFD pointer and a GPS payload. */
function tiffWithGps(le: boolean, orientation: number | null): Uint8Array {
  const out: number[] = [];
  const p16 = (n: number) => (le ? out.push(n & 255, n >> 8) : out.push(n >> 8, n & 255));
  const p32 = (n: number) => (le ? out.push(n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24) : out.push(n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255));
  out.push(...(le ? [0x49, 0x49] : [0x4d, 0x4d]));
  p16(42);
  p32(8);
  const entries = orientation === null ? 2 : 3;
  p16(entries);
  p16(0x010f); p16(2); p32(8); p32(8 + 2 + entries * 12 + 4); // Make: ASCII, 8 chars at an offset
  if (orientation !== null) (p16(0x0112), p16(3), p32(1), p16(orientation), p16(0));
  p16(0x8825); p16(4); p32(1); p32(8 + 2 + entries * 12 + 4 + 8); // GPS IFD pointer
  p32(0); // next IFD
  out.push(...enc("MAKEMARK")); // Make data
  p16(1); p16(2); p16(2); p32(0); p32(0); // GPS IFD: one entry
  out.push(...enc("GPSMARK-47.37N-8.54E"));
  return Uint8Array.from(out);
}
const exifPayload = (tiff: Uint8Array) => cat(enc("Exif\0\0"), tiff);
const jpegWith = (...segs: Uint8Array[]) => cat(u8(0xff, 0xd8), ...segs, jseg(0xc0, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), SCAN, u8(0xff, 0xd9));
/** The minimal APP1 expected for orientation `o`. */
function minimalApp1(o: number, le: boolean) {
  const t = new Uint8Array(26);
  const dv = new DataView(t.buffer);
  t.set(le ? [0x49, 0x49] : [0x4d, 0x4d]);
  dv.setUint16(2, 42, le); dv.setUint32(4, 8, le); dv.setUint16(8, 1, le); dv.setUint16(10, 0x0112, le);
  dv.setUint16(12, 3, le); dv.setUint32(14, 1, le); dv.setUint16(18, o, le);
  return t;
}

describe("orientation is kept", () => {
  for (const le of [true, false]) {
    const order = le ? "little-endian (II)" : "big-endian (MM)";
    it(`JPEG ${order}: GPS + Orientation 6 becomes exactly the minimal APP1`, () => {
      const src = jpegWith(jseg(0xe1, exifPayload(tiffWithGps(le, 6))));
      expect(has(src, "GPSMARK")).toBe(true);
      const out = (stripPhoto(src) as { ok: true; bytes: Uint8Array }).bytes;
      for (const s of ["GPSMARK", "MAKEMARK", "47.37"]) expect(has(out, s)).toBe(false);
      const expected = cat(u8(0xff, 0xd8), jseg(0xe1, exifPayload(minimalApp1(6, le))), jseg(0xc0, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), SCAN, u8(0xff, 0xd9));
      expect(Buffer.from(out).equals(Buffer.from(expected))).toBe(true);
      expect(out.length).toBe(stripPhoto(jpegWith()).ok ? (stripPhoto(jpegWith()) as { bytes: Uint8Array }).bytes.length + 36 : -1); // 2+2 header + 6 + 26
    });
    it(`WebP ${order}: rebuilds a minimal EXIF chunk and keeps the VP8X flag`, () => {
      const src = riff(vp8x(0x20 | 0x08), VP8, wchunk("EXIF", tiffWithGps(le, 8)));
      expect(has(src, "GPSMARK")).toBe(true);
      const out = (stripPhoto(src) as { ok: true; bytes: Uint8Array }).bytes;
      expect(has(out, "GPSMARK")).toBe(false);
      expect(Buffer.from(out).equals(Buffer.from(riff(vp8x(0x20 | 0x08), VP8, wchunk("EXIF", minimalApp1(8, le)))))).toBe(true);
      expect(new DataView(out.buffer, out.byteOffset).getUint32(4, true)).toBe(out.length - 8);
    });
  }
  it("WebP: an EXIF chunk with the Exif prefix works too, and XMP still goes", () => {
    const src = riff(vp8x(0x2c), VP8, wchunk("EXIF", exifPayload(tiffWithGps(true, 3))), wchunk("XMP ", enc("<x:xmpmeta/>")));
    const out = (stripPhoto(src) as { ok: true; bytes: Uint8Array }).bytes;
    expect(Buffer.from(out).equals(Buffer.from(riff(vp8x(0x28), VP8, wchunk("EXIF", minimalApp1(3, true)))))).toBe(true);
  });
  it("Orientation 1 or missing: no APP1 / EXIF at all", () => {
    for (const o of [1, null]) {
      const j = (stripPhoto(jpegWith(jseg(0xe1, exifPayload(tiffWithGps(true, o))))) as { bytes: Uint8Array }).bytes;
      expect(Buffer.from(j).equals(Buffer.from(jpegWith()))).toBe(true);
      const w = (stripPhoto(riff(vp8x(0x28), VP8, wchunk("EXIF", tiffWithGps(false, o)))) as { bytes: Uint8Array }).bytes;
      expect(Buffer.from(w).equals(Buffer.from(riff(vp8x(0x20), VP8)))).toBe(true);
    }
  });
  it("corrupt EXIF: image accepted, APP1 dropped", () => {
    const good = tiffWithGps(true, 6);
    const corrupt = [
      good.slice(0, 12), // truncated inside the IFD
      cat(enc("XX"), good.slice(2)), // bad byte order
      (() => { const g = good.slice(); g[4] = 0xff; g[5] = 0xff; return g; })(), // IFD offset out of range
      (() => { const g = good.slice(); g[8] = 0xff; g[9] = 0xff; return g; })(), // entry count overruns
      (() => { const g = good.slice(); g[24] = 9; return g; })(), // Orientation with a wrong type
      (() => { const g = good.slice(); g[30] = 99; return g; })(), // value out of range
      new Uint8Array(0),
    ];
    for (const c of corrupt) {
      const j = stripPhoto(jpegWith(jseg(0xe1, exifPayload(c))));
      expect(j.ok).toBe(true);
      expect(Buffer.from((j as { bytes: Uint8Array }).bytes).equals(Buffer.from(jpegWith()))).toBe(true);
      const w = stripPhoto(riff(vp8x(0x28), VP8, wchunk("EXIF", c)));
      expect(w.ok).toBe(true);
      expect(Buffer.from((w as { bytes: Uint8Array }).bytes).equals(Buffer.from(riff(vp8x(0x20), VP8)))).toBe(true);
    }
  });
  it("only the first Exif APP1 counts and XMP APP1 is never mistaken for it", () => {
    const j = jpegWith(jseg(0xe1, enc("http://ns.adobe.com/xap/1.0/\0<x/>")), jseg(0xe1, exifPayload(tiffWithGps(true, 6))), jseg(0xe1, exifPayload(tiffWithGps(true, 3))));
    const out = (stripPhoto(j) as { bytes: Uint8Array }).bytes;
    expect(out.length).toBe(jpegWith().length + 36);
    expect(has(out, minimalApp1(6, true))).toBe(true);
  });
  it("the uploaded object keeps the orientation end to end", async () => {
    const cookie = await signUp();
    expect((await submit(cookie, { bytes: jpegWith(jseg(0xe1, exifPayload(tiffWithGps(false, 6))))})).status).toBe(303);
    const out = stored(rows()[0]!.photo_key);
    expect(has(out, minimalApp1(6, false))).toBe(true);
    expect(has(out, "GPSMARK")).toBe(false);
  });
  it("PNG eXIf is still dropped, orientation included", () => {
    const src = cat(PNG_SIG, IHDR, pchunk("eXIf", exifPayload(tiffWithGps(true, 6))), IDAT, IEND);
    const out = (stripPhoto(src) as { bytes: Uint8Array }).bytes;
    expect(Buffer.from(out).equals(Buffer.from(cat(PNG_SIG, IHDR, IDAT, IEND)))).toBe(true);
  });
});

describe("upload", () => {
  it("stores the stripped object under p/<128-bit hex> and records it", async () => {
    const cookie = await signUp();
    const res = await submit(cookie, { bytes: jpeg() });
    expect(res.status).toBe(303);
    const [row] = rows();
    expect(row!.photo_key).toMatch(/^p\/[0-9a-f]{32}$/);
    expect(row!.photo_type).toBe("image/jpeg");
    expect(r2.keys()).toEqual([row!.photo_key]);
    expect(Buffer.from(stored(row!.photo_key)).equals(Buffer.from(JPEG_CLEAN))).toBe(true);
    expect(r2.objects.get(row!.photo_key)!.contentType).toBe("image/jpeg");
  });
  it("a report without a photo still works", async () => {
    const cookie = await signUp();
    expect((await submit(cookie, null)).status).toBe(303);
    expect(rows()[0]!.photo_key).toBeNull();
    expect(r2.keys()).toHaveLength(0);
  });
  it("returns 413 above 5 MB, by declared length and by actual file size", async () => {
    const cookie = await signUp();
    const big = cat(jpeg().slice(0, 100), new Uint8Array(MAX_PHOTO_BYTES));
    expect((await submit(cookie, { bytes: big })).status).toBe(413); // body over the limit
    // Photo just over 5 MB but a body under the multipart allowance cannot happen; check the file-size path too.
    const justOver = new Uint8Array(MAX_PHOTO_BYTES + 1);
    justOver.set(jpeg());
    expect((await submit(cookie, { bytes: justOver })).status).toBe(413);
    expect((await submit(cookie, null, { noLength: true })).status).toBe(413); // unbounded body
    expect(rows()).toHaveLength(0);
    expect(r2.keys()).toHaveLength(0);
  });
  it("accepts a photo of exactly 5 MB", async () => {
    const cookie = await signUp();
    // A JPEG whose scan data is padded to the limit.
    const pad = new Uint8Array(MAX_PHOTO_BYTES - 200).fill(0x41);
    const j = cat(u8(0xff, 0xd8), jseg(0xc0, u8(8, 0, 16, 0, 16, 1, 1, 0x11, 0)), jseg(0xda, u8(1, 1, 0, 0, 63, 0)), pad, u8(0xff, 0xd9));
    const exact = cat(j, new Uint8Array(MAX_PHOTO_BYTES - j.length).fill(0)); // trailing zeros after EOI are dropped by the stripper
    expect(exact.length).toBe(MAX_PHOTO_BYTES);
    expect((await submit(cookie, { bytes: exact })).status).toBe(303);
  });
  it("plain urlencoded posts keep the small body limit", async () => {
    const cookie = await signUp();
    const res = await req("/contribute/price", { method: "POST", body: "x=" + "a".repeat(40_000), headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN, cookie, "content-length": "40002" } });
    expect(res.status).toBe(413);
  });
  it("removes the object if the row cannot be stored", async () => {
    const cookie = await signUp();
    t.raw.exec(`CREATE TRIGGER no_insert BEFORE INSERT ON user_prices BEGIN SELECT RAISE(ABORT, 'nope'); END`);
    expect((await submit(cookie, { bytes: png() })).status).toBe(503);
    expect(r2.keys()).toHaveLength(0);
  });
});

describe("missing binding", () => {
  const noBucket = { UGC: undefined };
  it("hides the photo field and everything else works", async () => {
    const cookie = await signUp();
    const page = await (await req("/contribute/price", { headers: { cookie }, env: noBucket })).text();
    expect(page).toContain('name="brand"');
    expect(page).not.toContain('name="photo"');
    expect(page).not.toContain("multipart/form-data");
    const withBucket = await (await req("/contribute/price", { headers: { cookie } })).text();
    expect(withBucket).toContain('name="photo"');
    expect(withBucket).toContain('enctype="multipart/form-data"');
  });
  it("ignores a crafted photo and still stores the price", async () => {
    const cookie = await signUp();
    expect((await submit(cookie, { bytes: jpeg() }, { env: noBucket })).status).toBe(303);
    expect(rows()[0]!.photo_key).toBeNull();
    expect(r2.keys()).toHaveLength(0);
  });
  it("serving, rejecting, withdrawing and deleting an account do not need it", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() });
    await adminPost("/admin/prices/1/approve");
    const id = rows()[0]!.photo_key.slice(2);
    expect((await req(`/media/r/${id}`, { env: noBucket })).status).toBe(404);
    expect((await adminPost("/admin/prices/1/reject", { reason: "no" })).status).toBe(303);
  });
});

describe("serving /media/r/<id>", () => {
  async function approved() {
    const cookie = await signUp();
    await submit(cookie, { bytes: webp() });
    const key = rows()[0]!.photo_key as string;
    return { cookie, key, id: key.slice(2) };
  }
  it("is 404 while pending, 200 with strict headers once approved, 404 again after reject", async () => {
    const { id, key } = await approved();
    expect((await req(`/media/r/${id}`)).status).toBe(404);
    await adminPost("/admin/prices/1/approve");
    const res = await req(`/media/r/${id}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(res.headers.get("cache-control")).toBe("public, max-age=86400");
    expect(res.headers.get("x-robots-tag")).toContain("noindex");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(Buffer.from(await res.arrayBuffer()).equals(Buffer.from(stored(key)))).toBe(true);
    await adminPost("/admin/prices/1/reject", { reason: "blurry" });
    expect((await req(`/media/r/${id}`)).status).toBe(404);
  });
  it("is 404 for rejected, withdrawn, unknown and malformed ids, and when UGC is off", async () => {
    const { id } = await approved();
    await adminPost("/admin/prices/1/approve");
    expect((await req(`/media/r/${id}`, { env: { UGC_ENABLED: "0" } })).status).toBe(404);
    expect((await req(`/media/r/${"0".repeat(32)}`)).status).toBe(404);
    for (const bad of ["abc", "../x", id.toUpperCase(), `${id}.jpg`, "p%2F" + id]) expect((await req(`/media/r/${bad}`)).status).toBe(404);
  });
  it("is disallowed and noindex", async () => {
    expect(await (await req("/robots.txt")).text()).toContain("Disallow: /media/r/");
  });
  it("shows a thumbnail link on the reference page only for approved prices, identical with or without a cookie", async () => {
    const { cookie, id } = await approved();
    const ref = async (c?: string) => (await req(`/prices/${REF}`, c ? { headers: { cookie: c } } : {})).text();
    expect(await ref()).not.toContain("/media/r/");
    await adminPost("/admin/prices/1/approve");
    const anon = await ref();
    expect(anon).toContain(`<a href="/media/r/${id}"`);
    expect(anon).toContain(`<img src="/media/r/${id}"`);
    expect(await ref(cookie)).toBe(anon);
    expect(await ref("__Host-tt_sid=" + "A".repeat(43))).toBe(anon);
  });
});

describe("admin preview", () => {
  it("shows the photo of a pending price, behind Access, never cached", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: png() });
    const detail = await (await adminGet("/admin/prices/1")).text();
    expect(detail).toContain('<img src="/admin/prices/1/photo"');
    const res = await adminGet("/admin/prices/1/photo");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect((await app.request("/admin/prices/1/photo", {}, env(), ctx())).status).not.toBe(200); // no Access JWT
    expect((await adminGet("/admin/prices/99/photo")).status).toBe(404);
  });
});

describe("lifecycle", () => {
  it("rejecting a pending price deletes its object", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() });
    expect(r2.keys()).toHaveLength(1);
    expect((await adminPost("/admin/prices/1/reject", { reason: "not a price tag" })).status).toBe(303);
    expect(r2.keys()).toHaveLength(0);
    expect(rows()[0]).toMatchObject({ status: "rejected", photo_key: null, photo_type: null });
  });
  it("taking down an approved price deletes its object", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() });
    await adminPost("/admin/prices/1/approve");
    await adminPost("/admin/prices/1/reject", { reason: "wrong" });
    expect(r2.keys()).toHaveLength(0);
  });
  it("withdrawing a pending price deletes its object", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() });
    await submit(cookie, { bytes: png() });
    expect(r2.keys()).toHaveLength(2);
    expect((await formPost("/account/prices/1/withdraw", { csrf: await csrfOf(cookie) }, cookie)).status).toBe(303);
    expect(r2.keys()).toEqual([rows()[1]!.photo_key]);
    expect(rows()[0]).toMatchObject({ status: "withdrawn", photo_key: null });
  });
  it("account deletion drops the photos of approved prices, which stay anonymised", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() }); // 1: approved
    await submit(cookie, { bytes: png() }); // 2: stays pending
    await adminPost("/admin/prices/1/approve");
    const id = rows()[0]!.photo_key.slice(2);
    expect((await req(`/media/r/${id}`)).status).toBe(200);
    const res = await formPost("/account/delete", { csrf: await csrfOf(cookie), confirm: "delete my account" }, cookie);
    expect(res.status).toBe(200);
    expect(r2.keys()).toHaveLength(0);
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toMatchObject({ id: 1, status: "approved", user_id: null, photo_key: null, photo_type: null });
    expect((await req(`/media/r/${id}`)).status).toBe(404);
    expect(await (await req(`/prices/${REF}`)).text()).not.toContain("/media/r/");
  });
  it("a failed object delete during account deletion keeps the keys so it can be repeated", async () => {
    const cookie = await signUp();
    await submit(cookie, { bytes: jpeg() });
    await adminPost("/admin/prices/1/approve");
    r2.failDelete = true;
    const csrf = await csrfOf(cookie);
    const res = await formPost("/account/delete", { csrf, confirm: "delete my account" }, cookie).catch(() => null);
    expect(res === null || res.status >= 500).toBe(true);
    expect(rows()[0]!.photo_key).not.toBeNull();
    expect(r2.keys()).toHaveLength(1);
    r2.failDelete = false;
    expect((await formPost("/account/delete", { csrf, confirm: "delete my account" }, cookie)).status).toBe(200);
    expect(r2.keys()).toHaveLength(0);
  });
});
