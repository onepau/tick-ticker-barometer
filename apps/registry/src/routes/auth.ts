/**
 * Accounts: /auth/*, /account*, plus the static /privacy and /terms.
 *
 * Everything here except /privacy and /terms answers 404 unless UGC_ENABLED="1". Every
 * response that depends on the visitor, and every POST, is no-store; cached pages never
 * read the session cookie.
 */
import type { Context, Hono } from "hono";
import type { RegistryEnv } from "../app.ts";
import { MAX_BODY_BYTES, checkToken, makeToken } from "../contact.ts";
import { DELETE_PHRASE, deleteAccount, exportAccount, renameUser } from "../auth/account.ts";
import { authSecret, devMode, effectiveEnv, ugcEnabled } from "../auth/config.ts";
import { hmacHex, timingSafeEqual, TOKEN_SHAPE } from "../auth/crypto.ts";
import { completeSignIn, consumeToken, hashEmail, peekToken, requestRegistration, requestSignIn, type RequestContext, type RequestOutcome } from "../auth/service.ts";
import { clearCookieHeader, createSession, endAllSessions, endSession, loadSession, readCookie, type Session } from "../auth/session.ts";
import { verifyTurnstile, type TurnstileAction } from "../auth/turnstile.ts";
import { cleanDisplayName, normaliseEmail } from "../auth/validate.ts";
import { createMailer } from "../mail/index.ts";
import { accountPage, checkEmailPage, loginPage, messagePage, registerPage, verifyPage, type TurnstileWidget } from "../render/auth.ts";
import { privacyPage, termsPage } from "../render/legal.ts";
import type { Page } from "../render/pages.ts";
import { mySubmissionsSection } from "../render/contribute.ts";
import { listMine } from "../ugc/prices.ts";
import { setNotify } from "../ugc/notify.ts";

type E = { Bindings: RegistryEnv };

export interface AuthDeps {
  originOf: (c: Context<E>) => string;
  notFound: (c: Context<E>) => Response;
  waitUntil: (c: Context<E>, p: Promise<unknown>) => void;
  /** The cached-page helper from app.ts, for the static legal pages. */
  cached: (c: Context<E>, build: () => Promise<Page | null>) => Promise<Response>;
}

const NO_STORE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex",
};

type FormResult = { form: URLSearchParams } | { tooLarge: true };

export function registerAuthRoutes(app: Hono<E>, deps: AuthDeps): void {
  const { originOf } = deps;

  // ── Always on ────────────────────────────────────────────────────────────
  app.get("/privacy", (c) => deps.cached(c, async () => privacyPage(originOf(c))));
  app.get("/terms", (c) => deps.cached(c, async () => termsPage(originOf(c))));

  // ── Behind the master switch ─────────────────────────────────────────────
  // First: DEV_MODE only counts on a local host (see effectiveEnv).
  const devGuard = async (c: Context<E>, next: () => Promise<void>) => {
    c.env = effectiveEnv(c.env, new URL(c.req.url).hostname);
    return next();
  };
  app.use("/auth/*", devGuard);
  app.use("/account", devGuard);
  app.use("/account/*", devGuard);

  const gate = async (c: Context<E>, next: () => Promise<void>) => {
    if (!ugcEnabled(c.env)) return deps.notFound(c);
    return next();
  };
  app.use("/auth/*", gate);
  app.use("/account", gate);
  app.use("/account/*", gate);

  const html = (page: Page, status = 200, extra: Record<string, string> = {}): Response =>
    new Response(page.html, { status, headers: { ...NO_STORE_HEADERS, ...extra } });
  const redirect = (to: string, cookie?: string): Response => {
    const h = new Headers({ Location: to, "Cache-Control": "no-store" });
    if (cookie) h.append("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers: h });
  };
  const withCookie = (res: Response, cookie?: string): Response => {
    if (cookie) res.headers.append("Set-Cookie", cookie);
    return res;
  };

  const unavailable = (c: Context<E>): Response =>
    html(messagePage(originOf(c), "Accounts unavailable", "Sign-in is not available just now. Please try again later.", { href: "/brands", label: "Browse the registry" }), 503);

  const salt = (c: Context<E>): string => authSecret(c.env) ?? "";
  const formSalt = (c: Context<E>): string => `${salt(c)}:form`;
  const ipOf = (c: Context<E>): string => c.req.header("cf-connecting-ip") ?? "unknown";
  const widget = (c: Context<E>, action: TurnstileAction): TurnstileWidget | undefined =>
    c.env.TURNSTILE_SITE_KEY && !devMode(c.env) ? { siteKey: c.env.TURNSTILE_SITE_KEY, action } : undefined;

  // Not usable at all without a secret (outside dev mode): fail closed.
  app.use("/auth/*", async (c, next) => (authSecret(c.env) ? next() : unavailable(c)));
  app.use("/account", async (c, next) => (authSecret(c.env) ? next() : unavailable(c)));
  app.use("/account/*", async (c, next) => (authSecret(c.env) ? next() : unavailable(c)));

  /** A POST's Origin must be this site. A missing Origin is refused too. */
  const originOk = (c: Context<E>): boolean => c.req.header("origin") === originOf(c);
  const forbidden = (c: Context<E>): Response =>
    html(messagePage(originOf(c), "Request refused", "That request did not come from this site. Please go back and try again.", { href: "/account", label: "Your account" }), 403);

  async function readForm(c: Context<E>): Promise<FormResult> {
    if (Number(c.req.header("content-length") ?? 0) > MAX_BODY_BYTES) return { tooLarge: true };
    let text = "";
    try {
      text = await c.req.text();
    } catch {
      /* unreadable: treated as empty */
    }
    if (text.length > MAX_BODY_BYTES) return { tooLarge: true };
    return { form: new URLSearchParams(text) };
  }
  const tooLarge = (c: Context<E>): Response =>
    html(messagePage(originOf(c), "Request too large", "Please shorten what you sent and try again."), 413);

  const csrfFor = (c: Context<E>, s: Session): Promise<string> => hmacHex(salt(c), `csrf:${s.id}`);

  async function session(c: Context<E>): Promise<Session | null> {
    return loadSession(c.env.DB, readCookie(c.req.header("cookie")), Math.floor(Date.now() / 1000));
  }

  /** Session + Origin + CSRF token for a state-changing POST. */
  async function authedPost(c: Context<E>): Promise<{ s: Session; form: URLSearchParams } | Response> {
    if (!originOk(c)) return forbidden(c);
    const s = await session(c);
    if (!s) return redirect("/auth/login");
    const f = await readForm(c);
    if ("tooLarge" in f) return withCookie(tooLarge(c), s.setCookie);
    const sent = f.form.get("csrf") ?? "";
    if (!timingSafeEqual(sent, await csrfFor(c, s))) return withCookie(forbidden(c), s.setCookie);
    return { s, form: f.form };
  }

  const requestContext = (c: Context<E>): RequestContext => ({
    db: c.env.DB,
    salt: salt(c),
    origin: originOf(c),
    ip: ipOf(c),
    now: Date.now(),
  });

  // ── Register and sign in ─────────────────────────────────────────────────
  app.get("/auth/register", async (c) =>
    html(registerPage(originOf(c), await makeToken(formSalt(c), Date.now()), { email: "", name: "" }, [], widget(c, "register"))),
  );
  app.get("/auth/login", async (c) =>
    html(loginPage(originOf(c), await makeToken(formSalt(c), Date.now()), "", [], widget(c, "login"))),
  );

  /** Shared by both forms: Origin, size, honeypot, timing token, Turnstile. Returns the form or a response. */
  async function guardPublicForm(
    c: Context<E>,
    action: TurnstileAction,
    again: (errors: string[], status: number, form: URLSearchParams) => Promise<Response>,
  ): Promise<URLSearchParams | Response> {
    if (!originOk(c)) return forbidden(c);
    const f = await readForm(c);
    if ("tooLarge" in f) return tooLarge(c);
    const form = f.form;
    // Honeypot: a bot sees the same page a person would.
    if ((form.get("website") ?? "").trim() !== "") return html(checkEmailPage(originOf(c)));
    const state = await checkToken(formSalt(c), form.get("t") ?? "", Date.now());
    if (state === "invalid") return again(["The form could not be checked. Please try again."], 400, form);
    if (state === "too_fast") return again(["That was very quick. Please wait a moment and press the button again."], 400, form);
    if (state === "expired") return again(["The form timed out. Please check it and send it again."], 400, form);
    const ts = await verifyTurnstile(c.env, form.get("cf-turnstile-response"), ipOf(c), { hostname: new URL(originOf(c)).hostname, action });
    if (ts === "unavailable") return unavailable(c);
    if (ts === "failed") return again(["We could not confirm that you are a person. Please try again."], 400, form);
    return form;
  }

  /** Turns a service outcome into the response, sending mail after the response in waitUntil. */
  function respond(c: Context<E>, outcome: RequestOutcome, again: (errors: string[], status: number) => Promise<Response>): Response | Promise<Response> {
    switch (outcome.kind) {
      case "ip_limited":
        return html(messagePage(originOf(c), "Too many requests", "Please wait a while before trying again."), 429, { "Retry-After": "3600" });
      case "mail_capped":
        return html(messagePage(originOf(c), "Please try again tomorrow", "We cannot send any more sign-in emails today."), 503, { "Retry-After": "3600" });
      case "name_taken":
        return again(["That display name is already taken. Please choose another, or sign in if it is yours."], 400);
      default: {
        if (outcome.mail) {
          const mailer = createMailer(c.env);
          const mail = outcome.mail;
          if (mailer) deps.waitUntil(c, mailer.send(mail).catch((e) => console.error("mail failed", e instanceof Error ? e.message : "error")));
        }
        return html(checkEmailPage(originOf(c)));
      }
    }
  }

  app.post("/auth/register", async (c) => {
    if (!createMailer(c.env)) return unavailable(c);
    const redo = async (errors: string[], status: number, form?: URLSearchParams) =>
      html(registerPage(originOf(c), await makeToken(formSalt(c), Date.now()), { email: form?.get("email") ?? "", name: form?.get("display_name") ?? "" }, errors, widget(c, "register")), status);
    const g = await guardPublicForm(c, "register", (e, s, f) => redo(e, s, f));
    if (g instanceof Response) return g;
    const errors: string[] = [];
    const email = normaliseEmail(g.get("email"));
    if (!email) errors.push("That email address does not look right.");
    const name = cleanDisplayName(g.get("display_name"));
    if (!name.ok) errors.push(name.error);
    if (g.get("terms") !== "1") errors.push("Please tick the box to accept the terms and the privacy notice.");
    if (errors.length || !email || !name.ok) return redo(errors, 400, g);
    return respond(c, await requestRegistration(requestContext(c), email, name.name), (e, s) => redo(e, s, g));
  });

  app.post("/auth/login", async (c) => {
    if (!createMailer(c.env)) return unavailable(c);
    const redo = async (errors: string[], status: number, form?: URLSearchParams) =>
      html(loginPage(originOf(c), await makeToken(formSalt(c), Date.now()), form?.get("email") ?? "", errors, widget(c, "login")), status);
    const g = await guardPublicForm(c, "login", (e, s, f) => redo(e, s, f));
    if (g instanceof Response) return g;
    const email = normaliseEmail(g.get("email"));
    if (!email) return redo(["That email address does not look right."], 400, g);
    return respond(c, await requestSignIn(requestContext(c), email), (e, s) => redo(e, s, g));
  });

  // ── The emailed link ─────────────────────────────────────────────────────
  const invalidLink = (c: Context<E>): Response =>
    html(messagePage(originOf(c), "This link cannot be used", "It has expired or has already been used. Request a new one and try again."), 400, { "Referrer-Policy": "no-referrer" });

  // GET never uses the token up (mail scanners prefetch links); the confirm button POSTs.
  app.get("/auth/verify", async (c) => {
    const token = c.req.query("token") ?? "";
    if (!TOKEN_SHAPE.test(token) || !(await peekToken(c.env.DB, token, Date.now()))) return invalidLink(c);
    return html(verifyPage(originOf(c), token), 200, { "Referrer-Policy": "no-referrer" });
  });

  app.post("/auth/verify", async (c) => {
    if (!originOk(c)) return forbidden(c);
    const f = await readForm(c);
    if ("tooLarge" in f) return tooLarge(c);
    const token = f.form.get("token") ?? "";
    if (!TOKEN_SHAPE.test(token)) return invalidLink(c);
    const used = await consumeToken(c.env.DB, token, Date.now());
    if (!used || !(await completeSignIn(c.env.DB, used.userId))) return invalidLink(c);
    const { cookie } = await createSession(c.env.DB, used.userId, Math.floor(Date.now() / 1000));
    return redirect("/account", cookie);
  });

  // ── Signed-in pages ──────────────────────────────────────────────────────
  app.get("/account", async (c) => {
    const s = await session(c);
    if (!s) return redirect("/auth/login");
    const done = c.req.query("done");
    const notice = done === "name" ? "Your display name has been changed." : done === "withdrawn" ? "Your report has been withdrawn." : done === "notify" ? "Your notice setting has been saved." : "";
    const csrf = await csrfFor(c, s);
    // Reader prices (migration 0014): a missing table leaves the section out rather than failing the page.
    const mine = await listMine(c.env.DB, s.user.id).then((rows) => mySubmissionsSection(rows, csrf), () => "");
    return withCookie(html(accountPage(originOf(c), s.user, csrf, notice, [], mine)), s.setCookie);
  });

  app.get("/account/export", async (c) => {
    const s = await session(c);
    if (!s) return redirect("/auth/login");
    const body = JSON.stringify(await exportAccount(c.env.DB, s.user, new Date()), null, 2);
    return withCookie(
      new Response(body, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="tick-ticker-account.json"',
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      }),
      s.setCookie,
    );
  });

  app.post("/account/name", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    const r = await renameUser(c.env.DB, a.s.user.id, a.form.get("display_name"));
    if (r.ok) return redirect("/account?done=name", a.s.setCookie);
    return withCookie(html(accountPage(originOf(c), a.s.user, await csrfFor(c, a.s), "", [r.error]), 400), a.s.setCookie);
  });

  app.post("/account/notify", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    await setNotify(c.env.DB, a.s.user.id, a.form.get("notify") === "1");
    return redirect("/account?done=notify", a.s.setCookie);
  });

  app.post("/auth/logout", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    await endSession(c.env.DB, a.s.id);
    return redirect("/auth/login", clearCookieHeader());
  });

  app.post("/auth/logout-all", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    await endAllSessions(c.env.DB, a.s.user.id);
    return redirect("/auth/login", clearCookieHeader());
  });

  app.post("/account/delete", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    if ((a.form.get("confirm") ?? "").trim().toLowerCase() !== DELETE_PHRASE)
      return withCookie(
        html(accountPage(originOf(c), a.s.user, await csrfFor(c, a.s), "", [`To delete your account, type “${DELETE_PHRASE}” exactly.`]), 400),
        a.s.setCookie,
      );
    const emailHash = a.s.user.email ? await hashEmail(a.s.user.email, salt(c)) : null;
    await deleteAccount(c.env.DB, a.s.user, emailHash, c.env.UGC);
    return html(messagePage(originOf(c), "Account deleted", `Your account has been deleted. Anything you posted has been removed or shown as from “a reader”.`, { href: "/brands", label: "Back to the registry" }), 200, { "Set-Cookie": clearCookieHeader() });
  });
}
