/**
 * Workers AI triage. After a price or comment is stored or edited, `scoreItem` asks
 * `@cf/meta/llama-guard-3-8b` whether the text is unsafe and stores `ai_score`
 * (0 = judged safe, 1 = judged unsafe) and `ai_label` (the violated categories, e.g. "S2,S5").
 *
 * The score only orders the admin queue. Nothing here approves, rejects, hides or blocks.
 * Any failure, a missing binding or a reached daily cap leaves ai_score NULL, shown as "unscored".
 *
 * Neuron budget. The free allowance is 10,000 neurons a day; we stop at DAILY_NEURON_CAP.
 * Cloudflare's rate for this model is 44,003 neurons per million input tokens and 2,730 per
 * million output tokens. A call is estimated as ceil(chars / 3) + PROMPT_OVERHEAD input tokens
 * (Llama Guard wraps the text in a ~300 token policy prompt) and OUTPUT_TOKENS output tokens,
 * so a typical comment costs about 25 neurons and the cap allows roughly 350 items a day.
 * The estimate is booked BEFORE the call (so a crash cannot undercount) and is never refunded.
 */
export const AI_MODEL = "@cf/meta/llama-guard-3-8b";
export const DAILY_NEURON_CAP = 9_000;
export const NEURONS_PER_M_INPUT = 44_003;
export const NEURONS_PER_M_OUTPUT = 2_730;
export const PROMPT_OVERHEAD = 300;
export const OUTPUT_TOKENS = 20;
export const MAX_CHARS = 2_000;

export interface AiLike {
  run(model: string, input: unknown): Promise<unknown>;
}

export const estimateNeurons = (chars: number): number =>
  Math.max(1, Math.ceil(((Math.ceil(Math.min(chars, MAX_CHARS) / 3) + PROMPT_OVERHEAD) * NEURONS_PER_M_INPUT + OUTPUT_TOKENS * NEURONS_PER_M_OUTPUT) / 1_000_000));

/** Llama Guard answers "safe" or "unsafe\nS1,S5" (as text, or as an object on some API versions). */
export function parseVerdict(out: unknown): { score: number; label: string } | null {
  let r: unknown = out && typeof out === "object" && "response" in out ? (out as { response: unknown }).response : out;
  if (typeof r === "string") {
    const t = r.trim().toLowerCase();
    if (t === "safe") return { score: 0, label: "safe" };
    if (t.startsWith("unsafe")) {
      const cats = (t.match(/\bs\d{1,2}\b/g) ?? []).map((c) => c.toUpperCase());
      return { score: 1, label: cats.length ? cats.join(",") : "unsafe" };
    }
    return null;
  }
  if (r && typeof r === "object" && "safe" in r) {
    const o = r as { safe: unknown; categories?: unknown };
    if (o.safe === true) return { score: 0, label: "safe" };
    if (o.safe === false) {
      const cats = Array.isArray(o.categories) ? o.categories.filter((c): c is string => typeof c === "string").map((c) => c.toUpperCase()) : [];
      return { score: 1, label: cats.length ? cats.join(",") : "unsafe" };
    }
  }
  return null;
}

const today = (now: number): string => new Date(now).toISOString().slice(0, 10);

/**
 * Book `n` neurons for today unless that would pass the cap. One atomic UPSERT, so two
 * parallel requests cannot both slip under the cap.
 */
export async function reserveNeurons(db: D1Database, n: number, now: number): Promise<boolean> {
  const r = await db
    .prepare(
      `INSERT INTO ai_usage (day, neurons, calls) VALUES (?1, ?2, 1)
       ON CONFLICT(day) DO UPDATE SET neurons = neurons + ?2, calls = calls + 1 WHERE neurons + ?2 <= ?3`,
    )
    .bind(today(now), n, DAILY_NEURON_CAP)
    .run();
  return r.meta.changes === 1;
}

export type Target = "user_prices" | "comments";

/**
 * Score one item. Returns the stored score, or null when it stayed unscored. Never throws.
 * `version` guards against an edit that landed meanwhile: the UPDATE only applies while the
 * row still has no score (an edit resets ai_score to NULL, and a newer call scores the new text).
 */
export async function scoreItem(env: { DB: D1Database; AI?: unknown }, target: Target, id: number, text: string, now = Date.now()): Promise<number | null> {
  const ai = env.AI as AiLike | undefined;
  if (!ai || typeof ai.run !== "function") return null;
  const t = text.trim().slice(0, MAX_CHARS);
  if (!t) return null;
  try {
    if (!(await reserveNeurons(env.DB, estimateNeurons(t.length), now))) return null;
    const verdict = parseVerdict(await ai.run(AI_MODEL, { messages: [{ role: "user", content: t }] }));
    if (!verdict) return null;
    // `target` is one of two constants, never user input.
    await env.DB.prepare(`UPDATE ${target} SET ai_score = ?, ai_label = ? WHERE id = ? AND ai_score IS NULL`).bind(verdict.score, verdict.label, id).run();
    return verdict.score;
  } catch (e) {
    console.error("ai triage failed", e instanceof Error ? e.message : "error");
    return null;
  }
}

export async function neuronsToday(db: D1Database, now = Date.now()): Promise<{ neurons: number; calls: number }> {
  return (await db.prepare(`SELECT neurons, calls FROM ai_usage WHERE day = ?`).bind(today(now)).first<{ neurons: number; calls: number }>()) ?? { neurons: 0, calls: 0 };
}
