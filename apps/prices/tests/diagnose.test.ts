import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { createApp } from "../src/app.ts";
import { bookmarkletHref, capturePage } from "../src/bookmarklet.ts";
import { MAX_HTML_BYTES } from "../src/capture.ts";
import { DIAGNOSE_INDEX_KEY, diagnoseKey, handleDiagnose, rebuildDiagnoseIndex } from "../src/diagnose.ts";
import { fakeR2, seededDb } from "./helpers.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const TOKEN = "capture-token-for-tests-0123456789";

describe("handleDiagnose", () => {
  it("stores the page copy per site with address, title and note; the next copy replaces it", async () => {
    const r2 = fakeR2();
    const r = await handleDiagnose(
      r2.bucket,
      {
        url: "https://www.hublot.com/en-ch/find-your-hublot",
        html: "<html>one</html>",
        title: "Find your Hublot",
        note: "collection,\nprices on cards",
      },
      NOW,
    );
    expect(r).toEqual({
      ok: true,
      key: "diagnose/hublot.com.html",
      host: "hublot.com",
      bytes: 16,
    });
    const o = r2.objects.get("diagnose/hublot.com.html")!;
    expect(o.body).toBe("<html>one</html>");
    expect(o.meta).toMatchObject({
      url: "https://www.hublot.com/en-ch/find-your-hublot",
      title: "Find your Hublot",
      note: "collection, prices on cards",
      received_at: "2026-12-10T12:00:00.000Z",
    });
    await handleDiagnose(
      r2.bucket,
      { url: "https://hublot.com/fr-ch/", html: "<html>two</html>" },
      NOW,
    );
    expect([...r2.objects.keys()].sort()).toEqual(["diagnose/hublot.com.html", DIAGNOSE_INDEX_KEY]);
    expect(r2.objects.get("diagnose/hublot.com.html")!.body).toBe(
      "<html>two</html>",
    );
  });

  it("refuses a bad address, a missing copy and an oversized copy, storing nothing", async () => {
    const r2 = fakeR2();
    for (const url of [
      "",
      "javascript:alert(1)",
      "not a url",
      "ftp://x.com/",
    ]) {
      expect(
        await handleDiagnose(r2.bucket, { url, html: "<p>x</p>" }),
      ).toMatchObject({ ok: false, status: 400 });
    }
    expect(
      await handleDiagnose(r2.bucket, { url: "https://a.com/", html: "  " }),
    ).toMatchObject({ ok: false, status: 400 });
    expect(
      await handleDiagnose(r2.bucket, {
        url: "https://a.com/",
        html: "x".repeat(MAX_HTML_BYTES + 1),
      }),
    ).toMatchObject({ ok: false, status: 413 });
    expect(r2.objects.size).toBe(0);
  });

  it("keys are confined to the diagnose/ folder", () => {
    expect(diagnoseKey("www.a.com")).toBe("diagnose/www.a.com.html");
    expect(diagnoseKey("a.com/../x")).toBe("diagnose/a.com-..-x.html");
  });
});

describe("POST /api/capture/diagnose", () => {
  const post = (token: string | null, body: unknown, r2 = fakeR2()) =>
    createApp().request(
      "/api/capture/diagnose",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        body: typeof body === "string" ? body : JSON.stringify(body),
      },
      { DB: seededDb().d1, EVIDENCE: r2.bucket, CAPTURE_TOKEN: TOKEN } as never,
    );

  it("needs the capture token and stores nothing without it", async () => {
    const r2 = fakeR2();
    expect(
      (await post(null, { url: "https://a.com/", html: "<p>x</p>" }, r2))
        .status,
    ).toBe(401);
    expect(
      (
        await post(
          "wrong-wrong-wrong-wrong",
          { url: "https://a.com/", html: "<p>x</p>" },
          r2,
        )
      ).status,
    ).toBe(401);
    expect(r2.objects.size).toBe(0);
  });

  it("201 with the key on success, 400 on bad JSON", async () => {
    const r2 = fakeR2();
    const res = await post(
      TOKEN,
      { url: "https://www.a.com/w", html: "<p>x</p>" },
      r2,
    );
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({
      ok: true,
      key: "diagnose/a.com.html",
    });
    expect((await post(TOKEN, "{not json")).status).toBe(400);
  });
});

describe("bookmarklet and capture page", () => {
  it("the bookmarklet offers to send the page when it finds nothing", () => {
    const code = decodeURIComponent(
      bookmarkletHref("https://prices.example.com"),
    );
    expect(code).toContain('kind: "diagnose"');
    expect(code).toContain(
      "send a copy of this page to tick-ticker for review",
    );
    expect(code).not.toMatch(/token|authorization/i);
  });

  function run(
    payload: object,
    fetchImpl: (url: string, init: { body: string }) => Promise<unknown>,
  ) {
    const html = capturePage("https://prices.example.com");
    const script = html.match(/<script>([\s\S]*)<\/script>/)![1]!;
    const { document } = parseHTML(
      html.replace(/<script>[\s\S]*<\/script>/, ""),
    );
    const listeners: Record<string, (ev: unknown) => void> = {};
    const win = {
      opener: null,
      addEventListener: (t: string, f: (ev: unknown) => void) =>
        (listeners[t] = f),
    };
    new Function("document", "window", "localStorage", "fetch", script)(
      document,
      win,
      { getItem: () => "tok", setItem() {} },
      fetchImpl,
    );
    listeners.message!({
      source: win.opener,
      data: { type: "tt-capture", payload },
    });
    return document;
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it("shows the review panel for a diagnose hand-over and posts the copy with the note", async () => {
    const calls: { url: string; body: Record<string, string> }[] = [];
    const d = run(
      {
        kind: "diagnose",
        url: "https://www.hublot.com/en-ch/find-your-hublot",
        html: "<html>h</html>",
        title: "Hublot",
      },
      (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return Promise.resolve({
          status: 201,
          json: () =>
            Promise.resolve({
              ok: true,
              host: "hublot.com",
              key: "diagnose/hublot.com.html",
            }),
        });
      },
    );
    expect(d.getElementById("diag")!.hasAttribute("hidden")).toBe(false);
    expect(d.getElementById("f")!.hasAttribute("hidden")).toBe(true);
    expect(d.getElementById("dhost")!.textContent).toBe("www.hublot.com");
    (d.getElementById("dnote") as unknown as { value: string }).value =
      "prices on cards";
    (d.getElementById("dsend") as unknown as { click(): void }).click();
    await flush();
    await flush();
    expect(calls).toEqual([
      {
        url: "/api/capture/diagnose",
        body: {
          url: "https://www.hublot.com/en-ch/find-your-hublot",
          html: "<html>h</html>",
          title: "Hublot",
          note: "prices on cards",
        },
      },
    ]);
    expect(d.getElementById("out")!.textContent).toContain(
      "Sent for review (hublot.com)",
    );
  });
});

describe("diagnose index", () => {
  it("each send rebuilds diagnose/index.json, newest first, one entry per site", async () => {
    const r2 = fakeR2();
    await handleDiagnose(r2.bucket, { url: "https://www.hublot.com/en-ch/x", html: "<p>h</p>", note: "cards" }, new Date("2026-12-10T10:00:00Z"));
    await handleDiagnose(r2.bucket, { url: "https://www.iwc.com/ch/en/watches", html: "<p>iwc</p>", title: "IWC" }, new Date("2026-12-10T11:00:00Z"));
    await handleDiagnose(r2.bucket, { url: "https://hublot.com/fr-ch/y", html: "<p>h2</p>" }, new Date("2026-12-10T12:00:00Z"));
    const idx = JSON.parse(r2.objects.get(DIAGNOSE_INDEX_KEY)!.body);
    expect(idx.updated_at).toBe("2026-12-10T12:00:00.000Z");
    expect(idx.pages.map((p: { host: string; url: string; received_at: string }) => [p.host, p.url, p.received_at])).toEqual([
      ["hublot.com", "https://hublot.com/fr-ch/y", "2026-12-10T12:00:00.000Z"],
      ["iwc.com", "https://www.iwc.com/ch/en/watches", "2026-12-10T11:00:00.000Z"],
    ]);
    expect(idx.pages[1]).toMatchObject({ key: "diagnose/iwc.com.html", title: "IWC", note: "", bytes: 10 });
  });

  it("the rebuild picks up copies sent before the index existed, and ignores other keys", async () => {
    const r2 = fakeR2();
    await r2.bucket.put("diagnose/old.com.html", "<p>old</p>", { customMetadata: { url: "https://old.com/", received_at: "2026-12-10T09:00:00.000Z" } });
    await r2.bucket.put("runs/1/x/y/CH.html", "<p>evidence</p>");
    expect(await rebuildDiagnoseIndex(r2.bucket, NOW)).toBe(1);
    expect(await rebuildDiagnoseIndex(r2.bucket, NOW)).toBe(1);
    expect(JSON.parse(r2.objects.get(DIAGNOSE_INDEX_KEY)!.body).pages.map((p: { host: string }) => p.host)).toEqual(["old.com"]);
  });
});
