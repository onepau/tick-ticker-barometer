/**
 * Cloudflare Access JWT verification, done in the Worker (defence in depth: Access
 * already gates the path at the edge, but the Worker must not trust that alone).
 *
 * Fails closed: every problem, including unset configuration, is a refusal. Uses only
 * crypto.subtle (RS256 = RSASSA-PKCS1-v1_5 + SHA-256). The JWKS is cached for one hour,
 * in memory (per isolate) and in the Cache API (per datacentre).
 */

export const JWKS_TTL_MS = 3_600_000;
/** A token with an unknown key id may force a refetch, but at most this often. */
export const JWKS_MIN_REFRESH_MS = 60_000;
export const CLOCK_SKEW_S = 60;

export interface AccessConfig {
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  ADMIN_EMAILS?: string;
}

export type AccessResult =
  | { ok: true; email: string }
  | { ok: false; reason: string };

interface Jwk {
  kty: string;
  kid?: string;
  n?: string;
  e?: string;
}

interface JwksState {
  keys: Jwk[];
  fetchedAt: number;
  imported: Map<string, CryptoKey>;
}

const memory = new Map<string, JwksState>();

/** For tests: forget cached keys. */
export function resetAccessCache(): void {
  memory.clear();
}

const b64urlToBytes = (s: string): Uint8Array<ArrayBuffer> => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "="));
  return Uint8Array.from(b, (ch) => ch.charCodeAt(0));
};

const b64urlJson = (s: string): unknown => JSON.parse(new TextDecoder().decode(b64urlToBytes(s)));

/** Accept a bare host or a copied URL; reject anything that is not a plain host name. */
export function normaliseTeamDomain(raw: string | undefined): string | null {
  const v = (raw ?? "").trim().replace(/^https:\/\//, "").replace(/\/+$/, "").toLowerCase();
  return /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(v) && v.includes(".") ? v : null;
}

async function fetchJwks(domain: string, now: number): Promise<JwksState | null> {
  const url = `https://${domain}/cdn-cgi/access/certs`;
  const cache = typeof caches !== "undefined" && "default" in caches ? (caches as unknown as { default: Cache }).default : null;
  const key = new Request(url);
  let res: Response | undefined = cache ? await cache.match(key) : undefined;
  if (res) {
    const age = now - Number(res.headers.get("x-jwks-fetched-at") ?? 0);
    if (!(age >= 0 && age < JWKS_TTL_MS)) res = undefined;
  }
  let fetchedAt = Number(res?.headers.get("x-jwks-fetched-at") ?? now);
  if (!res) {
    const live = await fetch(url);
    if (!live.ok) return null;
    const text = await live.text();
    fetchedAt = now;
    res = new Response(text, {
      headers: { "content-type": "application/json", "cache-control": "max-age=3600", "x-jwks-fetched-at": String(now) },
    });
    if (cache) await cache.put(key, res.clone());
  }
  const json = (await res.json()) as { keys?: Jwk[] };
  if (!Array.isArray(json.keys)) return null;
  return { keys: json.keys, fetchedAt, imported: new Map() };
}

async function keyFor(domain: string, kid: string, now: number): Promise<CryptoKey | null> {
  let state = memory.get(domain);
  const stale = !state || now - state.fetchedAt >= JWKS_TTL_MS;
  const unknownKid = !!state && !state.keys.some((k) => k.kid === kid);
  if (stale || (unknownKid && now - state!.fetchedAt >= JWKS_MIN_REFRESH_MS)) {
    const fresh = await fetchJwks(domain, now);
    if (fresh) {
      state = fresh;
      memory.set(domain, fresh);
    } else if (stale) {
      return null;
    }
  }
  if (!state) return null;
  const hit = state.imported.get(kid);
  if (hit) return hit;
  const jwk = state.keys.find((k) => k.kid === kid && k.kty === "RSA" && k.n && k.e);
  if (!jwk) return null;
  const imported = await crypto.subtle.importKey(
    "jwk",
    { kty: "RSA", n: jwk.n, e: jwk.e, alg: "RS256", ext: true },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  state.imported.set(kid, imported);
  return imported;
}

const deny = (reason: string): AccessResult => ({ ok: false, reason });

export async function verifyAccessJwt(
  token: string | undefined | null,
  config: AccessConfig,
  nowMs: number = Date.now(),
): Promise<AccessResult> {
  const domain = normaliseTeamDomain(config.ACCESS_TEAM_DOMAIN);
  const aud = (config.ACCESS_AUD ?? "").trim();
  if (!domain || !aud) return deny("access not configured");
  if (!token) return deny("missing token");
  const parts = token.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) return deny("malformed token");
  try {
    const header = b64urlJson(parts[0]!) as { alg?: string; kid?: string };
    if (header.alg !== "RS256" || typeof header.kid !== "string") return deny("bad header");
    const key = await keyFor(domain, header.kid, nowMs);
    if (!key) return deny("unknown key");
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlToBytes(parts[2]!),
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
    );
    if (!valid) return deny("bad signature");
    const p = b64urlJson(parts[1]!) as {
      aud?: string | string[];
      iss?: string;
      exp?: number;
      nbf?: number;
      email?: string;
    };
    const now = nowMs / 1000;
    if (p.iss !== `https://${domain}`) return deny("bad issuer");
    const auds = Array.isArray(p.aud) ? p.aud : typeof p.aud === "string" ? [p.aud] : [];
    if (!auds.includes(aud)) return deny("bad audience");
    if (typeof p.exp !== "number" || now > p.exp + CLOCK_SKEW_S) return deny("expired");
    if (p.nbf !== undefined && (typeof p.nbf !== "number" || now < p.nbf - CLOCK_SKEW_S)) return deny("not yet valid");
    const email = typeof p.email === "string" ? p.email.trim().toLowerCase() : "";
    if (!email) return deny("no email claim");
    const allow = (config.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (allow.length && !allow.includes(email)) return deny("email not allowed");
    return { ok: true, email };
  } catch {
    return deny("verification error");
  }
}
