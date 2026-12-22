// Renders a scene page to an MP4, one frame at a time from a fixed clock.
//
//   node tools/promo-video/render.mjs --root <folder> --page /promo/x.html --out x.mp4 \
//        --size 1080x1920 [--mount /prefix/=folder] [--workers 3] [--stills 0,5,10 --dir folder]
//
// With --resound film.mp4 it keeps that film's picture and only makes the sound again.
//
// The page sets window.promo = { duration, fps, seek(seconds), sounds, acoustics }. seek() must draw that
// instant completely (it may return a promise) and depend on nothing else, so frames can be
// drawn in any order and the video is the same every time. See README.md.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launch, serve } from "./chrome.mjs";
import { soundtrack } from "./sound.mjs";

const opt = { workers: "3", size: "1080x1920", mount: [] };
for (let i = 2; i < process.argv.length; i += 2) {
  const k = process.argv[i].slice(2);
  k === "mount" ? opt.mount.push(process.argv[i + 1]) : (opt[k] = process.argv[i + 1]);
}
const [width, height] = opt.size.split("x").map(Number);
const server = await serve(resolve(opt.root), Object.fromEntries(opt.mount.map((m) => { const i = m.indexOf("="); return [m.slice(0, i), resolve(m.slice(i + 1))]; })));

async function open() {
  const chrome = await launch();
  const page = await chrome.page(server.url + opt.page, { width, height });
  for (let i = 0; !(await page.evaluate("!!window.promo")); i++) {
    if (i > 150) throw new Error(`the page never became ready: ${page.logs.join("\n")}`);
    await new Promise((ok) => setTimeout(ok, 100));
  }
  return { chrome, page };
}
const frame = async (page, t, format) => { await page.evaluate(`Promise.resolve(promo.seek(${t})).then(() => 0)`); return page.shot(format === "png" ? {} : { format: "jpeg", quality: 96 }); };

const META = "JSON.stringify({ duration: promo.duration, fps: promo.fps, sounds: promo.sounds, acoustics: promo.acoustics })";

if (opt.resound) {
  const { chrome, page } = await open();
  const meta = JSON.parse(await page.evaluate(META)), dir = mkdtempSync(join(tmpdir(), "promo-sound-")), wav = join(dir, "sound.wav");
  await chrome.close();
  soundtrack(wav, meta.duration, meta.sounds, meta.acoustics);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", resolve(opt.resound), "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy",
    "-c:a", "aac", "-b:a", "192k", "-t", String(meta.duration), "-movflags", "+faststart", resolve(opt.out)], { stdio: "inherit" });
  rmSync(dir, { recursive: true, force: true });
} else if (opt.stills) {
  const { chrome, page } = await open();
  mkdirSync(opt.dir, { recursive: true });
  for (const t of opt.stills.split(",")) writeFileSync(join(opt.dir, `${opt.size}-${t}.png`), await frame(page, Number(t), "png"));
  if (page.logs.length) console.log(page.logs);
  await chrome.close();
} else {
  const started = Date.now(), dir = opt.frames ? resolve(opt.frames) : mkdtempSync(join(tmpdir(), "promo-frames-"));
  mkdirSync(dir, { recursive: true });
  const name = (i) => join(dir, `${String(i).padStart(5, "0")}.jpg`);
  let next = 0, total = 1, meta;
  const problems = [];
  await Promise.all(Array.from({ length: Number(opt.workers) }, async () => {
    const { chrome, page } = await open();
    meta ??= JSON.parse(await page.evaluate(META));
    total = Math.round(meta.duration * meta.fps);
    while (next < total) {
      const i = next++;
      if (opt.frames && existsSync(name(i))) continue; // carry on after an interruption
      writeFileSync(name(i) + ".part", await frame(page, i / meta.fps));
      renameSync(name(i) + ".part", name(i));
      if (i % 150 === 0) console.log(`frame ${i} of ${total}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
    }
    problems.push(...page.logs);
    await chrome.close();
  }));
  const wav = join(dir, "sound.wav");
  soundtrack(wav, meta.duration, meta.sounds, meta.acoustics);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(meta.fps), "-i", join(dir, "%05d.jpg"), "-i", wav,
    "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "192k",
    "-t", String(meta.duration), "-movflags", "+faststart", resolve(opt.out)], { stdio: "inherit" });
  if (!opt.frames) rmSync(dir, { recursive: true, force: true });
  console.log(`${opt.out}: ${total} frames in ${((Date.now() - started) / 1000).toFixed(0)} s`, problems.length ? problems : "");
}
server.close();
process.exit(0); // do not wait for idle connections
