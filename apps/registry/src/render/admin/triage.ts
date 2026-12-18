/** How spam flags and the AI score read in the admin queues. Both only sort; neither decides anything. */
import { escapeHtml } from "../html.ts";
import { parseFlags } from "../../ugc/spam.ts";

export const flagsText = (flags: string | null | undefined): string => {
  const f = parseFlags(flags);
  return f.length ? f.join(", ") : "none";
};

export const aiText = (score: number | null | undefined, label: string | null | undefined): string =>
  score == null ? "unscored" : score >= 0.5 ? `unsafe${label && label !== "unsafe" ? ` (${label})` : ""}` : "safe";

/** A compact line for list rows. */
export const triageCell = (flags: string | null | undefined, score: number | null | undefined, label: string | null | undefined): string => {
  const f = parseFlags(flags);
  return `${f.length ? `<strong>${escapeHtml(f.join(", "))}</strong>` : '<span class="muted">no flags</span>'} · AI ${escapeHtml(aiText(score, label))}`;
};
