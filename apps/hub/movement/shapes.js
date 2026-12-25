// Geometry built from code: gears, bridges drawn as smooth unions of rounded bars, and the
// hairspring. Nothing is loaded from a model file.
import { BufferAttribute, BufferGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, ShapeUtils, Vector2 } from "three";

const TAU = Math.PI * 2;
const at = (r, a) => new Vector2(r * Math.cos(a), r * Math.sin(a));

const extrude = (shape, depth, bevel = 0.05, curveSegments = 24) => {
  const g = new ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.01), bevelEnabled: bevel > 0, bevelThickness: bevel,
    bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments,
  });
  g.translate(0, 0, bevel);
  return g;
};

const circleHole = (x, y, r) => {
  const p = new Path();
  p.absarc(x, y, r, 0, TAU, true);
  return p;
};

/** Openings between the arms of a wheel. */
function crossings(shape, count, inner, outer, arm) {
  for (let i = 0; i < count; i++) {
    const a0 = (i * TAU) / count, a1 = ((i + 1) * TAU) / count;
    const dIn = Math.asin(Math.min(0.95, arm / 2 / inner)), dOut = Math.asin(arm / 2 / outer);
    if (a1 - dIn <= a0 + dIn) continue;
    const pts = [], n = 18;
    for (let k = 0; k <= n; k++) pts.push(at(outer, a0 + dOut + ((a1 - a0 - 2 * dOut) * k) / n));
    for (let k = 0; k <= 8; k++) pts.push(at(inner, a1 - dIn - ((a1 - a0 - 2 * dIn) * k) / 8));
    shape.holes.push(new Path(pts));
  }
}

/** A toothed wheel; tooth 0 points along +x. */
export function gear({ teeth, module, depth, bore = 0.3, arms = 0, hub = 0.9, rim = 0.5, arm = 0.45, bevel = 0.04 }) {
  const rp = (teeth * module) / 2, h = Math.PI / teeth;
  const root = rp - 1.2 * module, tip = rp + 0.95 * module;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i * TAU) / teeth;
    pts.push(at(root, a - h * 0.62), at(rp, a - h * 0.45), at(rp + (tip - rp) * 0.62, a - h * 0.3),
      at(tip, a - h * 0.1), at(tip, a + h * 0.1), at(rp + (tip - rp) * 0.62, a + h * 0.3),
      at(rp, a + h * 0.45), at(root, a + h * 0.62));
  }
  const s = new Shape(pts);
  if (arms) crossings(s, arms, hub, root - rim, arm);
  if (bore) s.holes.push(circleHole(0, 0, bore));
  return extrude(s, depth, Math.min(bevel, module * 0.3));
}

/** Club-toothed escape wheel, 15 raked teeth, turning anticlockwise. */
export function escapeWheel({ teeth, radius, depth }) {
  const p = TAU / teeth;
  const ring = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * p; // the locking corner of tooth i
    ring.push(at(radius * 0.71, a - p * 0.62), at(radius * 0.9, a - p * 0.24), at(radius * 1.02, a - p * 0.17),
      at(radius, a), at(radius * 0.88, a - p * 0.04), at(radius * 0.74, a + p * 0.06), at(radius * 0.71, a + p * 0.2));
  }
  const s = new Shape(ring);
  crossings(s, 4, radius * 0.24, radius * 0.6, 0.24);
  s.holes.push(circleHole(0, 0, 0.12));
  return extrude(s, depth, 0.025);
}

export function ring(outer, inner, depth, bevel = 0.05) {
  return machined([[inner, 0], [outer, 0], [outer, depth - bevel], [outer - bevel, depth], [inner + bevel, depth], [inner, depth - bevel], [inner, 0]], 160);
}

export function disc(outer, holes, depth, bevel = 0.08) {
  const s = new Shape();
  s.absarc(0, 0, outer, 0, TAU, false);
  for (const [x, y, r] of holes) s.holes.push(circleHole(x, y, r));
  return extrude(s, depth, bevel, 96);
}

/** Turned part from a profile of [radius, z] pairs. */
export function turned(profile, segments = 40) {
  const g = new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), segments);
  g.rotateX(Math.PI / 2);
  return g;
}

/** Turned part with crisp edges: every step of the profile is its own flat or cone. */
export function machined(profile, segments = 96) {
  const out = faces();
  for (let k = 0; k + 1 < profile.length; k++) {
    const [r0, z0] = profile[k], [r1, z1] = profile[k + 1], l = Math.hypot(r1 - r0, z1 - z0);
    if (!l) continue;
    const nr = (z1 - z0) / l, nz = -(r1 - r0) / l;
    const v = (r, z, a) => [r * Math.cos(a), r * Math.sin(a), z, nr * Math.cos(a), nr * Math.sin(a), nz];
    for (let i = 0; i < segments; i++) {
      const a = (i * TAU) / segments, b = ((i + 1) * TAU) / segments;
      out.quad(v(r0, z0, a), v(r0, z0, b), v(r1, z1, b), v(r1, z1, a));
    }
  }
  return out.geometry();
}

/** Collects triangles of [x, y, z, nx, ny, nz] corners, each turned to face its own normal. */
function faces() {
  const P = [], N = [], U = [], groups = [];
  const tri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [0, 1, 2].map((i) => a[3 + i] + b[3 + i] + c[3 + i]);
    const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (Math.abs(d) < 1e-9) return;
    for (const p of d > 0 ? [a, b, c] : [a, c, b]) {
      P.push(p[0], p[1], p[2]); N.push(p[3], p[4], p[5]);
      // Finishes lie flat on tops; an upright side has no plan view, so it is unrolled by height.
      U.push(Math.abs(n[2]) > 0.6 ? p[0] : p[0] + p[1], Math.abs(n[2]) > 0.6 ? p[1] : p[2]);
    }
  };
  return {
    tri,
    quad: (a, b, c, d) => { tri(a, b, c); tri(a, c, d); },
    /** Everything added since the last call uses material `index`. */
    group: (index) => { const from = groups.reduce((s, g) => s + g[1], 0); groups.push([from, P.length / 3 - from, index]); },
    geometry: () => {
      const g = new BufferGeometry();
      for (const [name, list, size] of [["position", P, 3], ["normal", N, 3], ["uv", U, 2]]) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
      for (const [from, count, index] of groups) g.addGroup(from, count, index);
      return g;
    },
  };
}

export const polygon = (pts, depth, bevel = 0.04) => extrude(new Shape(pts.map(([x, y]) => new Vector2(x, y))), depth, bevel);

/** A ridged hand along +y: two facets meet on the centre line. */
export function dauphine(length, half, tail, height) {
  const tip = [0, length, 0], end = [0, -tail, 0], l = [-half, 0, 0], r = [half, 0, 0], top = [0, 0, height];
  const under = ([x, y]) => [x, y, -0.1];
  const tri = [l, top, tip, top, r, tip, end, top, l, end, r, top];
  for (const [a, b] of [[tip, l], [l, end], [end, r], [r, tip]]) tri.push(a, under(a), b, b, under(a), under(b));
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(tri.flat()), 3));
  g.computeVertexNormals();
  return g;
}

/**
 * A bridge: bars [x1, y1, r1, x2, y2, r2] merged with soft fillets, then cut by circles
 * [x, y, r]. The outline is traced from a distance field, whose slope also gives the exact
 * direction of the edge, so the polished bevel reflects without facets. Three materials:
 * top and underside, bevel, flank.
 */
export function bridge(bars, cuts, depth, { fillet = 0.9, step = 0.14, bevel = 0.09, within = null } = {}) {
  const bar = (x, y, [x1, y1, r1, x2, y2, r2]) => {
    const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l)) : 0;
    return Math.hypot(x - x1 - dx * t, y - y1 - dy * t) - (r1 + (r2 - r1) * t);
  };
  const smin = (a, b) => {
    const h = Math.max(fillet - Math.abs(a - b), 0) / fillet;
    return Math.min(a, b) - h * h * fillet * 0.25;
  };
  const field = (x, y) => {
    let d = 1e9;
    for (const b of bars) d = smin(d, bar(x, y, b));
    if (within) d = -smin(-d, within - Math.hypot(x, y)); // rounded, so the bevel can turn the corner
    for (const [cx, cy, r] of cuts) d = Math.max(d, r - Math.hypot(x - cx, y - cy));
    return d;
  };
  const loops = trace(field, bars, step);
  const area = (l) => Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
  loops.sort((a, b) => area(b) - area(a));
  const h = step * 0.2, out = faces();
  const rims = loops.filter((l, i) => !i || area(l) > 0.02).map((l) => l.map(([x, y]) => {
    const nx = field(x + h, y) - field(x - h, y), ny = field(x, y + h) - field(x, y - h), k = Math.hypot(nx, ny) || 1;
    return [x, y, nx / k, ny / k];
  }));
  const flat = (inset, z, nz) => {
    const at = rims.map((l) => l.map(([x, y, nx, ny]) => new Vector2(x - nx * inset, y - ny * inset))), all = at.flat();
    for (const t of ShapeUtils.triangulateShape(at[0], at.slice(1))) out.tri(...t.map((i) => [all[i].x, all[i].y, z, 0, 0, nz]));
  };
  /** A band round every edge from [inset, z] to [inset, z]; tilt 0 faces outwards, 1 upwards. */
  const band = (i0, z0, t0, i1, z1, t1) => {
    const v = ([x, y, nx, ny], inset, z, t) => { const a = (t * Math.PI) / 2, c = Math.cos(a); return [x - nx * inset, y - ny * inset, z, nx * c, ny * c, Math.sin(a)]; };
    for (const l of rims) l.forEach((p, i) => { const q = l[(i + 1) % l.length]; out.quad(v(p, i0, z0, t0), v(q, i0, z0, t0), v(q, i1, z1, t1), v(p, i1, z1, t1)); });
  };
  flat(bevel, depth, 1);
  flat(0, 0, -1);
  out.group(0);
  band(bevel, depth, 0.66, 0, depth - bevel * 0.9, 0.36); // slightly rounded, as by hand
  out.group(1);
  band(0, depth - bevel * 0.9, 0, 0, 0, 0);
  out.group(2);
  return out.geometry();
}

/** Marching squares: closed outlines where the field is zero. */
function trace(field, bars, step) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [ax, ay, ar, bx, by, br] of bars) {
    x0 = Math.min(x0, ax - ar, bx - br); x1 = Math.max(x1, ax + ar, bx + br);
    y0 = Math.min(y0, ay - ar, by - br); y1 = Math.max(y1, ay + ar, by + br);
  }
  x0 -= step * 3; y0 -= step * 3;
  const nx = Math.ceil((x1 - x0) / step) + 4, ny = Math.ceil((y1 - y0) / step) + 4;
  const v = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = field(x0 + i * step, y0 + j * step) || 1e-6;
  const next = new Map(), pts = new Map();
  // An edge is named by its lower-left node and direction; each crossing is one point.
  const edge = (i, j, horizontal) => {
    const key = (j * nx + i) * 2 + (horizontal ? 0 : 1);
    if (!pts.has(key)) {
      const a = v[j * nx + i], b = horizontal ? v[j * nx + i + 1] : v[(j + 1) * nx + i], t = a / (a - b);
      pts.set(key, [x0 + (i + (horizontal ? t : 0)) * step, y0 + (j + (horizontal ? 0 : t)) * step]);
    }
    return key;
  };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [v[j * nx + i] < 0, v[j * nx + i + 1] < 0, v[(j + 1) * nx + i + 1] < 0, v[(j + 1) * nx + i] < 0];
    const e = [() => edge(i, j, true), () => edge(i + 1, j, false), () => edge(i, j + 1, true), () => edge(i, j, false)];
    // Walk the cell anticlockwise: leave the inside at one edge, come back at the next.
    const out = [], back = [];
    for (let k = 0; k < 4; k++) if (c[k] !== c[(k + 1) % 4]) (c[k] ? out : back).push(k);
    for (const o of out) {
      let b = back[0];
      if (back.length === 2) b = back.find((q) => (q - o + 4) % 4 === 1) ?? back[0];
      next.set(e[o](), e[b]());
    }
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value, loop = [];
    let k = start;
    while (next.has(k)) { loop.push(pts.get(k)); const n = next.get(k); next.delete(k); k = n; }
    if (loop.length > 6) loops.push(loop);
  }
  return loops;
}

/** Hairspring: a flat ribbon whose inner end turns with the balance while the outer end is fixed. */
export class Hairspring {
  constructor({ inner = 0.55, outer = 2.7, turns = 9, height = 0.22, thickness = 0.035, points = 720 } = {}) {
    Object.assign(this, { inner, outer, turns, height, thickness, points });
    const g = (this.geometry = new BufferGeometry());
    this.pos = new BufferAttribute(new Float32Array((points + 1) * 4 * 3), 3);
    this.nor = new BufferAttribute(new Float32Array((points + 1) * 4 * 3), 3);
    const idx = [];
    for (let i = 0; i < points; i++) for (let k = 0; k < 4; k++) {
      const a = i * 4 + k, b = i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4;
      idx.push(a, c, b, b, c, d);
    }
    g.setIndex(idx);
    g.setAttribute("position", this.pos);
    g.setAttribute("normal", this.nor);
    this.update(0);
  }
  update(angle) {
    const { inner, outer, turns, height, thickness, points } = this, P = this.pos.array, N = this.nor.array;
    for (let i = 0; i <= points; i++) {
      const s = i / points;
      const a = angle * (1 - s) + TAU * turns * s;
      // Winding up draws the coils in; letting go pushes them out.
      const r = inner + (outer - inner) * s - angle * 0.09 * Math.sin(Math.PI * s);
      const c = Math.cos(a), q = Math.sin(a);
      const corners = [[-thickness, 0], [thickness, 0], [thickness, height], [-thickness, height]];
      for (let k = 0; k < 4; k++) {
        const o = (i * 4 + k) * 3, rr = r + corners[k][0], side = corners[k][0] > 0 ? 1 : -1;
        P[o] = rr * c; P[o + 1] = rr * q; P[o + 2] = corners[k][1];
        const nz = corners[k][1] > 0 ? 1.2 : -1.2, l = Math.hypot(1, nz);
        N[o] = (side * c) / l; N[o + 1] = (side * q) / l; N[o + 2] = nz / l;
      }
    }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}
