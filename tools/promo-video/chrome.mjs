// Drives the installed Google Chrome, headless, over the DevTools protocol. No dependencies.
import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };

/** Serve a folder on a free localhost port; `extra` maps URL prefixes to other folders. */
export function serve(root, extra = {}) {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path === "/favicon.ico") return res.writeHead(204).end();
    const prefix = Object.keys(extra).find((k) => path.startsWith(k));
    const base = prefix ? extra[prefix] : root;
    let file = join(base, normalize(prefix ? path.slice(prefix.length) : path));
    if (!file.startsWith(normalize(base))) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end("not found");
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}`, close: () => { server.close(); server.closeAllConnections(); } })));
}

export async function launch({ gpu = true, args = [] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), "promo-chrome-"));
  const proc = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars",
    "--force-color-profile=srgb", "--mute-audio", "--disable-extensions", ...(gpu ? ["--use-angle=metal", "--ignore-gpu-blocklist"] : ["--disable-gpu", "--disable-3d-apis"]), ...args, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const ws = await new Promise((ok, no) => {
    let buf = "";
    proc.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); });
    proc.on("exit", () => no(new Error(`Chrome stopped: ${buf}`)));
    setTimeout(() => no(new Error("Chrome did not start")), 20000).unref();
  });
  const sock = new WebSocket(ws);
  await new Promise((ok) => sock.addEventListener("open", ok, { once: true }));
  let id = 0;
  const waiting = new Map(), listeners = [];
  sock.addEventListener("message", (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); d.error ? w.no(new Error(`${w.method}: ${d.error.message}`)) : w.ok(d.result); }
    else for (const l of listeners) l(d);
  });
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no, method }); sock.send(JSON.stringify({ id, method, params, sessionId })); });

  async function page(url, { width = 1280, height = 800, dpr = 1, mobile = false, reducedMotion = false, script = true, block = [] } = {}) {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const s = (m, p) => send(m, p, sessionId);
    const logs = [];
    let loaded;
    const load = new Promise((ok) => (loaded = ok));
    listeners.push((d) => {
      if (d.sessionId !== sessionId) return;
      if (d.method === "Runtime.exceptionThrown") logs.push("exception: " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text));
      if (d.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(d.params.type)) logs.push(`${d.params.type}: ` + d.params.args.map((a) => a.value ?? a.description).join(" "));
      if (d.method === "Log.entryAdded" && ["error", "warning"].includes(d.params.entry.level)) logs.push(`log ${d.params.entry.level}: ${d.params.entry.text} ${d.params.entry.url ?? ""}`);
      if (d.method === "Page.loadEventFired") loaded();
    });
    await Promise.all([s("Page.enable"), s("Runtime.enable"), s("Log.enable"), s("Network.enable")]);
    if (block.length) await s("Network.setBlockedURLs", { urls: block });
    await s("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile });
    if (reducedMotion) await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    if (!script) await s("Emulation.setScriptExecutionDisabled", { value: true });
    await s("Page.navigate", { url });
    await Promise.race([load, new Promise((ok) => setTimeout(ok, 15000))]);
    const evaluate = async (expression) => {
      const r = await s("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    const shot = async (opts = {}) => Buffer.from((await s("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, ...opts })).data, "base64");
    return { send: s, evaluate, shot, logs, close: () => send("Target.closeTarget", { targetId }) };
  }
  const close = async () => {
    proc.removeAllListeners("exit");
    const gone = new Promise((ok) => proc.once("exit", ok));
    await send("Browser.close").catch(() => proc.kill());
    await gone;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { page, close };
}
