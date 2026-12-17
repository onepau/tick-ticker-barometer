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

export interface BrandSeoSection {
  /** Plain text of a `### ` heading line, if the section has one. */
  heading?: string;
  /** Escaped HTML paragraphs, with other brands' names linked. */
  paras: string[];
}

export interface BrandFaq {
  question: string;
  /** Plain text, paragraphs joined by a space. */
  answer: string;
}

export interface BrandSeo {
  name: string;
  title: string;
  description: string;
  keywords: string[];
  sections: BrandSeoSection[];
  /** Sections whose heading is a question, for FAQPage structured data. */
  faq: BrandFaq[];
}

/** Brand names never auto-linked: too short or also common words in watch prose. */
const NO_LINK = new Set(["seal", "eta"]);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Links the first mention of each other registry brand in the text to its page.
 * Works on escaped HTML; names are matched case-sensitively on letter boundaries.
 */
function linkBrands(
  paras: string[],
  self: string,
  names: Map<string, string>,
): string[] {
  if (!names.size) return paras;
  const alts = [...names.keys()]
    .sort((a, b) => b.length - a.length)
    .map((n) => escapeRe(escapeHtml(n)));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${alts.join("|")})(?![\\p{L}\\p{N}])`, "gu");
  const done = new Set<string>([self]);
  const bySafe = new Map([...names].map(([n, slug]) => [escapeHtml(n), slug]));
  return paras.map((p) =>
    p.replace(re, (m) => {
      const slug = bySafe.get(m);
      if (!slug || done.has(slug)) return m;
      done.add(slug);
      return `<a href="/brand/${slug}">${m}</a>`;
    }),
  );
}

let reviewed: Map<string, BrandSeo> | null = null;

/** Reviewed entries by brand slug. Built once per isolate. */
export function reviewedBrandSeo(text: string = md): Map<string, BrandSeo> {
  if (text === md && reviewed) return reviewed;
  const entries = parseBrandSeo(text);
  // Every brand in the file has a registry page, so any of them can be linked.
  const names = new Map<string, string>();
  for (const e of entries) {
    const n = e.fields.name;
    if (n && n.length >= 4 && !NO_LINK.has(e.slug)) names.set(n, e.slug);
  }
  const out = new Map<string, BrandSeo>();
  for (const e of entries) {
    const { status, title, description, keywords, name } = e.fields;
    if (status !== "reviewed" || !title || !description || !e.body) continue;
    const raw: { heading?: string; paras: string[] }[] = [];
    for (const p of e.body.split("\n\n")) {
      const h = /^###\s+(.+)$/.exec(p)?.[1]?.trim();
      if (h) raw.push({ heading: h, paras: [] });
      else if (raw.length) raw[raw.length - 1]!.paras.push(p);
      else raw.push({ paras: [p] });
    }
    const linked = linkBrands(
      raw.flatMap((r) => r.paras.map(escapeHtml)),
      e.slug,
      names,
    );
    let k = 0;
    const sections = raw.map((r) => ({
      ...(r.heading ? { heading: r.heading } : {}),
      paras: r.paras.map(() => linked[k++]!),
    }));
    out.set(e.slug, {
      name: name ?? e.slug,
      title,
      description,
      keywords: (keywords ?? "")
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
      sections,
      faq: raw
        .filter((r) => r.heading?.endsWith("?") && r.paras.length)
        .map((r) => ({ question: r.heading!, answer: r.paras.join(" ") })),
    });
  }
  if (text === md) reviewed = out;
  return out;
}

export const brandSeoFor = (slug: string): BrandSeo | undefined =>
  reviewedBrandSeo().get(slug);

const PRICE_Q = /\b(price|prices|cost)\b/i;

/**
 * The text as HTML. With `pricesHref`, the last price question gets a link to the
 * brand's tracked list prices (only passed when the brand has public prices).
 */
export function brandSeoHtml(
  seo: BrandSeo,
  opts: { pricesHref?: string } = {},
): string {
  const lastPrice = opts.pricesHref
    ? seo.sections.map((s) => !!s.heading && PRICE_Q.test(s.heading)).lastIndexOf(true)
    : -1;
  return seo.sections
    .map((s, i) => {
      const head = s.heading ? `<h2>${escapeHtml(s.heading)}</h2>\n` : "";
      const paras = s.paras.map((p) => `<p>${p}</p>`).join("\n");
      const link =
        i === lastPrice
          ? `\n<p class="seo-prices"><a href="${escapeHtml(opts.pricesHref!)}">See every tracked ${escapeHtml(seo.name)} list price →</a></p>`
          : "";
      return head + paras + link;
    })
    .join("\n");
}

/** FAQPage structured data for the question headings, or null when there are none. */
export function brandFaqLd(seo: BrandSeo): object | null {
  if (!seo.faq.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: seo.faq.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: { "@type": "Answer", text: f.answer },
    })),
  };
}
