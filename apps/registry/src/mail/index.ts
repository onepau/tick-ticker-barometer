/**
 * Outgoing mail behind a small interface, so the provider can be swapped (Resend today,
 * on its free tier) and tests never touch the network.
 */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

export interface MailEnv {
  /** "1" = local development: mail is printed to the console, Turnstile is skipped. */
  DEV_MODE?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  /** Test seam: a ready-made Mailer. A real deployment cannot bind an object here. */
  MAILER?: Mailer;
}

export { ConsoleMailer } from "./console.ts";
export { FakeMailer } from "./fake.ts";
export { ResendMailer } from "./resend.ts";

import { ConsoleMailer } from "./console.ts";
import { ResendMailer } from "./resend.ts";

/** The mailer for this environment, or null when none is configured (sign-in is then unavailable). */
export function createMailer(env: MailEnv): Mailer | null {
  if (env.MAILER) return env.MAILER;
  if (env.DEV_MODE === "1") return new ConsoleMailer();
  if (env.RESEND_API_KEY && env.MAIL_FROM) return new ResendMailer(env.RESEND_API_KEY, env.MAIL_FROM);
  return null;
}
