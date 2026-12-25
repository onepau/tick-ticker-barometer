/** Comment text rules: plain text, 2 to 2,000 characters, at most one URL. No I/O. */
import { escapeHtml } from "../render/html.ts";
import { paragraphs } from "../render/price-hub.ts";

export const BODY_MIN = 2;
export const BODY_MAX = 2000;
export const MAX_URLS = 1;
export const REPORT_THRESHOLD = 3;

/** An http(s) URL, a www. address, or a bare domain on a common suffix. One scan, so they never overlap. */
const URL_LIKE =
  /https?:\/\/\S+|www\.\S+|\b[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|io|co|ch|fr|de|uk|us|eu|ru|cn|xyz|top|shop|site|online|app|dev|watch|watches|store|club|link|click)\b(?:\/\S*)?/gi;

export const countUrls = (text: string): number => text.match(URL_LIKE)?.length ?? 0;

export type BodyResult = { ok: true; body: string } | { ok: false; error: string };

export function cleanBody(raw: unknown): BodyResult {
  const body = (typeof raw === "string" ? raw : "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    // Control characters and zero-width/bidi tricks are dropped; newlines and tabs stay.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const length = [...body].length;
  if (length < BODY_MIN) return { ok: false, error: `Please write at least ${BODY_MIN} characters.` };
  if (length > BODY_MAX) return { ok: false, error: `Please keep the comment under ${BODY_MAX} characters (it is ${length}).` };
  if (countUrls(body) > MAX_URLS) return { ok: false, error: "Please include at most one link in a comment." };
  return { ok: true, body };
}

/** Cut an escaped URL at the first entity that cannot belong to it, and drop trailing punctuation. */
function trimEscapedUrl(s: string): string {
  const cut = s.search(/&(?:lt|gt|quot|#39);/);
  return (cut === -1 ? s : s.slice(0, cut)).replace(/[.,;:!?)\]]+$/, "");
}

/**
 * The body as HTML: escaped plain text in paragraphs, with the first http(s) URL turned
 * into a link that passes no ranking credit. At most one URL is ever linked.
 */
export function commentHtml(body: string): string {
  const html = paragraphs(body);
  const m = /https?:\/\/[^\s<]+/.exec(html);
  if (!m) return html;
  const url = trimEscapedUrl(m[0]);
  if (!/^https?:\/\/[^\s"'<>]+$/.test(url) || url.length < 10) return html;
  const link = `<a href="${url}" rel="nofollow ugc noopener" target="_blank">${url}</a>`;
  return html.slice(0, m.index) + link + html.slice(m.index + url.length);
}

export { escapeHtml };
