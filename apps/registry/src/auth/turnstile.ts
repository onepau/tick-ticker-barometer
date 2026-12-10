/**
 * Cloudflare Turnstile, verified on the server. Fails closed: if the secret is set and the
 * check cannot be completed, the answer is "no". Only DEV_MODE="1" skips it; a deployment
 * with neither a secret nor DEV_MODE cannot register or sign in at all.
 */
import { devMode, type AuthEnv } from "./config.ts";

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = "ok" | "failed" | "unavailable";

/** What a valid token must have been issued for: this site's hostname and the form's action. */
export interface TurnstileExpect {
  hostname: string;
  action: TurnstileAction;
}

/** One stable action name per protected form, sent as data-action and checked on the server. */
export type TurnstileAction = "register" | "login";

export async function verifyTurnstile(env: AuthEnv, response: unknown, ip: string, expect: TurnstileExpect): Promise<TurnstileResult> {
  if (devMode(env)) return "ok";
  if (!env.TURNSTILE_SECRET) return "unavailable";
  if (typeof response !== "string" || response === "" || response.length > 2048) return "failed";
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response, remoteip: ip }),
      signal: AbortSignal.timeout(4_000),
    });
    if (!res.ok) return "failed";
    const data = (await res.json()) as { success?: boolean; hostname?: string; action?: string };
    // A token solved on another site, or on the other form, is not accepted.
    return data.success === true && data.hostname === expect.hostname && data.action === expect.action ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
