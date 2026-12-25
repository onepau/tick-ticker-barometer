import { afterEach, describe, expect, it, vi } from "vitest";
import { listUnenriched } from "@baromontres/shared/queries";
import { enrichArticle } from "../src/enrich.ts";
import worker from "../src/index.ts";

vi.mock("@baromontres/shared/queries", async (original) => ({
  ...(await original<typeof import("@baromontres/shared/queries")>()),
  listUnenriched: vi.fn(),
}));
vi.mock("../src/enrich.ts", () => ({ enrichArticle: vi.fn() }));

const TOKEN = "test-token-0123456789";
const ORIGIN = "https://cron.test";

function setup(token: string | undefined = TOKEN) {
  const prepare = vi.fn(() => {
    const stmt = { bind: () => stmt, first: async () => ({ n: 7 }) };
    return stmt;
  });
  const fetchMock = vi.fn(async () => new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
  const background: Promise<unknown>[] = [];
  const env = { DB: { prepare }, RUN_TOKEN: token } as never;
  const ctx = { waitUntil: (p: Promise<unknown>) => background.push(p) } as never;
  const call = (method: string, path: string, authorization?: string) =>
    worker.fetch(
      new Request(ORIGIN + path, {
        method,
        headers: authorization ? { authorization } : {},
      }),
      env,
      ctx,
    );
  return { call, prepare, fetchMock, background };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const guarded = [
  ["POST", "/run"],
  ["POST", "/run?pages=1"],
  ["POST", "/enrich"],
  ["POST", "/scrape?url=https://example.com/a&force_enrich=1"],
  ["GET", "/probe"],
  ["GET", "/query?term=rolex"],
  ["GET", "//query?term=rolex"],
  ["GET", "/anything-else"],
] as const;

describe("cron worker access", () => {
  it.each(guarded)("refuses %s %s and does no work", async (method, path) => {
    for (const auth of [undefined, "Bearer wrong-token-0123456789", TOKEN]) {
      const t = setup();
      expect((await t.call(method, path, auth)).status).toBe(401);
      expect(t.prepare).not.toHaveBeenCalled();
      expect(t.fetchMock).not.toHaveBeenCalled();
      expect(t.background).toHaveLength(0);
    }
  });

  it("refuses everything while the secret is unset or too short", async () => {
    // "" stands for unset: passing undefined would select the default token.
    for (const secret of ["", "short"]) {
      const t = setup(secret);
      const res = await t.call("GET", "/query?term=x", `Bearer ${secret}`);
      expect(res.status).toBe(401);
    }
  });

  it("keeps the health check open", async () => {
    expect((await setup("").call("GET", "/")).status).toBe(200);
  });

  it("answers with the right token", async () => {
    const t = setup();
    const res = await t.call("GET", "/query?term=rolex", `Bearer ${TOKEN}`);
    expect(await res.json()).toEqual({ term: "rolex", count: 7 });
  });

  it("passes the token on when /enrich calls itself", async () => {
    vi.mocked(listUnenriched).mockResolvedValue([{ url: "a" }] as never);
    const t = setup();
    expect((await t.call("POST", "/enrich?batch=3", `Bearer ${TOKEN}`)).status).toBe(200);
    await Promise.all(t.background);
    expect(enrichArticle).toHaveBeenCalledOnce();
    expect(t.fetchMock).toHaveBeenCalledWith(`${ORIGIN}/enrich?batch=3`, {
      method: "POST",
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
  });
});
