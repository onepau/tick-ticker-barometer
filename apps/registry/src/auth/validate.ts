/** Input rules for sign-up and the account page. */

export function normaliseEmail(v: unknown): string | null {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return s.length <= 254 && /^[^\s@<>()",;:\\]+@[^\s@<>()",;:\\]+\.[^\s@<>()",;:\\]+$/.test(s) ? s : null;
}

export const NAME_MIN = 3;
export const NAME_MAX = 30;

/** Compared after lower-casing and dropping spaces, dots, dashes and underscores. */
const RESERVED = new Set([
  "admin", "administrator", "moderator", "mod", "staff", "support", "help", "official", "owner", "editor",
  "editorial", "team", "system", "root", "webmaster", "postmaster", "security", "abuse", "noreply",
  "tickticker", "tick", "ticker", "tickticker", "tickticker.com", "paul", "paulo", "oneil", "poneil",
  "deletedreader", "areader", "reader", "readers", "anonymous", "anon", "guest", "null", "undefined",
]);

const reservedKey = (s: string): string => s.toLowerCase().replace(/[ ._-]/g, "");

export type NameResult = { ok: true; name: string } | { ok: false; error: string };

export function cleanDisplayName(v: unknown): NameResult {
  const s = (typeof v === "string" ? v : "").normalize("NFKC").replace(/\s+/g, " ").trim();
  const length = [...s].length;
  if (length < NAME_MIN || length > NAME_MAX) return { ok: false, error: `Please choose a display name of ${NAME_MIN} to ${NAME_MAX} characters.` };
  if (!/^[\p{L}\p{N} ._-]+$/u.test(s) || !/[\p{L}\p{N}]/u.test(s))
    return { ok: false, error: "A display name may use letters, numbers, spaces, dots, dashes and underscores only." };
  if (RESERVED.has(reservedKey(s))) return { ok: false, error: "That display name is reserved. Please choose another." };
  return { ok: true, name: s };
}
