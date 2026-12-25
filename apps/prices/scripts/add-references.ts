/**
 * Writes the upserts for a subset of the candidate CSV, for a later remote load.
 *   node scripts/add-references.ts <out.sql> <brand name> [<brand name> ...]
 * Same SQL as import-references.ts, restricted to the named brands (CSV brand column).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { buildReferencesSql } from "./references-sql.ts";

const [out, ...brands] = process.argv.slice(2);
if (!out || brands.length === 0) throw new Error("usage: add-references.ts <out.sql> <brand> ...");
const csv = readFileSync(new URL("../../../docs/plans/u5-reference-candidates.csv", import.meta.url), "utf8");
const [header, ...lines] = csv.split(/\r?\n/);
// A brand's rows never span lines in this file (no embedded newlines), so a line filter is enough.
const keep = lines.filter((l) => brands.some((b) => l.startsWith(`${b},`) || l.startsWith(`"${b}",`)));
const r = buildReferencesSql([header, ...keep].join("\n") + "\n");
writeFileSync(out, r.sql);
console.log(`references ${r.references}, urls ${r.urls}, sources ${r.sources} -> ${out}`);
for (const s of r.skipped) console.log(`skipped: ${s}`);
