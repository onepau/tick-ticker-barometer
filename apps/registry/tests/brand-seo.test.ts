import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Format check for content/brand-seo.md, the hand-edited SEO texts. It catches typos
// while editing (missing field, duplicate slug, over-long title or description).

const FIELDS = ["name", "title", "description", "keywords", "status"] as const;
const STATUSES = ["stub", "written", "reviewed"];

function parse(md: string) {
  const entries: { slug: string; fields: Record<string, string>; body: string }[] = [];
  let inFence = false;
  let cur: { slug: string; lines: string[] } | null = null;
  for (const line of md.split("\n")) {
    if (line.startsWith("```")) inFence = !inFence;
    const m = !inFence && /^## (\S+)\s*$/.exec(line);
    if (m && /^[a-z0-9][a-z0-9-]*$/.test(m[1])) {
      cur = { slug: m[1], lines: [] };
      entries.push({ slug: m[1], fields: {}, body: "" });
      continue;
    }
    if (!inFence && /^## /.test(line)) cur = null; // prose heading, not a brand
    if (cur) cur.lines.push(line);
    if (cur) {
      const e = entries[entries.length - 1];
      const f = /^- (\w+): (.*)$/.exec(line);
      if (f) e.fields[f[1]] = f[2].trim();
      else if (line.trim()) e.body += (e.body ? "\n\n" : "") + line.trim();
    }
  }
  return entries;
}

const entries = parse(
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
      for (const k of FIELDS) expect(e.fields[k], `${e.slug}: ${k}`).toBeTruthy();
      expect(STATUSES, e.slug).toContain(e.fields.status);
      expect(e.body, `${e.slug}: body`).not.toBe("");
    }
  });

  it("keeps titles and descriptions within search result limits", () => {
    for (const e of entries) {
      expect(e.fields.title.length, `${e.slug}: title`).toBeLessThanOrEqual(60);
      expect(e.fields.description.length, `${e.slug}: description`).toBeLessThanOrEqual(160);
    }
  });
});
