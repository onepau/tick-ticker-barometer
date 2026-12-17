import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SEO_FIELDS,
  SEO_STATUSES,
  brandFaqLd,
  brandSeoHtml,
  parseBrandSeo,
  reviewedBrandSeo,
} from "../src/content/brand-seo.ts";

// Format check for content/brand-seo.md, the hand-edited SEO texts. It catches typos
// while editing (missing field, duplicate slug, over-long title or description).

const entries = parseBrandSeo(
  readFileSync(new URL("../content/brand-seo.md", import.meta.url), "utf8"),
);

describe("content/brand-seo.md", () => {
  it("has entries with unique slugs", () => {
    expect(entries.length).toBeGreaterThan(100);
    const slugs = entries.map((e) => e.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("gives every entry all fields, a valid status and a body", () => {
    for (const e of entries) {
      for (const k of SEO_FIELDS) expect(e.fields[k], `${e.slug}: ${k}`).toBeTruthy();
      expect(SEO_STATUSES as readonly string[], e.slug).toContain(e.fields.status);
      expect(e.body, `${e.slug}: body`).not.toBe("");
    }
  });

  it("keeps titles and descriptions within search result limits", () => {
    for (const e of entries) {
      expect((e.fields.title ?? "").length, `${e.slug}: title`).toBeLessThanOrEqual(60);
      expect((e.fields.description ?? "").length, `${e.slug}: description`).toBeLessThanOrEqual(160);
    }
  });

  it("skips the template block inside the code fence", () => {
    expect(entries.map((e) => e.slug)).not.toContain("brand-slug");
  });
});

const SAMPLE = `# Brand SEO texts

Intro.

## How to edit

- title: not a brand

\`\`\`
## brand-slug

- status: reviewed
\`\`\`

## acme

- name: Acme
- title: Acme watches: history
- description: Acme makes watches.
- keywords: acme, acme watches
- status: reviewed

Acme was founded in 1900.

It makes <b>bold</b> watches & clocks.

## draft-co

- name: Draft Co
- title: Draft Co watches
- description: Draft.
- keywords: draft
- status: written

Not checked yet.

## bolt-watch

- name: Bolt Watch
- title: Bolt Watch prices and history
- description: Bolt makes watches.
- keywords: bolt
- status: reviewed

Bolt Watch was founded by former Acme staff. Acme and Draft Co still supply it; Draft Coat is not a brand.

### Who owns Bolt Watch?

Acme owns it.

### How much does a Bolt Watch cost?

About CHF 1,000.

## stub-co

- name: Stub Co
- title: Stub Co watches
- description: Stub.
- keywords: stub
- status: stub

Placeholder.
`;

describe("reviewedBrandSeo", () => {
  it("keeps only reviewed entries, escaped, with paragraphs and keywords", () => {
    const m = reviewedBrandSeo(SAMPLE);
    expect([...m.keys()]).toEqual(["acme", "bolt-watch"]);
    const a = m.get("acme")!;
    expect(a.title).toBe("Acme watches: history");
    expect(a.description).toBe("Acme makes watches.");
    expect(a.keywords).toEqual(["acme", "acme watches"]);
    expect(a.faq).toEqual([]);
    expect(brandFaqLd(a)).toBeNull();
    expect(brandSeoHtml(a)).toBe(
      "<p>Acme was founded in 1900.</p>\n<p>It makes &lt;b&gt;bold&lt;/b&gt; watches &amp; clocks.</p>",
    );
  });

  it("turns ### question lines into headings and FAQ entries", () => {
    const b = reviewedBrandSeo(SAMPLE).get("bolt-watch")!;
    expect(b.sections.map((x) => x.heading)).toEqual([undefined, "Who owns Bolt Watch?", "How much does a Bolt Watch cost?"]);
    expect(b.faq).toEqual([
      { question: "Who owns Bolt Watch?", answer: "Acme owns it." },
      { question: "How much does a Bolt Watch cost?", answer: "About CHF 1,000." },
    ]);
    const ld = brandFaqLd(b) as { "@type": string; mainEntity: unknown[] };
    expect(ld["@type"]).toBe("FAQPage");
    expect(ld.mainEntity).toHaveLength(2);
  });

  it("links the first mention of other brands, never itself or partial words", () => {
    const html = brandSeoHtml(reviewedBrandSeo(SAMPLE).get("bolt-watch")!);
    expect(html).toContain('former <a href="/brand/acme">Acme</a> staff. Acme and <a href="/brand/draft-co">Draft Co</a> still');
    expect(html).toContain("Draft Coat is not");
    expect(html).not.toContain('href="/brand/bolt-watch"');
    expect(html).toContain("<h2>Who owns Bolt Watch?</h2>\n<p>Acme owns it.</p>");
  });

  it("adds the price link only when asked, after the last price question", () => {
    const b = reviewedBrandSeo(SAMPLE).get("bolt-watch")!;
    expect(brandSeoHtml(b)).not.toContain("seo-prices");
    expect(brandSeoHtml(b, { pricesHref: "#prices" })).toMatch(
      /About CHF 1,000\.<\/p>\n<p class="seo-prices"><a href="#prices">See every tracked Bolt Watch list price →<\/a><\/p>$/,
    );
  });

  it("publishes nothing from the current file until entries are marked reviewed", () => {
    const n = entries.filter((e) => e.fields.status === "reviewed").length;
    expect(reviewedBrandSeo().size).toBe(n);
  });
});
