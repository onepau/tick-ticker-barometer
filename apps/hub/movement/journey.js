// What the watch does as the page scrolls: rest, come apart, become links. Pure numbers in,
// pure numbers out, so the page and its tests share one description.
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const span = (x, a, b) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/** progress 0–1 along the section, for a stage of w × h CSS pixels. */
export function journey(progress, w, h) {
  const portrait = w < 900;
  const apart = span(progress, 0.06, 0.52);
  // On a phone the watch sits between the text and the scroll cue. Same sums as --d in index.html.
  const small = Math.max(h * 0.4, Math.min(w * 0.94, h * 0.52, h - 394));
  const rest = portrait
    ? { d: small, x: w * 0.5, y: h - 174 - small / 2 }
    : { d: Math.min(h * 0.78, w * 0.45), x: w * 0.725, y: h * 0.5 }; // mirrored by --d and .hero in index.html
  // On a phone the stack comes apart upwards; on a wide screen, sideways.
  const open = portrait
    ? { d: Math.min(w * 0.66, h * 0.36), x: w * 0.5, y: h * 0.5, yaw: -0.28, pitch: 1.02 }
    : { d: Math.min(h * 0.6, w * 0.36), x: w * 0.5, y: h * 0.5, yaw: -0.95, pitch: 0.4 };
  return {
    explode: apart,
    links: clamp((progress - 0.6) / 0.3),
    diameter: mix(rest.d, open.d, apart),
    x: mix(rest.x, open.x, apart),
    y: mix(rest.y, open.y, apart),
    yaw: mix(-0.14, open.yaw, apart),
    pitch: mix(0.17, open.pitch, apart),
    text: 1 - span(progress, 0.05, 0.2),
    labels: span(progress, 0.8, 0.93),
  };
}
