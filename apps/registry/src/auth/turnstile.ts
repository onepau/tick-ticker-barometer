/**
 * Cloudflare Turnstile, verified on the server. Fails closed: if the secret is set and the
 * check cannot be completed, the answer is "no". Only DEV_MODE="1" skips it; a deployment
 * with neither a secret nor DEV_MODE cannot register or sign in at all.
 */
import { devMode, type AuthEnv } from "./config.ts";

export const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = "ok" | "failed" | "unavailable";

export async function verifyTurnstile(env: AuthEnv, response: unknown, ip: string): Promise<TurnstileResult> {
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
    const data = (await res.json()) as { success?: boolean };
    return data.success === true ? "ok" : "failed";
  } catch {
    return "failed";
  }
}
