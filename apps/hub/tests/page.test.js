import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { journey } from "../movement/journey.js";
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
