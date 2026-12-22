// Bundles the movement and three.js (MIT, pinned in package.json) into one self-hosted file:
//   node movement/build.mjs           writes public/movement/movement.js
//   node movement/build.mjs --check   fails if the committed file is out of date
import { build } from "esbuild";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const out = here("../public/movement/movement.js");
const { outputFiles } = await build({
  entryPoints: [here("./page.js")], bundle: true, format: "esm", minify: true, write: false,
  target: "es2022", legalComments: "none",
  banner: { js: "/*! Tick ticker movement. Includes three.js 0.187.0, (c) 2010-2026 three.js authors, MIT licence: /movement/LICENSE-three.txt */" },
});
const code = outputFiles[0].text;
if (process.argv.includes("--check")) {
  if (!existsSync(out) || readFileSync(out, "utf8") !== code) {
    console.error("public/movement/movement.js is out of date: run pnpm --filter @baromontres/hub build:movement");
    process.exit(1);
  }
  console.log("hub: movement bundle is up to date");
} else {
  mkdirSync(here("../public/movement/"), { recursive: true });
  writeFileSync(out, code);
  console.log(`hub: wrote movement.js, ${(code.length / 1024).toFixed(0)} kB`);
}
