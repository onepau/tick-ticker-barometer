/**
 * Reader price reports: /contribute/price (form, PRG) and /account/prices/:id/withdraw.
 *
 * Behind UGC_ENABLED like every account route (404 when off). Signed-in, active readers
 * only. The form is a per-user, no-store page; the POST checks Origin, the session CSRF
 * token, the form's timing token and honeypot, then stores a `pending` row. Nothing here
 * is ever served from the cache.
 */
import type { Context, Hono } from "hono";
import type { RegistryEnv } from "../app.ts";
import { MAX_BODY_BYTES, checkToken, makeToken } from "../contact.ts";
import { authSecret, effectiveEnv, ugcEnabled } from "../auth/config.ts";
import { hmacHex, sha256Hex, timingSafeEqual } from "../auth/crypto.ts";
import { loadSession, readCookie, type Session } from "../auth/session.ts";
import { messagePage } from "../render/auth.ts";
import { priceFormPage, priceThanksPage } from "../render/contribute.ts";
import type { Page } from "../render/pages.ts";
import { MAX_PHOTO_BYTES, MAX_UPLOAD_BODY, deletePhoto, newPhotoKey, stripPhoto } from "../ugc/photo.ts";
import { scoreItem } from "../ugc/ai.ts";
import { LIMITS, checkPriceLimits, type LimitHit } from "../ugc/limits.ts";
import { accountAgeMs, loadSpamConfig, priceFlags, priceText } from "../ugc/screen.ts";
import { emptyValues, insertPrice, readPriceForm, validatePrice, withdrawPrice } from "../ugc/prices.ts";

type E = { Bindings: RegistryEnv };

export interface ContributeDeps {
  originOf: (c: Context<E>) => string;
  notFound: (c: Context<E>) => Response;
  waitUntil: (c: Context<E>, p: Promise<unknown>) => void;
}

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

export function registerContributeRoutes(app: Hono<E>, deps: ContributeDeps): void {
  const { originOf } = deps;

  // Same order as the account routes: DEV_MODE only on local hosts, master switch, secret.
  const devGuard = async (c: Context<E>, next: () => Promise<void>) => {
    c.env = effectiveEnv(c.env, new URL(c.req.url).hostname);
    return next();
  };
  const gate = async (c: Context<E>, next: () => Promise<void>) => (ugcEnabled(c.env) ? next() : deps.notFound(c));
  const html = (page: Page, status = 200, extra: Record<string, string> = {}): Response =>
    new Response(page.html, { status, headers: { ...HEADERS, ...extra } });
  const unavailable = async (c: Context<E>, next: () => Promise<void>) =>
    authSecret(c.env)
      ? next()
      : html(messagePage(originOf(c), "Unavailable", "This is not available just now. Please try again later.", { href: "/brands", label: "Browse the registry" }), 503);
  for (const path of ["/contribute", "/contribute/*", "/account/prices/*"]) {
    app.use(path, devGuard);
    app.use(path, gate);
    app.use(path, unavailable);
  }

  const salt = (c: Context<E>): string => authSecret(c.env) ?? "";
  const formSalt = (c: Context<E>): string => `${salt(c)}:form`;
  const csrfFor = (c: Context<E>, s: Session): Promise<string> => hmacHex(salt(c), `csrf:${s.id}`);
  const back = (to: string, cookie?: string): Response => {
    const h = new Headers({ Location: to, "Cache-Control": "no-store" });
    if (cookie) h.append("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers: h });
  };
  const withCookie = (res: Response, s: Session): Response => {
    if (s.setCookie) res.headers.append("Set-Cookie", s.setCookie);
    return res;
  };
  const session = (c: Context<E>) => loadSession(c.env.DB, readCookie(c.req.header("cookie")), Math.floor(Date.now() / 1000));
  const message = (c: Context<E>, heading: string, text: string, status = 400): Response =>
    html(messagePage(originOf(c), heading, text, { href: "/account", label: "Your account" }), status);
  const suspended = (c: Context<E>): Response =>
    message(c, "You cannot post", "Your account is suspended. You can still manage or delete it from your account page.", 403);

  /** A clear 429 page for a posting limit. */
  const limited = (c: Context<E>, hit: LimitHit, isNew: boolean): Response => {
    const [heading, text] =
      hit === "pending"
        ? ["Too many items waiting", `You already have ${LIMITS.pendingPerUser} prices and comments waiting for review. Please wait until some have been checked.`]
        : hit === "user_day"
          ? isNew
            ? ["Daily limit reached", `New accounts can send ${LIMITS.pricesPerNewUserDay} price reports a day during their first day. Please try again tomorrow.`]
            : ["Daily limit reached", `You can send ${LIMITS.pricesPerUserDay} price reports a day. Please try again tomorrow.`]
          : ["Too many reports from your network", "Several reports have been sent from your network address today. Please try again tomorrow."];
    const res = message(c, heading, text, 429);
    res.headers.set("Retry-After", "3600");
    return res;
  };

  const tooLarge = (c: Context<E>, s: Session): Response =>
    withCookie(message(c, "Request too large", "Please shorten what you sent and try again. A photo can be up to 5 MB.", 413), s);

  /**
   * Session, Origin and CSRF for a POST; the form on success. `upload` (the price form
   * only) also accepts multipart/form-data up to MAX_UPLOAD_BODY, with an optional photo.
   */
  async function authedPost(c: Context<E>, upload = false): Promise<{ s: Session; form: URLSearchParams; photo: File | null } | Response> {
    if (c.req.header("origin") !== originOf(c)) return message(c, "Request refused", "That request did not come from this site. Please go back and try again.", 403);
    const s = await session(c);
    if (!s) return back("/auth/login");
    const multipart = upload && (c.req.header("content-type") ?? "").toLowerCase().startsWith("multipart/form-data");
    const declared = Number(c.req.header("content-length") ?? 0);
    // A browser always declares the length of a multipart body; without it we cannot bound it.
    if (declared > (multipart ? MAX_UPLOAD_BODY : MAX_BODY_BYTES) || (multipart && !declared)) return tooLarge(c, s);
    const form = new URLSearchParams();
    let photo: File | null = null;
    if (multipart) {
      try {
        const fd = await c.req.formData();
        for (const [k, v] of fd.entries()) {
          if (typeof v === "string") {
            if (v.length > MAX_BODY_BYTES) return tooLarge(c, s);
            form.append(k, v);
          } else if (k === "photo" && !photo) photo = v;
        }
      } catch {
        /* unreadable: empty form, fails the CSRF check below */
      }
    } else {
      let text = "";
      try {
        text = await c.req.text();
      } catch {
        /* unreadable: empty */
      }
      if (text.length > MAX_BODY_BYTES) return tooLarge(c, s);
      for (const [k, v] of new URLSearchParams(text)) form.append(k, v);
    }
    if (!timingSafeEqual(form.get("csrf") ?? "", await csrfFor(c, s))) return withCookie(message(c, "Request refused", "That request did not come from this site. Please go back and try again.", 403), s);
    return { s, form, photo };
  }

  async function brandNames(db: D1Database): Promise<string[]> {
    try {
      return (await db.prepare(`SELECT name FROM brands WHERE hidden_reason IS NULL ORDER BY name COLLATE NOCASE`).all<{ name: string }>()).results.map((b) => b.name);
    } catch {
      return [];
    }
  }

  async function renderForm(c: Context<E>, s: Session, values = emptyValues(), errors: string[] = [], status = 200, from?: { href: string; name: string }): Promise<Response> {
    return withCookie(
      html(
        priceFormPage(originOf(c), values, { csrf: await csrfFor(c, s), token: await makeToken(formSalt(c), Date.now()), brands: await brandNames(c.env.DB), photo: !!c.env.UGC, errors, back: from }),
        status,
      ),
      s,
    );
  }

  app.get("/contribute/price", async (c) => {
    const s = await session(c);
    if (!s) return back("/auth/login");
    if (s.user.status !== "active") return withCookie(suspended(c), s);
    const values = emptyValues();
    let from: { href: string; name: string } | undefined;
    const ref = c.req.query("ref") ?? "";
    if (/^[a-z0-9-]+\/[a-z0-9.-]{1,80}$/.test(ref)) {
      const r = await c.env.DB
        .prepare(`SELECT r.slug, r.ref_code, r.name, r.family, b.name AS brand FROM watch_references r JOIN brands b ON b.id = r.brand_id WHERE r.slug = ?`)
        .bind(ref)
        .first<{ slug: string; ref_code: string; name: string | null; family: string | null; brand: string }>();
      if (r) {
        values.brand = r.brand;
        values.reference = r.ref_code;
        values.model = r.name ?? r.family ?? "";
        from = { href: `/prices/${r.slug}`, name: `${r.brand} ${r.name ?? r.ref_code}` };
      }
    }
    return renderForm(c, s, values, [], 200, from);
  });

  app.post("/contribute/price", async (c) => {
    const a = await authedPost(c, true);
    if (a instanceof Response) return a;
    const { s, form } = a;
    // A photo only counts when the bucket is bound (the form does not offer the field otherwise).
    const photo = c.env.UGC && a.photo && a.photo.size > 0 ? a.photo : null;
    if (photo && photo.size > MAX_PHOTO_BYTES) return tooLarge(c, s);
    if (s.user.status !== "active") return withCookie(suspended(c), s);
    // A bot sees the same page a person would, and nothing is stored.
    if ((form.get("website") ?? "").trim() !== "") return back("/contribute/price/thanks", s.setCookie);
    const state = await checkToken(formSalt(c), form.get("t") ?? "", Date.now());
    if (state === "too_fast" || state === "invalid") return back("/contribute/price/thanks", s.setCookie);
    const values = readPriceForm(form);
    const v = validatePrice(values, Date.now());
    if (state === "expired" || !v.ok) return renderForm(c, s, values, state === "expired" && v.ok ? ["The form timed out. Please check it and send it again."] : v.ok ? [] : v.errors, 400);
    const ip = c.req.header("cf-connecting-ip") ?? "unknown";
    const ipHash = await sha256Hex(`${ip}:${salt(c)}`);
    let id = 0;
    let stored: { key: string; type: "image/jpeg" | "image/png" | "image/webp" } | undefined;
    try {
      const pending = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM user_prices WHERE user_id = ? AND status = 'pending'`).bind(s.user.id).first<{ n: number }>();
      if ((pending?.n ?? 0) >= MAX_PENDING) return withCookie(message(c, "Too many reports waiting", `You already have ${MAX_PENDING} reports waiting for review. Please wait until some have been checked.`, 429), s);
      const cfg = await loadSpamConfig(c.env.DB);
      const isNew = accountAgeMs(s.user.created_at, Date.now()) < cfg.newAccountHours * 3_600_000;
      const hit = await checkPriceLimits(c.env.DB, s.user.id, ipHash, isNew);
      if (hit) return withCookie(limited(c, hit, isNew), s);
      if (photo) {
        // Cheap checks are done: now the one pass over the bytes, then R2, then the row.
        const r = stripPhoto(new Uint8Array(await photo.arrayBuffer()));
        if (!r.ok) return renderForm(c, s, values, [r.error], 400);
        stored = { key: newPhotoKey(), type: r.type };
        await c.env.UGC!.put(stored.key, r.bytes, { httpMetadata: { contentType: r.type } });
      }
      id = await insertPrice(c.env.DB, s.user.id, v.clean, ipHash, stored, await priceFlags(c.env.DB, s.user, v.clean, Date.now()));
    } catch (e) {
      if (stored) await deletePhoto(c.env.UGC, stored.key); // do not leave an orphan object
      console.error("price store failed", e);
      return withCookie(message(c, "Unavailable", "We could not save your report just now. Please try again later.", 503), s);
    }
    deps.waitUntil(c, scoreItem(c.env, "user_prices", id, priceText(v.clean)));
    return back("/contribute/price/thanks", s.setCookie);
  });

  app.get("/contribute/price/thanks", async (c) => {
    const s = await session(c);
    if (!s) return back("/auth/login");
    return withCookie(html(priceThanksPage(originOf(c))), s);
  });

  app.post("/account/prices/:id/withdraw", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    const id = /^[1-9]\d{0,9}$/.test(c.req.param("id")) ? Number(c.req.param("id")) : 0;
    const ok = id ? await withdrawPrice(c.env.DB, a.s.user.id, id, c.env.UGC) : false;
    if (!ok) return withCookie(message(c, "Nothing changed", "That report does not exist or is no longer pending."), a.s);
    return back("/account?done=withdrawn", a.s.setCookie);
  });
}

/** A reader may have this many reports waiting at once (the spam unit adds daily limits). */
export const MAX_PENDING = 20;
