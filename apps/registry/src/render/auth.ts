/** Pages for registration, sign-in and the account. Every page is noindex and served no-store. */
import { crumbs, escapeHtml, layout } from "./html.ts";
import type { Page } from "./pages.ts";
import { DELETE_PHRASE } from "../auth/account.ts";
import { NAME_MAX, NAME_MIN } from "../auth/validate.ts";
import type { SessionUser } from "../auth/session.ts";

const shell = (origin: string, title: string, canonical: string, body: string, bodyEnd?: string): Page => ({
  html: layout(origin, { title, description: title, canonical, noindex: true, bodyEnd }, body),
});

const errorBlock = (errors: string[]): string =>
  errors.length
    ? `<div class="note" role="alert"><strong>Please check the form.</strong><ul>${errors.map((e) => `<li>${escapeHtml(e)}</li>`).join("")}</ul></div>`
    : "";

export interface TurnstileWidget {
  siteKey: string;
  /** Checked against siteverify's `action`; see auth/turnstile.ts. */
  action: string;
}

const turnstileHtml = (w?: TurnstileWidget): string =>
  w ? `<div class="cf-turnstile" data-sitekey="${escapeHtml(w.siteKey)}" data-action="${escapeHtml(w.action)}"></div>` : "";
const turnstileScript = (w?: TurnstileWidget): string | undefined =>
  w ? `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : undefined;

const honeypot = `<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>`;

export function registerPage(origin: string, token: string, v: { email: string; name: string }, errors: string[] = [], w?: TurnstileWidget): Page {
  return shell(
    origin,
    "Create an account",
    "/auth/register",
    `${crumbs([{ name: "Create an account" }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">Create an account</h1>
    <p class="lead">There is no password. We email you a link to confirm your address, and the same way to sign in later.</p>
  </header>
  ${errorBlock(errors)}
  <form class="contact" method="post" action="/auth/register">
    <label>Email <span class="muted">(never shown to anyone)</span><input name="email" type="email" maxlength="254" autocomplete="email" required value="${escapeHtml(v.email)}"></label>
    <label>Display name <span class="muted">(public, ${NAME_MIN} to ${NAME_MAX} characters)</span><input name="display_name" maxlength="${NAME_MAX + 10}" autocomplete="nickname" required value="${escapeHtml(v.name)}"></label>
    <label style="flex-direction:row;gap:8px;align-items:flex-start"><input type="checkbox" name="terms" value="1" required style="margin-top:4px"><span>I have read the <a href="/terms">terms</a> and the <a href="/privacy">privacy notice</a>.</span></label>
    ${honeypot}
    <input type="hidden" name="t" value="${escapeHtml(token)}">
    ${turnstileHtml(w)}
    <button type="submit">Email me a link</button>
  </form>
  <p class="small">Already registered? <a href="/auth/login">Sign in</a>.</p>`,
    turnstileScript(w),
  );
}

export function loginPage(origin: string, token: string, email: string, errors: string[] = [], w?: TurnstileWidget): Page {
  return shell(
    origin,
    "Sign in",
    "/auth/login",
    `${crumbs([{ name: "Sign in" }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">Sign in</h1>
    <p class="lead">Enter your email address and we will send you a sign-in link.</p>
  </header>
  ${errorBlock(errors)}
  <form class="contact" method="post" action="/auth/login">
    <label>Email<input name="email" type="email" maxlength="254" autocomplete="email" required value="${escapeHtml(email)}"></label>
    ${honeypot}
    <input type="hidden" name="t" value="${escapeHtml(token)}">
    ${turnstileHtml(w)}
    <button type="submit">Email me a link</button>
  </form>
  <p class="small">New here? <a href="/auth/register">Create an account</a>.</p>`,
    turnstileScript(w),
  );
}

/** The one answer to a register or sign-in request, whatever the address. */
export function checkEmailPage(origin: string): Page {
  return shell(
    origin,
    "Check your email",
    "/auth/login",
    `${crumbs([{ name: "Check your email" }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">Check your email</h1>
    <p class="lead">If that address can be used, we have sent a link to it. The link works once and expires in 15 minutes.</p>
    <p class="small">Nothing there after a few minutes? Look in your spam folder, then wait a little before asking again.</p>
  </header>`,
  );
}

export function messagePage(origin: string, heading: string, text: string, back = { href: "/auth/login", label: "Back to sign in" }): Page {
  return shell(
    origin,
    heading,
    back.href,
    `${crumbs([{ name: heading }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">${escapeHtml(heading)}</h1>
    <p class="lead">${escapeHtml(text)}</p>
    <p><a href="${escapeHtml(back.href)}">${escapeHtml(back.label)} →</a></p>
  </header>`,
  );
}

/** What the emailed link opens. A GET never uses the token up; only this form's POST does. */
export function verifyPage(origin: string, token: string): Page {
  return shell(
    origin,
    "Confirm",
    "/auth/login",
    `${crumbs([{ name: "Confirm" }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">Confirm and sign in</h1>
    <p class="lead">Press the button to finish. We ask for this extra step so that email scanners opening the link cannot use it up.</p>
  </header>
  <form class="contact" method="post" action="/auth/verify">
    <input type="hidden" name="token" value="${escapeHtml(token)}">
    <button type="submit">Confirm and sign in</button>
  </form>`,
  );
}

export function accountPage(origin: string, user: SessionUser, csrf: string, notice = "", errors: string[] = [], extra = ""): Page {
  const c = `<input type="hidden" name="csrf" value="${escapeHtml(csrf)}">`;
  return shell(
    origin,
    "Your account",
    "/account",
    `${crumbs([{ name: "Your account" }])}
  <header class="page-head"><span class="eyebrow">Account</span>
    <h1 class="display">Your account</h1>
    <p class="lead">Signed in as <strong>${escapeHtml(user.display_name)}</strong> (${escapeHtml(user.email ?? "")}).${user.status === "suspended" ? " This account is suspended: you cannot post, but you can manage or delete it." : ""}</p>
  </header>
  ${notice ? `<div class="note" role="status">${escapeHtml(notice)}</div>` : ""}
  ${errorBlock(errors)}
  <h2>Display name</h2>
  <form class="contact" method="post" action="/account/name">${c}
    <label>Name shown with your contributions<input name="display_name" maxlength="${NAME_MAX + 10}" required value="${escapeHtml(user.display_name)}"></label>
    <button type="submit">Change name</button>
  </form>
  ${extra}
  <h2>Email notices</h2>
  <form class="contact" method="post" action="/account/notify">${c}
    <label><input type="checkbox" name="notify" value="1"${user.notify_decisions ? " checked" : ""}> Email me when something I posted is approved or rejected (with the reason)</label>
    <button type="submit">Save</button>
  </form>
  <p class="small">Off by default. Notices are best effort: on a busy day we may skip them, and the status is always shown on this page.</p>
  <h2>Sessions</h2>
  <form class="contact" method="post" action="/auth/logout">${c}<button type="submit">Sign out</button></form>
  <form class="contact" method="post" action="/auth/logout-all">${c}<button type="submit">Sign out everywhere</button></form>
  <h2>Your data</h2>
  <p><a href="/account/export">Download my data (JSON)</a></p>
  <h2>Delete account</h2>
  <p class="small">This removes your sign-in and clears your email address. Anything you have posted is deleted or made anonymous as described in the <a href="/privacy">privacy notice</a>. It cannot be undone.</p>
  <form class="contact" method="post" action="/account/delete">${c}
    <label>Type <strong>${escapeHtml(DELETE_PHRASE)}</strong> to confirm<input name="confirm" autocomplete="off" required></label>
    <button type="submit">Delete my account</button>
  </form>`,
  );
}
