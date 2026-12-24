import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { journey } from "../movement/journey.js";
import { topSpot } from "../movement/finish.js";
import { LINK_WHEELS } from "../movement/scene.js";

const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const links = (part) => [...part.matchAll(/href="(https:\/\/[a-z]+\.tick-ticker\.com)"/g)].map((m) => m[1]);
const between = (a, b) => html.slice(html.indexOf(a), html.indexOf(b, html.indexOf(a)));

describe("hub home page", () => {
  it("keeps the three cards and gives each wheel a site", () => {
    expect(links(between('<nav class="cards"', "</nav>"))).toEqual([
      "https://gphg.tick-ticker.com", "https://onlywatch.tick-ticker.com", "https://blog.tick-ticker.com"]);
    const wheels = links(between('<nav class="mv-links"', "</nav>"));
    expect(wheels).toHaveLength(LINK_WHEELS.length);
    expect(new Set(wheels)).toEqual(new Set(["gphg", "onlywatch", "prices", "social", "blog"].map((s) => `https://${s}.tick-ticker.com`)));
  });
  it("shows all five site links in the still version too", () => {
    const hidden = [...html.matchAll(/([^{}]*)\{[^{}]*display: none;[^{}]*\}/g)].flatMap((m) => m[1].split(","));
    const hiding = hidden.map((s) => s.trim()).filter((s) => /\.mv-links$|\.mv-links (a|b|\.(?!mv-wheel))/.test(s));
    expect(hiding).toEqual([]);
  });
  it("lets taps through the scroll cue's strip, which covers the blog link on a phone", () => {
    expect(html).toMatch(/html\.mv \.mv-hint \{[^}]*pointer-events: none;/);
    expect(html).toMatch(/html\.mv \.mv-hint > \* \{[^}]*pointer-events: auto;/);
  });
  it("keeps the site links clear of the cookie notice", () => {
    const label = readFileSync(new URL("../public/consent.js", import.meta.url), "utf8").match(/"aria-label", "(Cookie [^"]+)"/)[1];
    expect(html).toContain(`[aria-label="${label}"]`);
    expect(html).toContain("--foot: max(40px, var(--notice) + 12px);");
    expect(html).toContain("inset: 14px var(--gutter) var(--foot);");
    expect(html).toContain("padding-bottom: var(--notice);");
  });
  it("keeps consent before analytics, the canonical URL, the structured data and the text", () => {
    expect(html.indexOf('src="/consent.js"')).toBeGreaterThan(0);
    expect(html.indexOf('src="/consent.js"')).toBeLessThan(html.indexOf("/analytics/gtag/js"));
    expect(html).toContain('<link rel="canonical" href="https://tick-ticker.com/" />');
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    expect(ld["@graph"].map((g) => g["@type"])).toEqual(["Organization", "WebSite"]);
    expect(html).toContain("<h1>The watch world, in data and words.</h1>");
    expect(html).toContain("data-tt-consent");
  });
  it("shows a scroll cue that is a real button, with a link past the animation", () => {
    const cue = between('<p class="mv-hint"', "</p>");
    expect(cue).toMatch(/<button type="button" class="mv-scroll">\s*Scroll down/);
    expect(cue).toContain('href="#sections"');
  });
  it("declares the encoding first and has a full title and a sharing picture", () => {
    expect(html.indexOf('<meta charset="utf-8" />')).toBeLessThan(200);
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    expect(title).toMatch(/^Tick ticker: /);
    expect(title.length).toBeLessThanOrEqual(60);
    const picture = html.match(/property="og:image" content="https:\/\/tick-ticker\.com\/([^"]+)"/)[1];
    expect(existsSync(new URL(`../public/${picture}`, import.meta.url))).toBe(true);
  });
  it("lists every sub-site in the structured data", () => {
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    expect(ld["@graph"][1].hasPart.map((p) => new URL(p.url).hostname.split(".")[0]).sort()).toEqual(["blog", "gphg", "onlywatch", "prices", "social"]);
  });
  it("does not let fonts or analytics settings hold up the first view, and ships every still", () => {
    const head = between("<head>", "</head>").replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
    for (const tag of head.match(/<link[^>]*rel="stylesheet"[^>]*>/g)) expect(tag).toContain('media="print"');
    expect(html).toContain('<script defer src="/ga4.js">');
    for (const [, file] of html.matchAll(/(\/movement\/still[^\s"]*)/g)) expect(existsSync(new URL(`../public${file}`, import.meta.url))).toBe(true);
  });
  it("keeps the first screen in place if the 3D code fails", () => {
    expect(between("function load() {", "function idle()")).toContain('d.classList.add("mv-off")');
    expect(html).toContain("html.mv.mv-off .mv-track {");
  });
  it("loads the 3D code only after the page", () => {
    expect(html).not.toMatch(/<script[^>]+src="\/movement/);
  });
  for (const [name, reduce, saveData, webgl, classes] of [
    ["starts by itself for most visitors", false, false, true, ["mv"]],
    ["waits for the Play button with reduced motion", true, false, true, ["mv-can"]],
    ["waits for the Play button with data saving", false, true, true, ["mv-can"]],
    ["offers nothing without WebGL 2", true, false, false, []],
  ]) {
    it(name, () => {
      const script = between("(function (d) {\n        try {", "</script>"), added = [];
      new Function("document", "matchMedia", "navigator", script)(
        { documentElement: { classList: { add: (c) => added.push(c) } }, createElement: () => ({ getContext: () => (webgl ? { getExtension: () => null } : null) }) },
        () => ({ matches: reduce }), { connection: { saveData } });
      expect(added).toEqual(classes);
    });
  }
  it("has a real Play button that is hidden unless it can be used", () => {
    expect(html).toMatch(/<button type="button" class="mv-play">[\s\S]*?Play animation\s*<\/button>/);
    expect(html).toContain("html.mv-can .mv-play {");
  });
});

describe("perlage", () => {
  it("finds the same top spot as trying every one", () => {
    for (let n = 0; n < 4000; n++) {
      const u = (n * 0.618034) % 1, v = (n * 0.754878) % 1;
      let best = [0, 0, 0];
      for (let j = -1; j <= 5; j++) for (let i = -1; i <= 5; i++) {
        const dx = u - (i + (j % 2 ? 0.5 : 0)) / 4, dy = v - j / 4, r = Math.hypot(dx, dy);
        if (r < 0.166) best = [dx / 0.166, dy / 0.166, r / 0.166];
      }
      expect(topSpot(u, v)).toEqual(best);
    }
  });
});

describe("journey", () => {
  for (const [name, w, h] of [["desktop", 1440, 900], ["phone", 390, 844]]) {
    it(`starts whole and ends as links on ${name}`, () => {
      const a = journey(0, w, h), b = journey(1, w, h);
      expect(a).toMatchObject({ explode: 0, links: 0, text: 1, labels: 0 });
      expect(b).toMatchObject({ explode: 1, links: 1, text: 0, labels: 1 });
      expect(a.x + a.diameter / 2).toBeLessThanOrEqual(w);
      expect(a.y + a.diameter / 2).toBeLessThanOrEqual(h);
    });
  }
});
