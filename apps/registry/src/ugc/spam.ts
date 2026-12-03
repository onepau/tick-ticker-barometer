/**
 * Spam heuristics: pure functions that return a list of flag names. A flag never blocks
 * anything; it only puts the item higher in the admin queue and shows why.
 *
 * Settings come from the D1 `site_text` table (keys `spam-blocklist`, `spam-shorteners`,
 * `spam-thresholds`, see migration 0017) with the built-in defaults below when a key is
 * absent. The repo is public, so the defaults are deliberately generic.
 */

export interface SpamConfig {
  /** Flag `links` when the text holds at least this many links. */
  linkFlagAt: number;
  /** Flag `repeat-chars` for a run of this many identical characters. */
  repeatRun: number;
  /** Flag `all-caps` when this share of the letters is upper case ... */
  capsRatio: number;
  /** ... and there are at least this many letters. */
  capsMinLetters: number;
  /** An account younger than this many hours is flagged `new-account` (and gets the lower price limit). */
  newAccountHours: number;
  blocklist: string[];
  shorteners: string[];
}

export const DEFAULT_SHORTENERS = [
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly",
  "shorturl.at", "tiny.cc", "rb.gy", "lnkd.in", "s.id", "v.gd",
];
/** Contact-redirect and link-in-bio hosts that spammers use instead of a real source. */
export const DEFAULT_BLOCKLIST = ["t.me", "wa.me", "linktr.ee", "discord.gg"];

export const DEFAULT_CONFIG: SpamConfig = {
  linkFlagAt: 2,
  repeatRun: 8,
  capsRatio: 0.7,
  capsMinLetters: 12,
  newAccountHours: 24,
  blocklist: DEFAULT_BLOCKLIST,
  shorteners: DEFAULT_SHORTENERS,
};

export const SPAM_KEYS = ["spam-blocklist", "spam-shorteners", "spam-thresholds"] as const;

/** One domain per line; blank lines and `#` comments ignored; a scheme or path is tolerated. */
export function parseDomainList(body: string | undefined | null): string[] | null {
  if (body == null) return null;
  const out: string[] = [];
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith("#")) continue;
    const host = line.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0]!;
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) out.push(host);
  }
  return out;
}

/** The merged configuration from raw `site_text` bodies (key → body). Unknown or invalid values keep the default. */
export function parseConfig(rows: Record<string, string | undefined>): SpamConfig {
  const cfg: SpamConfig = { ...DEFAULT_CONFIG };
  cfg.blocklist = parseDomainList(rows["spam-blocklist"]) ?? DEFAULT_BLOCKLIST;
  cfg.shorteners = parseDomainList(rows["spam-shorteners"]) ?? DEFAULT_SHORTENERS;
  const t = rows["spam-thresholds"];
  if (t) {
    for (const raw of t.split(/\r?\n/)) {
      const m = /^\s*([a-z-]+)\s*=\s*([0-9.]+)\s*$/.exec(raw);
      if (!m) continue;
      const n = Number(m[2]);
      if (!Number.isFinite(n)) continue;
      switch (m[1]) {
        case "link-flag-at": if (n >= 1) cfg.linkFlagAt = Math.floor(n); break;
        case "repeat-run": if (n >= 3) cfg.repeatRun = Math.floor(n); break;
        case "caps-ratio": if (n > 0 && n <= 1) cfg.capsRatio = n; break;
        case "caps-min-letters": if (n >= 1) cfg.capsMinLetters = Math.floor(n); break;
        case "new-account-hours": if (n >= 0) cfg.newAccountHours = n; break;
      }
    }
  }
  return cfg;
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
// Scheme-less "host.tld/path" (a path or query makes it unmistakably a link).
const BARE_RE = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\/[^\s<>"')\]]*/gi;

/** Every link in the text, lower-cased, without duplicates. */
export function extractLinks(text: string): string[] {
  // Keyed without scheme and www, so "https://a.example/x" matched by both patterns counts once.
  const byKey = new Map<string, string>();
  for (const re of [URL_RE, BARE_RE])
    for (const m of text.matchAll(re)) {
      const link = m[0].toLowerCase().replace(/[.,;:!?]+$/, "");
      const key = link.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "");
      if (!byKey.has(key) || /^[a-z]+:\/\//.test(link)) byKey.set(key, link);
    }
  return [...byKey.values()];
}

export function hostOfLink(link: string): string {
  return link.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0] ?? "";
}

const onDomain = (host: string, domains: string[]): boolean => domains.some((d) => host === d || host.endsWith(`.${d}`));

/** True when a listed domain appears anywhere in the text, even without a scheme ("bit.ly/x", "join t.me"). */
function mentions(lower: string, domains: string[]): boolean {
  return domains.some((d) => new RegExp(`(?:^|[^a-z0-9-])(?:[a-z0-9-]+\\.)*${d.replace(/\./g, "\\.")}(?![a-z0-9-])`).test(lower));
}

export interface SpamInput {
  /** The reader's free text (comment body; for a price, the source description and model). */
  text: string;
  /** Extra links that are not in the text (a price's source link). */
  urls?: string[];
  /** Milliseconds since the account was created. */
  accountAgeMs: number;
  /** The same user already sent this exact text in the last 24 hours (a database lookup done by the caller). */
  duplicate: boolean;
}

export const FLAG_NAMES = ["links", "shortener", "blocklist", "repeat-chars", "all-caps", "duplicate", "new-account"] as const;

export function spamFlags(input: SpamInput, cfg: SpamConfig = DEFAULT_CONFIG): string[] {
  const flags: string[] = [];
  const lower = input.text.toLowerCase();
  const links = new Set([...extractLinks(input.text), ...(input.urls ?? []).map((u) => u.toLowerCase())]);
  if (links.size >= cfg.linkFlagAt) flags.push("links");
  const hosts = [...links].map(hostOfLink);
  const urlText = `${lower} ${[...links].join(" ")}`;
  if (hosts.some((h) => onDomain(h, cfg.shorteners)) || mentions(urlText, cfg.shorteners)) flags.push("shortener");
  if (hosts.some((h) => onDomain(h, cfg.blocklist)) || mentions(urlText, cfg.blocklist)) flags.push("blocklist");
  if (new RegExp(`(.)\\1{${cfg.repeatRun - 1},}`, "su").test(input.text)) flags.push("repeat-chars");
  const letters = [...input.text].filter((ch) => ch.toLowerCase() !== ch.toUpperCase());
  if (letters.length >= cfg.capsMinLetters && letters.filter((ch) => ch === ch.toUpperCase()).length / letters.length >= cfg.capsRatio) flags.push("all-caps");
  if (input.duplicate) flags.push("duplicate");
  if (input.accountAgeMs < cfg.newAccountHours * 3_600_000) flags.push("new-account");
  return flags;
}

/** Stored form: comma-separated, NULL when there are none. */
export const serializeFlags = (flags: string[]): string | null => (flags.length ? flags.join(",") : null);
export const parseFlags = (s: string | null | undefined): string[] => (s ? s.split(",").filter(Boolean) : []);

/** SQL expression: how many flags a row has (for ORDER BY). `col` is a trusted column name. */
export const flagCountSql = (col: string): string =>
  `CASE WHEN ${col} IS NULL OR ${col} = '' THEN 0 ELSE length(${col}) - length(replace(${col}, ',', '')) + 1 END`;

/** UTC "YYYY-MM-DD HH:MM:SS" (D1's datetime('now')) to epoch ms. */
export const sqlTimeMs = (s: string): number => Date.parse(`${s.replace(" ", "T")}Z`);
