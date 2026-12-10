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

/** Hosts where DEV_MODE may take effect: this machine only. */
export const isLocalHost = (host: string): boolean =>
  host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");

let warned = false;

/**
 * DEV_MODE weakens sign-in (no Turnstile, a fixed secret, mail to the console), so it only
 * counts on a local host. Anywhere else it is treated as unset, so missing secrets fail
 * closed as usual, and a warning is logged once per isolate.
 */
export function effectiveEnv<T extends AuthEnv>(env: T, host: string): T {
  if (env.DEV_MODE !== "1" || isLocalHost(host)) return env;
  if (!warned) {
    warned = true;
    console.warn("DEV_MODE is set but the host is not local: ignoring it. Remove DEV_MODE from this deployment.");
  }
  return { ...env, DEV_MODE: undefined };
}
