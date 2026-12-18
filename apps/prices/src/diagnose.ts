// "Send this page for review": when the bookmarklet cannot read a brand page,
// Paul can send a copy instead of saving the page by hand. The copy goes to the
// evidence bucket at diagnose/<host>.html (the latest one per site), with the
// address, title and his note as metadata. Nothing is written to D1 and no
// price is saved. diagnose/index.json lists every copy (site, address, note,
// time), rebuilt from the bucket after each send and hourly by the cron, so the
// copies can be found without browsing the bucket. Read them with:
//   wrangler r2 object get tick-ticker-price-evidence/diagnose/index.json --remote --file index.json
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
  await rebuildDiagnoseIndex(bucket, now);
  return { ok: true, key, host, bytes };
}

export const DIAGNOSE_INDEX_KEY = "diagnose/index.json";

export interface DiagnoseIndexEntry {
  key: string;
  host: string;
  url: string;
  title: string;
  note: string;
  received_at: string;
  bytes: number;
}

/** Lists diagnose/*.html with their metadata and writes diagnose/index.json, newest first. */
export async function rebuildDiagnoseIndex(bucket: R2Bucket, now: Date = new Date()): Promise<number> {
  const pages: DiagnoseIndexEntry[] = [];
  let cursor: string | undefined;
  do {
    const res = await bucket.list({ prefix: "diagnose/", cursor, include: ["customMetadata"] } as R2ListOptions);
    for (const o of res.objects) {
      if (!o.key.endsWith(".html")) continue;
      const m = o.customMetadata ?? {};
      pages.push({
        key: o.key,
        host: o.key.slice("diagnose/".length, -".html".length),
        url: m.url ?? "",
        title: m.title ?? "",
        note: m.note ?? "",
        received_at: m.received_at ?? (o.uploaded ? new Date(o.uploaded).toISOString() : ""),
        bytes: o.size,
      });
    }
    cursor = res.truncated ? res.cursor : undefined;
  } while (cursor);
  pages.sort((a, b) => (a.received_at < b.received_at ? 1 : a.received_at > b.received_at ? -1 : a.host.localeCompare(b.host)));
  await bucket.put(DIAGNOSE_INDEX_KEY, JSON.stringify({ updated_at: now.toISOString(), pages }, null, 2), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
  return pages.length;
}
