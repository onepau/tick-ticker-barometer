/**
 * /discuss/<brand>/<ref>: the comment form and the reader's own comments, plus edit,
 * delete and report. Behind UGC_ENABLED and PRICES_PUBLIC (404 otherwise, also when the
 * reference itself is not public). Per-reader and every POST: no-store, noindex.
 * Cached pages never come here; they only link here.
 */
import type { Context, Hono } from "hono";
import {
  getPublicReference,
  pricesEnabled,
  type PublicReference,
} from "@baromontres/shared/price-public";
import type { RegistryEnv } from "../app.ts";
import { MAX_BODY_BYTES, checkToken, makeToken } from "../contact.ts";
import { authSecret, effectiveEnv, ugcEnabled } from "../auth/config.ts";
import { hmacHex, sha256Hex, timingSafeEqual } from "../auth/crypto.ts";
import { loadSession, readCookie, type Session } from "../auth/session.ts";
import { purgeReference } from "../comments/purge.ts";
import {
  countApproved,
  createComment,
  deleteOwn,
  editComment,
  getOwn,
  listApproved,
  listOwn,
  reportComment,
} from "../comments/store.ts";
import { cleanBody } from "../comments/text.ts";
import { scoreItem } from "../ugc/ai.ts";
import { commentFlags } from "../ugc/screen.ts";
import {
  discussPage,
  editPage,
  messagePage,
  reportPage,
} from "../render/comments.ts";
import { referenceTitle } from "../render/price-pages.ts";
import type { Page } from "../render/pages.ts";

type E = { Bindings: RegistryEnv };

export interface DiscussDeps {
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

const positiveId = (s: string | undefined): number | null =>
  s && /^[1-9]\d{0,9}$/.test(s) ? Number(s) : null;

export function registerDiscussRoutes(app: Hono<E>, deps: DiscussDeps): void {
  const { originOf } = deps;

  // DEV_MODE counts only on a local host, as for /auth.
  app.use("/discuss/*", async (c, next) => {
    c.env = effectiveEnv(c.env, new URL(c.req.url).hostname);
    return next();
  });
  // Master switch, then the price flag: comments live only where the reference page is public.
  app.use("/discuss/*", async (c, next) =>
    ugcEnabled(c.env) && pricesEnabled(c.env) ? next() : deps.notFound(c),
  );

  const html = (page: Page, status = 200, cookie?: string): Response => {
    const res = new Response(page.html, { status, headers: HEADERS });
    if (cookie) res.headers.append("Set-Cookie", cookie);
    return res;
  };
  const redirect = (to: string, cookie?: string): Response => {
    const h = new Headers({ Location: to, "Cache-Control": "no-store" });
    if (cookie) h.append("Set-Cookie", cookie);
    return new Response(null, { status: 303, headers: h });
  };

  const secret = (c: Context<E>): string => authSecret(c.env) ?? "";
  const formSalt = (c: Context<E>): string => `${secret(c)}:comment`;
  const csrfFor = (c: Context<E>, s: Session): Promise<string> =>
    hmacHex(secret(c), `csrf:${s.id}`);
  const unavailable = (c: Context<E>): Response =>
    html(
      messagePage(
        originOf(c),
        "Comments unavailable",
        "Comments are not available just now. Please try again later.",
        { href: "/brands", label: "Browse the registry" },
      ),
      503,
    );

  async function session(c: Context<E>): Promise<Session | null> {
    return loadSession(
      c.env.DB,
      readCookie(c.req.header("cookie")),
      Math.floor(Date.now() / 1000),
    );
  }

  async function refOf(c: Context<E>): Promise<PublicReference | null> {
    const { brand, ref } = c.req.param();
    return getPublicReference(c.env.DB, `${brand}/${ref}`);
  }

  /** Reference + signed-in session, or the response to send instead. */
  async function context(
    c: Context<E>,
  ): Promise<{ ref: PublicReference; s: Session } | Response> {
    if (!authSecret(c.env)) return unavailable(c);
    let ref: PublicReference | null;
    try {
      ref = await refOf(c);
    } catch {
      return unavailable(c);
    }
    if (!ref) return deps.notFound(c);
    const s = await session(c);
    if (!s) return redirect("/auth/login");
    return { ref, s };
  }

  async function readForm(
    c: Context<E>,
  ): Promise<URLSearchParams | "too_large"> {
    if (Number(c.req.header("content-length") ?? 0) > MAX_BODY_BYTES)
      return "too_large";
    let text = "";
    try {
      text = await c.req.text();
    } catch {
      /* unreadable: treated as empty */
    }
    return text.length > MAX_BODY_BYTES
      ? "too_large"
      : new URLSearchParams(text);
  }

  /** Context + Origin + CSRF for a state-changing POST. */
  async function authedPost(
    c: Context<E>,
  ): Promise<
    { ref: PublicReference; s: Session; form: URLSearchParams } | Response
  > {
    const x = await context(c);
    if (x instanceof Response) return x;
    const refuse = (status: number, heading: string, text: string) =>
      html(
        messagePage(originOf(c), heading, text, {
          href: `/prices/${x.ref.slug}`,
          label: "Back to the price page",
        }),
        status,
        x.s.setCookie,
      );
    if (c.req.header("origin") !== originOf(c))
      return refuse(
        403,
        "Request refused",
        "That request did not come from this site. Please go back and try again.",
      );
    const form = await readForm(c);
    if (form === "too_large")
      return refuse(
        413,
        "Request too large",
        "Please shorten what you sent and try again.",
      );
    if (!timingSafeEqual(form.get("csrf") ?? "", await csrfFor(c, x.s)))
      return refuse(
        403,
        "Request refused",
        "That request could not be checked. Please go back and try again.",
      );
    return { ...x, form };
  }

  const canPost = (s: Session): boolean => s.user.status === "active";
  const noPost = (c: Context<E>, ref: PublicReference, s: Session): Response =>
    html(
      messagePage(
        originOf(c),
        "Comments are closed for your account",
        "Your account cannot post, edit or report comments at the moment.",
        { href: `/prices/${ref.slug}`, label: "Back to the price page" },
      ),
      403,
      s.setCookie,
    );

  const purge = async (c: Context<E>, ref: PublicReference): Promise<void> => {
    const origins = [originOf(c), new URL(c.req.url).origin];
    try {
      deps.waitUntil(
        c,
        purgeReference(
          origins,
          ref.slug,
          await countApproved(c.env.DB, ref.id),
        ),
      );
    } catch {
      /* the page refreshes within 5 minutes anyway */
    }
  };

  async function show(
    c: Context<E>,
    ref: PublicReference,
    s: Session,
    extra: {
      notice?: string;
      errors?: string[];
      draft?: string;
      status?: number;
    } = {},
  ): Promise<Response> {
    const own = await listOwn(c.env.DB, ref.id, s.user.id);
    const page = discussPage(originOf(c), {
      ref,
      title: referenceTitle(ref),
      canPost: canPost(s),
      csrf: await csrfFor(c, s),
      token: await makeToken(formSalt(c), Date.now()),
      own,
      notice: extra.notice,
      errors: extra.errors,
      draft: extra.draft,
    });
    return html(page, extra.status ?? 200, s.setCookie);
  }

  const NOTICES: Record<string, string> = {
    sent: "Thank you. Your comment is waiting to be read and will appear once approved.",
    edited: "Your comment has been updated and will be read again.",
    deleted: "Your comment has been deleted.",
    reported: "Thank you. Your report has been recorded.",
    duplicate: "You have already reported that comment.",
  };

  app.get("/discuss/:brand/:ref", async (c) => {
    const x = await context(c);
    if (x instanceof Response) return x;
    try {
      return await show(c, x.ref, x.s, {
        notice: NOTICES[c.req.query("done") ?? ""],
      });
    } catch {
      return unavailable(c);
    }
  });

  app.post("/discuss/:brand/:ref", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    const { ref, s, form } = a;
    if (!canPost(s)) return noPost(c, ref, s);
    // Honeypot: a bot sees the same thank-you a person would, and nothing is stored.
    if ((form.get("website") ?? "").trim() !== "")
      return redirect(`/discuss/${ref.slug}?done=sent`, s.setCookie);
    const again = (errors: string[], status = 400) =>
      show(c, ref, s, { errors, draft: form.get("body") ?? "", status });
    const tokenState = await checkToken(
      formSalt(c),
      form.get("t") ?? "",
      Date.now(),
    );
    if (tokenState === "invalid")
      return again(["The form could not be checked. Please try again."]);
    if (tokenState === "too_fast")
      return again([
        "That was very quick. Please wait a moment and press the button again.",
      ]);
    if (tokenState === "expired")
      return again([
        "The form timed out. Please check your comment and send it again.",
      ]);
    const body = cleanBody(form.get("body"));
    if (!body.ok) return again([body.error]);
    try {
      const r = await createComment(c.env.DB, {
        userId: s.user.id,
        referenceId: ref.id,
        body: body.body,
        spamFlags: await commentFlags(c.env.DB, s.user, body.body, Date.now()),
        ipHash: await sha256Hex(
          `${c.req.header("cf-connecting-ip") ?? "unknown"}:${secret(c)}`,
        ),
      });
      if (r.kind === "too_many_pending")
        return again(
          [
            "You have several comments waiting to be read. Please wait until they have been reviewed.",
          ],
          429,
        );
      if (r.kind === "daily_limit")
        return again(
          [
            "You have posted a lot of comments today. Please try again tomorrow.",
          ],
          429,
        );
      deps.waitUntil(c, scoreItem(c.env, "comments", r.id, body.body));
    } catch (e) {
      console.error(
        "comment store failed",
        e instanceof Error ? e.message : "error",
      );
      return unavailable(c);
    }
    return redirect(`/discuss/${ref.slug}?done=sent`, s.setCookie);
  });

  // ── Edit own ───────────────────────────────────────────────────────────────
  app.get("/discuss/:brand/:ref/edit/:id", async (c) => {
    const x = await context(c);
    if (x instanceof Response) return x;
    if (!canPost(x.s)) return noPost(c, x.ref, x.s);
    const id = positiveId(c.req.param("id"));
    const own = id
      ? await getOwn(c.env.DB, id, x.s.user.id, x.ref.id).catch(() => null)
      : null;
    if (!own) return deps.notFound(c);
    return html(
      editPage(originOf(c), x.ref, own, await csrfFor(c, x.s)),
      200,
      x.s.setCookie,
    );
  });

  app.post("/discuss/:brand/:ref/edit/:id", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    if (!canPost(a.s)) return noPost(c, a.ref, a.s);
    const id = positiveId(c.req.param("id"));
    const own = id
      ? await getOwn(c.env.DB, id, a.s.user.id, a.ref.id).catch(() => null)
      : null;
    if (!id || !own) return deps.notFound(c);
    const body = cleanBody(a.form.get("body"));
    if (!body.ok)
      return html(
        editPage(
          originOf(c),
          a.ref,
          own,
          await csrfFor(c, a.s),
          [body.error],
          a.form.get("body") ?? "",
        ),
        400,
        a.s.setCookie,
      );
    const r = await editComment(
      c.env.DB,
      id,
      a.s.user.id,
      body.body,
      await commentFlags(c.env.DB, a.s.user, body.body, Date.now(), id),
    );
    if (!r.ok) return deps.notFound(c);
    deps.waitUntil(c, scoreItem(c.env, "comments", id, body.body));
    if (r.wasApproved) await purge(c, a.ref);
    return redirect(`/discuss/${a.ref.slug}?done=edited`, a.s.setCookie);
  });

  // ── Delete own ─────────────────────────────────────────────────────────────
  app.post("/discuss/:brand/:ref/delete/:id", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    const id = positiveId(c.req.param("id"));
    const r = id
      ? await deleteOwn(c.env.DB, id, a.s.user.id).catch(() => ({
          ok: false,
          wasApproved: false,
        }))
      : { ok: false, wasApproved: false };
    if (!r.ok) return deps.notFound(c);
    if (r.wasApproved) await purge(c, a.ref);
    return redirect(`/discuss/${a.ref.slug}?done=deleted`, a.s.setCookie);
  });

  // ── Report ─────────────────────────────────────────────────────────────────
  app.get("/discuss/:brand/:ref/report/:id", async (c) => {
    const x = await context(c);
    if (x instanceof Response) return x;
    if (!canPost(x.s)) return noPost(c, x.ref, x.s);
    const id = positiveId(c.req.param("id"));
    let found = null;
    if (id) {
      try {
        found = await findApproved(c.env.DB, x.ref.id, id);
      } catch {
        return unavailable(c);
      }
    }
    if (!found)
      return html(
        messagePage(
          originOf(c),
          "Comment not found",
          "That comment is no longer on the page.",
          { href: `/prices/${x.ref.slug}`, label: "Back to the price page" },
        ),
        404,
        x.s.setCookie,
      );
    return html(
      reportPage(originOf(c), x.ref, found, await csrfFor(c, x.s)),
      200,
      x.s.setCookie,
    );
  });

  app.post("/discuss/:brand/:ref/report/:id", async (c) => {
    const a = await authedPost(c);
    if (a instanceof Response) return a;
    if (!canPost(a.s)) return noPost(c, a.ref, a.s);
    const id = positiveId(c.req.param("id"));
    if (!id) return deps.notFound(c);
    const reason = (a.form.get("reason") ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 200);
    let r;
    try {
      r = await reportComment(c.env.DB, id, a.ref.id, a.s.user.id, reason);
    } catch {
      return unavailable(c);
    }
    const back = (text: string, status = 200) =>
      html(
        messagePage(originOf(c), "Report", text, {
          href: `/prices/${a.ref.slug}`,
          label: "Back to the price page",
        }),
        status,
        a.s.setCookie,
      );
    switch (r.kind) {
      case "reported":
        if (r.hidden) await purge(c, a.ref);
        return redirect(`/discuss/${a.ref.slug}?done=reported`, a.s.setCookie);
      case "duplicate":
        return redirect(`/discuss/${a.ref.slug}?done=duplicate`, a.s.setCookie);
      case "own":
        return back(
          "You cannot report your own comment. You can edit or delete it from the comment page.",
          400,
        );
      case "daily_limit":
        return back(
          "You have sent a lot of reports today. Please try again tomorrow.",
          429,
        );
      default:
        return back("That comment is no longer on the page.", 404);
    }
  });
}

async function findApproved(db: D1Database, referenceId: number, id: number) {
  const r = await db
    .prepare(
      `SELECT c.id, c.created_at, c.edited_at, c.body,
              CASE WHEN u.id IS NULL OR u.status = 'deleted' THEN 'Deleted reader' ELSE u.display_name END AS author
         FROM comments c LEFT JOIN users u ON u.id = c.user_id
        WHERE c.id = ? AND c.reference_id = ? AND c.status = 'approved' AND (u.id IS NULL OR u.status NOT IN ('suspended', 'banned'))`,
    )
    .bind(id, referenceId)
    .first<{
      id: number;
      created_at: string;
      edited_at: string | null;
      body: string;
      author: string;
    }>();
  return r;
}
