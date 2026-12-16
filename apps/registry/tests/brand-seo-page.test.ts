import { beforeEach, describe, expect, it, vi } from "vitest";

// The brand page with one reviewed entry ("omega") and none for "breguet".
vi.mock("../src/content/brand-seo.ts", () => ({
  brandSeoFor: (slug: string) =>
    slug === "omega"
      ? {
          title: "Omega watches: history and key facts",
          description: "Omega is a Swiss watch brand founded in 1848.",
          keywords: ["omega", "speedmaster"],
          html: "<p>Omega reviewed text.</p>",
        }
      : undefined,
}));

const { createRegistryApp } = await import("../src/app.ts");
const { createTestD1 } = await import("./d1.ts");

const ctx = () =>
  ({ waitUntil: () => {}, passThroughOnException: () => {}, props: {} }) as unknown as ExecutionContext;

describe("brand page SEO text", () => {
  let t: ReturnType<typeof createTestD1>;
  beforeEach(() => {
    t = createTestD1();
    t.raw.exec(`
      INSERT INTO brands (slug, name, status, founded_year, hq_country) VALUES ('omega', 'Omega', 'active', 1848, 'CH');
      INSERT INTO brands (slug, name, status, founded_year) VALUES ('breguet', 'Breguet', 'active', 1775);
    `);
  });
  const page = async (slug: string) =>
    (await createRegistryApp().request(`/brand/${slug}`, {}, { DB: t.db }, ctx())).text();

  it("uses the reviewed title, description, text and keywords", async () => {
    const html = await page("omega");
    expect(html).toContain("<title>Omega watches: history and key facts");
    expect(html).toContain('<meta name="description" content="Omega is a Swiss watch brand founded in 1848.">');
    expect(html).toContain('<div class="prose brand-about"><p>Omega reviewed text.</p></div>');
    expect(html).toContain('"keywords":"omega, speedmaster"');
  });

  it("leaves brands without a reviewed entry as they were", async () => {
    const html = await page("breguet");
    expect(html).toContain("<title>Breguet — watch brand");
    expect(html).not.toContain('class="prose brand-about"');
    expect(html).not.toContain('"keywords"');
  });
});
