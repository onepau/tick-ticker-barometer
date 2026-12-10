/**
 * Bulk route for hiding registry entries that are not watch brands (migration 0018).
 * Never touches D1: reads docs/plans/registry-not-brands.csv and writes
 * apps/registry/seed/hide_brands.sql for Paul to run.
 *
 *   node scripts/hide-brands.ts            (from apps/registry)
 *
 * CSV columns: slug, action, value, note
 *   hide     value = what it is ("a person", "an association"…), shown in /admin
 *   merge    value = slug of the listed brand it belongs to (its page then 301s there)
 *   restore  value empty; lists the entry again
 * `note` is for Paul only and is not loaded. Blank rows are skipped.
 *
 * The SQL is idempotent and guarded: a hide or merge applies only to a listed brand, a
 * merge only into a listed brand, and each applied change is written to moderation_log
 * (actor "bulk:hide-brands") so it shows in /admin/log like a change made by hand.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { readCsvObjects } from "./csv.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const CSV_IN = join(REPO, "docs/plans/registry-not-brands.csv");
const SQL_OUT = join(REPO, "apps/registry/seed/hide_brands.sql");

export const HIDE_CSV_HEADER = ["slug", "action", "value", "note"] as const;
const ACTOR = "bulk:hide-brands";
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

export interface HidePlan {
  sql: string;
  counts: { hide: number; merge: number; restore: number };
}

export function planHide(rows: Record<string, string>[]): HidePlan {
  if (rows.length && !HIDE_CSV_HEADER.every((h) => h in rows[0]!))
    throw new Error(`CSV must have the columns ${HIDE_CSV_HEADER.join(", ")}`);
  const seen = new Set<string>();
  const sources = new Set(
    rows
      .filter(
        (r) => r.action?.trim() === "merge" || r.action?.trim() === "hide",
      )
      .map((r) => r.slug?.trim()),
  );
  const out: string[] = [];
  const counts = { hide: 0, merge: 0, restore: 0 };
  rows.forEach((r, i) => {
    const slug = (r.slug ?? "").trim();
    const action = (r.action ?? "").trim();
    const value = (r.value ?? "").replace(/\s+/g, " ").trim();
    if (!slug && !action && !value) return;
    const where = `line ${i + 2} (${slug || "no slug"})`;
    if (!SLUG.test(slug)) throw new Error(`${where}: invalid slug`);
    if (seen.has(slug)) throw new Error(`${where}: slug listed twice`);
    seen.add(slug);
    const b = `(SELECT id FROM brands WHERE slug = ${q(slug)})`;
    if (action === "hide") {
      if (!value)
        throw new Error(
          `${where}: hide needs a value saying what the entry is`,
        );
      if (value.length > 200)
        throw new Error(`${where}: value longer than 200 characters`);
      out.push(
        `-- hide ${slug}`,
        `INSERT INTO moderation_log (actor_email, action, target_type, target_id, reason) SELECT ${q(ACTOR)}, 'brand.hide', 'brand', CAST(id AS TEXT), slug || ': ' || ${q(value)} FROM brands WHERE slug = ${q(slug)} AND hidden_reason IS NULL;`,
        `UPDATE brands SET hidden_reason = ${q(value)}, merged_into_id = NULL, hidden_at = datetime('now'), updated_at = datetime('now') WHERE slug = ${q(slug)} AND hidden_reason IS NULL;`,
      );
      counts.hide++;
    } else if (action === "merge") {
      if (!SLUG.test(value))
        throw new Error(`${where}: merge needs the target brand's slug`);
      if (value === slug) throw new Error(`${where}: cannot merge into itself`);
      if (sources.has(value))
        throw new Error(
          `${where}: target ${value} is itself hidden or merged in this file`,
        );
      const t = `(SELECT id FROM brands WHERE slug = ${q(value)} AND hidden_reason IS NULL)`;
      const guard = `AND EXISTS ${t.replace("SELECT id", "SELECT 1")}`;
      out.push(
        `-- merge ${slug} -> ${value}`,
        `INSERT INTO moderation_log (actor_email, action, target_type, target_id, reason) SELECT ${q(ACTOR)}, 'brand.merge', 'brand', CAST(id AS TEXT), slug || ' -> ' || ${q(value)} FROM brands WHERE slug = ${q(slug)} AND hidden_reason IS NULL ${guard};`,
        `UPDATE brands SET merged_into_id = ${t}, updated_at = datetime('now') WHERE merged_into_id = ${b} ${guard};`,
        `UPDATE brands SET hidden_reason = 'merged into ' || (SELECT name FROM brands WHERE slug = ${q(value)}), merged_into_id = ${t}, hidden_at = datetime('now'), updated_at = datetime('now') WHERE slug = ${q(slug)} AND hidden_reason IS NULL ${guard};`,
      );
      counts.merge++;
    } else if (action === "restore") {
      out.push(
        `-- restore ${slug}`,
        `INSERT INTO moderation_log (actor_email, action, target_type, target_id, reason) SELECT ${q(ACTOR)}, 'brand.restore', 'brand', CAST(id AS TEXT), slug FROM brands WHERE slug = ${q(slug)} AND hidden_reason IS NOT NULL;`,
        `UPDATE brands SET hidden_reason = NULL, merged_into_id = NULL, hidden_at = NULL, updated_at = datetime('now') WHERE slug = ${q(slug)} AND hidden_reason IS NOT NULL;`,
      );
      counts.restore++;
    } else
      throw new Error(
        `${where}: unknown action ${JSON.stringify(action)} (hide, merge or restore)`,
      );
  });
  return {
    sql: [
      "-- Generated by apps/registry/scripts/hide-brands.ts from docs/plans/registry-not-brands.csv.",
      "-- Do not edit by hand. Needs migration 0018. Idempotent; never deletes a brand.",
      "",
      ...out,
      "",
    ].join("\n"),
    counts,
  };
}

function main() {
  const plan = planHide(readCsvObjects(readFileSync(CSV_IN, "utf8")));
  mkdirSync(dirname(SQL_OUT), { recursive: true });
  writeFileSync(SQL_OUT, plan.sql);
  console.log(
    `wrote ${SQL_OUT}: ${plan.counts.hide} hide, ${plan.counts.merge} merge, ${plan.counts.restore} restore`,
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();
