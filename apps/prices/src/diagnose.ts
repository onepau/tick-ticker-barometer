// "Send this page for review": when the bookmarklet cannot read a brand page,
// Paul can send a copy instead of saving the page by hand. The copy goes to the
// evidence bucket at diagnose/<host>.html (the latest one per site), with the
// address, title and his note as metadata. Nothing is written to D1 and no
// price is saved. Read it with:
//   wrangler r2 object get tick-ticker-price-evidence/diagnose/<host>.html --remote --file page.html

import { MAX_HTML_BYTES, normaliseHost } from "./capture.ts";
import { putEvidence } from "./evidence.ts";

export interface DiagnosePayload {
  url: string;
  html: string;
  title?: string;
  note?: string;
}

export type DiagnoseResult =
  | { ok: true; key: string; host: string; bytes: number }
  | { ok: false; status: 400 | 413; error: string };

const short = (v: unknown, max: number) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function diagnoseKey(host: string): string {
  return `diagnose/${host.replace(/[^a-z0-9.-]+/g, "-")}.html`;
}

export async function handleDiagnose(
  bucket: R2Bucket,
  p: Partial<DiagnosePayload>,
  now: Date = new Date(),
): Promise<DiagnoseResult> {
  let host = "";
  try {
    const u = new URL(String(p.url ?? ""));
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("scheme");
    host = normaliseHost(u.hostname);
  } catch {
    return { ok: false, status: 400, error: "url must be the page's http(s) address" };
  }
  if (!host) return { ok: false, status: 400, error: "url has no host" };
  if (typeof p.html !== "string" || !p.html.trim()) return { ok: false, status: 400, error: "html (the page copy) is required" };
  const bytes = new TextEncoder().encode(p.html).byteLength;
  if (bytes > MAX_HTML_BYTES) return { ok: false, status: 413, error: "page copy too large" };
  const key = diagnoseKey(host);
  await putEvidence(bucket, key, p.html, {
    url: short(p.url, 1000),
    title: short(p.title, 300),
    note: short(p.note, 1000),
    received_at: now.toISOString(),
  });
  return { ok: true, key, host, bytes };
}
