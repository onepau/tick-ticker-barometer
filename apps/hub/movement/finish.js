// Materials, surface finishes and studio light, all generated in code.
import {
  AdditiveBlending, BackSide, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, MultiplyBlending,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SphereGeometry, SRGBColorSpace, Vector2,
} from "three";

function pixels(w, h, fn) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d"), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b] = fn(x / w, 1 - y / h, y * w + x), o = (y * w + x) * 4;
    d.data[o] = r * 255; d.data[o + 1] = gg * 255; d.data[o + 2] = b * 255; d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const normal = (nx, ny) => { const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)); return [nx / 2 + 0.5, ny / 2 + 0.5, nz / 2 + 0.5]; };

/** Repeatable noise, so every visit and every video frame gets the same metal. */
const noise = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

/**
 * Geneva stripes. Each band is hollow and was cut by a turning abrasive, so it goes from light
 * to dark across its width, ends in a crisp edge and carries fine curved strokes.
 */
const STROKES = 512;
const STROKE = Array.from({ length: STROKES }, (_, i) => noise(i)); // looked up, as it is read twice per pixel
const stroke = (u, v) => STROKE[Math.floor((((v + 0.05 * Math.cos((u - 0.5) * 2.6)) % 1) + 1) * STROKES) % STROKES];
const stripes = () => pixels(256, STROKES, (u, v) => normal((u - 0.5) * 0.62, (stroke(u, v) - 0.5) * 0.1));
const stripeTone = () => pixels(256, STROKES, (u, v) => {
  const edge = Math.min(1, u / 0.05, (1 - u) / 0.02); // the thin dark line where two bands meet
  const g = (0.56 + 0.44 * Math.pow(u, 0.85)) * (0.72 + 0.28 * edge) * (0.93 + 0.07 * stroke(u, v));
  return [g, g, g];
});

/**
 * Perlage: overlapping spots, each brushed in circles, where the last one struck lies on top.
 * fn gets the offset from that spot's centre and its radius. Only the spots that can reach a
 * pixel are tried, from the top one down, and the answer is kept for all three maps: this ran
 * for over a second on a slow phone when every pixel tried every spot.
 */
const SPOTS = 4, SPOT = 0.166, SPOT_MAP = 512;
export function topSpot(u, v) {
  const top = Math.min(SPOTS + 1, Math.floor((v + SPOT) * SPOTS)), bottom = Math.max(-1, Math.ceil((v - SPOT) * SPOTS));
  for (let j = top; j >= bottom; j--) {
    const shift = j % 2 ? 0.5 : 0, dy = v - j / SPOTS;
    const right = Math.min(SPOTS + 1, Math.floor((u + SPOT) * SPOTS - shift)), left = Math.max(-1, Math.ceil((u - SPOT) * SPOTS - shift));
    for (let i = right; i >= left; i--) {
      const dx = u - (i + shift) / SPOTS, r = Math.hypot(dx, dy);
      if (r < SPOT) return [dx / SPOT, dy / SPOT, r / SPOT];
    }
  }
  return [0, 0, 0];
}
let spotMap;
const spots = (fn) => {
  if (!spotMap) {
    spotMap = new Array(SPOT_MAP * SPOT_MAP);
    for (let y = 0; y < SPOT_MAP; y++) for (let x = 0; x < SPOT_MAP; x++) spotMap[y * SPOT_MAP + x] = topSpot(x / SPOT_MAP, 1 - y / SPOT_MAP);
  }
  return pixels(SPOT_MAP, SPOT_MAP, (u, v, k) => fn(...spotMap[k]));
};
const perlage = () => spots((x, y, r) => normal(x * 0.4 + (r ? (x / r) * 0.05 * Math.sin(r * 60) : 0), y * 0.4 + (r ? (y / r) * 0.05 * Math.sin(r * 60) : 0)));
const perlageTone = () => spots((x, y, r) => {
  const g = (1 - 0.32 * r * r) * (r > 0.92 ? 0.62 : 1) * (0.94 + 0.06 * Math.sin(r * 60));
  return [g, g, g];
});
const perlageBrush = () => spots((x, y, r) => (r ? [-y / r / 2 + 0.5, x / r / 2 + 0.5, 1] : [1, 0.5, 0]));

/** Direction map for circular brushing: highlights fan out from the centre of a wheel. */
const circular = () => pixels(256, 256, (u, v) => {
  const a = Math.atan2(v - 0.5, u - 0.5);
  return [-Math.sin(a) / 2 + 0.5, Math.cos(a) / 2 + 0.5, 1];
});

/** Run a stepped job in one go. */
export function finish(steps) {
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}
export const finishes = () => finish(finishSteps());

/** The same, pausing after each texture so that a page can stay responsive. */
export function* finishSteps() {
  const maps = {}, make = { stripes, stripeTone, circular, perlage, perlageTone, perlageBrush };
  for (const k in make) { maps[k] = make[k](); yield; }
  spotMap = undefined;
  for (const k of ["stripes", "stripeTone"]) { maps[k].repeat.set(1 / 1.5, 1 / 6); maps[k].rotation = 0.6; }
  for (const k of ["perlage", "perlageTone", "perlageBrush"]) maps[k].repeat.set(1 / 4.8, 1 / 4.8);
  for (const k of ["stripeTone", "perlageTone"]) maps[k].colorSpace = SRGBColorSpace;
  const metal = (color, roughness, extra = {}) => new MeshStandardMaterial({ color, metalness: 1, roughness, ...extra });
  const brushed = (color, radius, roughness = 0.34, strength = 0.8) => {
    const map = maps.circular.clone();
    map.repeat.set(0.5 / radius, 0.5 / radius);
    map.offset.set(0.5, 0.5);
    map.needsUpdate = true;
    return new MeshPhysicalMaterial({ color, metalness: 1, roughness, anisotropy: strength, anisotropyMap: map });
  };
  const filter = (color) => new MeshBasicMaterial({ color, transparent: true, premultipliedAlpha: true, depthWrite: false, toneMapped: false, blending: MultiplyBlending });
  const m = {
    brushed,
    plate: new MeshPhysicalMaterial({ color: 0xc9c5be, metalness: 1, roughness: 0.36, map: maps.perlageTone, normalMap: maps.perlage, normalScale: new Vector2(0.9, 0.9), anisotropy: 0.75, anisotropyMap: maps.perlageBrush, envMapIntensity: 0.95 }),
    // Bridges take three finishes: striped tops, mirror-polished bevels and satin flanks.
    striped: metal(0xffffff, 0.24, { envMapIntensity: 1.35, map: maps.stripeTone, normalMap: maps.stripes }),
    mirror: metal(0xffffff, 0.035, { envMapIntensity: 1.25 }),
    flank: metal(0x8e8b85, 0.42),
    steel: metal(0xdcdcda, 0.2),
    dark: metal(0x8a8478, 0.32),
    gold: metal(0xe0b566, 0.24),
    brass: metal(0xd2a75a, 0.32),
    blue: metal(0x17458c, 0.14),
    ruby: new MeshPhysicalMaterial({ color: 0x8a0a2a, metalness: 0, roughness: 0.12, clearcoat: 0.5, clearcoatRoughness: 0.05, emissive: 0x45000f, emissiveIntensity: 0.4 }),
    // A jewel is clear: the stone filters the light coming back from its seat, and its
    // polished surface adds reflections on top. Two passes, no refraction buffer needed.
    stone: filter(0xc21238), stoneEdge: filter(0x8c0a26), stoneSink: filter(0xd42048),
    gloss: new MeshPhysicalMaterial({ color: 0x000000, metalness: 0, roughness: 0.05, ior: 1.77, transparent: true, depthWrite: false, blending: AdditiveBlending }),
    ink: new MeshStandardMaterial({ color: 0x211c15, roughness: 0.6, metalness: 0 }),
    enamel: new MeshPhysicalMaterial({ color: 0xeceae6, roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    spring: metal(0x2b6cc0, 0.28),
  };
  m.bridge = [m.striped, m.mirror, m.flank];
  m.polished = [m.steel, m.mirror, m.steel];
  m.dispose = () => {
    for (const k in maps) maps[k].dispose();
    for (const k in m) if (m[k].isMaterial) m[k].dispose();
  };
  return m;
}

/**
 * A photographer's light tent. A flat top seen from the front reflects what is behind the
 * camera; a 45 degree bevel reflects the horizon all round the watch. So the horizon gets
 * bright strips with black between them, which is what makes a polished bevel flash.
 */
export function studio(renderer) {
  const s = new Scene();
  s.add(new Mesh(new SphereGeometry(50, 32, 16), new MeshBasicMaterial({ color: new Color(0.2, 0.195, 0.19), side: BackSide })));
  const card = (x, y, z, w, h, r, g, b) => {
    const p = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(r, g, b), side: 2 }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    s.add(p);
  };
  /** A card on the horizon: angle in degrees (0 right, 90 top), angular width, brightness, tint. */
  const strip = (deg, width, level, warm = 0, z = 2, tall = 22) => {
    const a = (deg * Math.PI) / 180;
    card(30 * Math.cos(a), 30 * Math.sin(a), z, 60 * Math.tan((width * Math.PI) / 360), tall, level * (1 + warm), level, level * (1 - warm));
  };
  // Behind the camera: one large soft box up and to the left, a smaller fill on the right.
  card(-15, 20, 26, 26, 14, 6.4, 6.2, 5.9);
  card(20, 4, 28, 9, 20, 2.6, 2.7, 2.9);
  card(0, 2, 38, 14, 14, 1.9, 1.85, 1.8);
  card(-2, -26, 20, 30, 7, 1.3, 1.2, 1.05);
  strip(122, 44, 7.5, 0.02);
  strip(78, 10, 5);
  strip(20, 26, 4.6, -0.03);
  strip(200, 16, 4.2, -0.05);
  strip(252, 20, 2.4, 0.08);
  strip(318, 12, 3.6);
  for (const deg of [50, 160, 225, 285, 345]) strip(deg, 24, 0.012, 0, 1);
  const gen = new PMREMGenerator(renderer);
  const rt = gen.fromScene(s, 0.004, 0.1, 100, { size: 512 });
  gen.dispose();
  s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt;
}

/** Soft shadow for the page behind the watch. */
export function groundShadow(size) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d"), f = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, a] of [[0, 0.5], [0.62, 0.42], [0.74, 0.2], [0.87, 0.05], [1, 0]]) f.addColorStop(at, `rgba(46,36,22,${a})`);
  g.fillStyle = f;
  g.fillRect(0, 0, 256, 256);
  const map = new CanvasTexture(c);
  map.colorSpace = SRGBColorSpace;
  return new Mesh(new PlaneGeometry(size, size), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
}
