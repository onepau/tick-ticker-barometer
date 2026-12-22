/**
 * The price galaxy: every publicly priced reference as a star. Depth is the list price on a
 * logarithmic scale; each brand is a constellation at its own bearing. Pure functions, run on
 * the server, so the browser only draws.
 */
import {
  convertToChf,
  type FxSnapshot,
  type PriceIndexPrice,
  type PriceIndexRow,
} from "@baromontres/shared/price-public";

type MarketCode = PriceIndexPrice["market_code"];

/** Units of depth per tenfold change in price. */
export const DECADE = 100;

export interface GalaxyPrice {
  market: MarketCode;
  currency: string;
  /** Minor units of `currency`: the list price as captured. */
  amount: number;
}

export interface GalaxyStar {
  /** Index into `brands`. */
  b: number;
  slug: string;
  name: string;
  ref: string;
  /** Captured list prices; the first one places the star. */
  prices: GalaxyPrice[];
  /** The first price in Swiss francs (minor units); equal to it when it is already in francs. */
  chf: number;
  /** Across, up and depth. */
  p: [number, number, number];
}

export interface Galaxy {
  /** Cheapest first. */
  stars: GalaxyStar[];
  brands: { slug: string; name: string; count: number }[];
  /** Constellation lines: pairs of star indexes, always within one brand. */
  lines: [number, number][];
  /** Date of the ECB rates used to place prices that are not in Swiss francs. */
  fxDate: string | null;
}

/** 0–1, always the same for the same text. */
export function unit(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822519);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Some captured names are a whole product card's text. Past this length, use the family or reference. */
export const MAX_NAME = 60;
const starName = (r: PriceIndexRow): string =>
  r.ref_name && r.ref_name.length <= MAX_NAME ? r.ref_name : (r.family ?? r.ref_code);

const round = (x: number): number => Math.round(x * 100) / 100;

export function buildGalaxy(
  rows: PriceIndexRow[],
  prices: PriceIndexPrice[],
  fx: FxSnapshot,
): Galaxy {
  const byRef = new Map<string, GalaxyPrice[]>();
  // `prices` is in market order (Switzerland first), so prices[0] is the Swiss price if there is one.
  for (const p of prices) {
    const list = byRef.get(p.reference_slug) ?? [];
    list.push({ market: p.market_code, currency: p.currency, amount: p.amount_minor });
    byRef.set(p.reference_slug, list);
  }
  let fxDate: string | null = null;
  const found: (Omit<GalaxyStar, "b" | "p"> & { brand: string; brandName: string })[] = [];
  for (const r of rows) {
    // Place the star by its first price that can be expressed in francs, and show that one first.
    const list = byRef.get(r.reference_slug) ?? [];
    for (let i = 0; i < list.length; i++) {
      const first = list[i]!;
      const chf = first.currency === "CHF" ? { chfMinor: first.amount, rateDate: null } : convertToChf(first.amount, first.currency, fx);
      if (!chf) continue;
      if (chf.rateDate && (!fxDate || chf.rateDate > fxDate)) fxDate = chf.rateDate;
      found.push({
        brand: r.brand_slug, brandName: r.brand_name, slug: r.reference_slug,
        name: starName(r), ref: r.ref_code,
        prices: [first, ...list.filter((_, k) => k !== i)], chf: chf.chfMinor,
      });
      break;
    }
  }
  if (!found.length) return { stars: [], brands: [], lines: [], fxDate: null };
  found.sort((a, b) => a.chf - b.chf || (a.slug < b.slug ? -1 : 1));

  const byBrand = new Map<string, { name: string; at: number[] }>();
  found.forEach((s, i) => {
    const e = byBrand.get(s.brand) ?? { name: s.brandName, at: [] };
    e.at.push(i);
    byBrand.set(s.brand, e);
  });
  // Neighbours in price get bearings far apart (the golden angle), so constellations do not pile up.
  const order = [...byBrand].sort((a, b) => a[1].at[a[1].at.length >> 1]! - b[1].at[b[1].at.length >> 1]!);
  const floor = Math.log10(found[0]!.chf);
  const stars: GalaxyStar[] = new Array(found.length);
  const lines: [number, number][] = [];
  order.forEach(([slug, { at }], b) => {
    const bearing = b * 2.39996;
    const away = 15 + 9 * unit(slug);
    at.forEach((i, k) => {
      const { brand: _b, brandName: _n, ...s } = found[i]!;
      const turn = unit(s.slug) * Math.PI * 2, spread = 7.5 * Math.sqrt(unit(`${s.slug}#`));
      stars[i] = {
        ...s, b,
        p: [
          round(Math.cos(bearing) * away + Math.cos(turn) * spread),
          round(Math.sin(bearing) * away * 0.8 + Math.sin(turn) * spread),
          round((Math.log10(s.chf) - floor) * DECADE),
        ],
      };
      // Join each star to its nearest neighbour among the dozen just below it in price.
      let best = -1, near = Infinity;
      for (const j of at.slice(Math.max(0, k - 12), k)) {
        const [x, y, z] = stars[j]!.p, [u, v, w] = stars[i]!.p;
        const d = Math.hypot(x - u, y - v, z - w);
        if (d < near) { near = d; best = j; }
      }
      if (best >= 0) lines.push([best, i]);
    });
  });
  return {
    stars, lines, fxDate,
    brands: order.map(([slug, { name, at }]) => ({ slug, name, count: at.length })),
  };
}
