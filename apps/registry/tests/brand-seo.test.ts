import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SEO_FIELDS,
  SEO_STATUSES,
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
    expect([...m.keys()]).toEqual(["acme"]);
    const a = m.get("acme")!;
    expect(a.title).toBe("Acme watches: history");
    expect(a.description).toBe("Acme makes watches.");
    expect(a.keywords).toEqual(["acme", "acme watches"]);
    expect(a.html).toBe(
      "<p>Acme was founded in 1900.</p>\n<p>It makes &lt;b&gt;bold&lt;/b&gt; watches &amp; clocks.</p>",
    );
  });

  it("publishes nothing from the current file until entries are marked reviewed", () => {
    const n = entries.filter((e) => e.fields.status === "reviewed").length;
    expect(reviewedBrandSeo().size).toBe(n);
  });
});
