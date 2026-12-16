/**
 * Hand-edited brand SEO texts from content/brand-seo.md, bundled into the Worker as text
 * (wrangler [[rules]] Text for *.md; the vitest config loads .md the same way).
 *
 * Only entries with `status: reviewed` are used on the site. `written` (drafted, facts not
 * yet checked) and `stub` (placeholder) entries are never shown.
 */
import md from "../../content/brand-seo.md";
import { escapeHtml } from "../render/html.ts";

export const SEO_FIELDS = [
  "name",
  "title",
  "description",
  "keywords",
  "status",
] as const;
export const SEO_STATUSES = ["stub", "written", "reviewed"] as const;

export interface BrandSeoEntry {
  slug: string;
  fields: Record<string, string>;
  /** Paragraphs, separated by a blank line. */
  body: string;
}

/** Parses the file: one entry per `## <slug>` heading, outside code fences. */
export function parseBrandSeo(text: string): BrandSeoEntry[] {
  const entries: BrandSeoEntry[] = [];
  let inFence = false;
  let cur: BrandSeoEntry | null = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const slug = /^## (\S+)\s*$/.exec(line)?.[1];
    if (slug && /^[a-z0-9][a-z0-9-]*$/.test(slug)) {
      const entry: BrandSeoEntry = { slug, fields: {}, body: "" };
      entries.push(entry);
      cur = entry;
      continue;
    }
    if (/^#{1,2} /.test(line)) {
      cur = null; // a prose heading, not a brand
      continue;
    }
    if (!cur) continue;
    const f = /^- (\w+): (.*)$/.exec(line);
    if (f?.[1] && f[2] !== undefined) cur.fields[f[1]] = f[2].trim();
    else if (line.trim()) cur.body += (cur.body ? "\n\n" : "") + line.trim();
  }
  return entries;
}

export interface BrandSeo {
  title: string;
  description: string;
  keywords: string[];
  /** Escaped HTML paragraphs. */
  html: string;
}

let reviewed: Map<string, BrandSeo> | null = null;

/** Reviewed entries by brand slug. Built once per isolate. */
export function reviewedBrandSeo(text: string = md): Map<string, BrandSeo> {
  if (text === md && reviewed) return reviewed;
  const out = new Map<string, BrandSeo>();
  for (const e of parseBrandSeo(text)) {
    const { status, title, description, keywords } = e.fields;
    if (status !== "reviewed" || !title || !description || !e.body) continue;
    out.set(e.slug, {
      title,
      description,
      keywords: (keywords ?? "")
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
      html: e.body
        .split("\n\n")
        .map((p) => `<p>${escapeHtml(p)}</p>`)
        .join("\n"),
    });
  }
  if (text === md) reviewed = out;
  return out;
}

export const brandSeoFor = (slug: string): BrandSeo | undefined =>
  reviewedBrandSeo().get(slug);
