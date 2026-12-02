import type { MailEnv } from "../mail/index.ts";

export interface AuthEnv extends MailEnv {
  /** Master switch for accounts and everything built on them. Anything but "1" = off (routes 404). */
  UGC_ENABLED?: string;
  /** Random secret for CSRF tokens and the form timing token. Set with `wrangler secret put`. */
  AUTH_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  PUBLIC_ORIGIN?: string;
}

export const ugcEnabled = (env: AuthEnv): boolean => env.UGC_ENABLED === "1";
export const devMode = (env: AuthEnv): boolean => env.DEV_MODE === "1";

/** The signing secret; only local development may fall back to a fixed one. */
export function authSecret(env: AuthEnv): string | null {
  if (env.AUTH_SECRET) return env.AUTH_SECRET;
  return devMode(env) ? "dev-only-auth-secret" : null;
}
