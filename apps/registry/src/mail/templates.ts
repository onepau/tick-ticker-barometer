/** Plain text first, with a minimal HTML twin. Content is fixed text plus one link. */
import { escapeHtml } from "../render/html.ts";
import type { MailMessage } from "./index.ts";

const EXPIRY = "The link works once and expires in 15 minutes.";
const IGNORE = "If you did not ask for this, you can ignore this email: nothing happens unless the link is used.";

function build(to: string, subject: string, intro: string, action: string, link: string): MailMessage {
  const text = `${intro}\n\n${action}:\n${link}\n\n${EXPIRY}\n${IGNORE}\n\ntick-ticker brand registry`;
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5;color:#222">
<p>${escapeHtml(intro)}</p>
<p><a href="${escapeHtml(link)}">${escapeHtml(action)}</a></p>
<p style="color:#555">${escapeHtml(EXPIRY)} ${escapeHtml(IGNORE)}</p>
<p style="color:#555">tick-ticker brand registry</p>
</body></html>`;
  return { to, subject, text, html };
}

export const confirmRegistrationEmail = (to: string, link: string): MailMessage =>
  build(to, "Confirm your tick-ticker account", "Thank you for registering. Please confirm your email address to finish creating your account.", "Confirm your account", link);

export const signInEmail = (to: string, link: string): MailMessage =>
  build(to, "Your tick-ticker sign-in link", "Use this link to sign in to your tick-ticker account.", "Sign in", link);

/** Opt-in notice that a contribution was approved or rejected. `reason` is the moderator's text for a rejection. */
export function decisionEmail(to: string, what: string, decision: "approved" | "rejected", reason: string | null, link: string): MailMessage {
  const subject = decision === "approved" ? "Your contribution was approved" : "Your contribution was not published";
  const lead = decision === "approved" ? `Your ${what} has been approved and is now public.` : `Your ${what} was not published.`;
  const why = decision === "rejected" && reason ? `Reason: ${reason}` : "";
  const off = "You receive this because you asked for these notices on your account page. You can turn them off there at any time.";
  const text = [lead, why, `Your account: ${link}`, off, "tick-ticker brand registry"].filter(Boolean).join("\n\n");
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;line-height:1.5;color:#222">
<p>${escapeHtml(lead)}</p>${why ? `\n<p>${escapeHtml(why)}</p>` : ""}
<p><a href="${escapeHtml(link)}">Your account</a></p>
<p style="color:#555">${escapeHtml(off)}</p>
<p style="color:#555">tick-ticker brand registry</p>
</body></html>`;
  return { to, subject, text, html };
}
