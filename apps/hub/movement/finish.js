// Materials, surface finishes and studio light, all generated in code.
import {
  BackSide, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene, SphereGeometry, Vector2,
} from "three";

function pixels(w, h, fn) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d"), d = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, gg, b] = fn(x / w, 1 - y / h), o = (y * w + x) * 4;
    d.data[o] = r * 255; d.data[o + 1] = gg * 255; d.data[o + 2] = b * 255; d.data[o + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const normal = (nx, ny) => { const nz = Math.sqrt(Math.max(0.05, 1 - nx * nx - ny * ny)); return [nx / 2 + 0.5, ny / 2 + 0.5, nz / 2 + 0.5]; };

/** Geneva stripes: broad parallel bands, each slightly hollow. */
const stripes = () => pixels(128, 4, (u) => normal((u - 0.5) * 0.34, 0));

/** Perlage: overlapping polished spots. */
const perlage = () => pixels(256, 256, (u, v) => {
  let n = [0, 0];
  for (let j = -1; j <= 4; j++) for (let i = -1; i <= 4; i++) {
    const cx = (i + (j % 2 ? 0.5 : 0)) / 4, cy = j / 4;
    const dx = u - cx, dy = v - cy, r = Math.hypot(dx, dy);
    if (r < 0.17) { const k = 0.05 * Math.sin(r * 150); n = r ? [(dx / r) * k + dx * 1.5, (dy / r) * k + dy * 1.5] : [0, 0]; }
  }
  return normal(n[0], n[1]);
});

/** Direction map for circular brushing: highlights fan out from the centre of a wheel. */
const circular = () => pixels(256, 256, (u, v) => {
  const a = Math.atan2(v - 0.5, u - 0.5);
  return [-Math.sin(a) / 2 + 0.5, Math.cos(a) / 2 + 0.5, 1];
});

export function finishes() {
  const maps = { stripes: stripes(), perlage: perlage(), circular: circular() };
  maps.stripes.repeat.set(1 / 1.15, 1);
  maps.stripes.rotation = 0.6;
  maps.perlage.repeat.set(1 / 5.2, 1 / 5.2);
  const metal = (color, roughness, extra = {}) => new MeshStandardMaterial({ color, metalness: 1, roughness, ...extra });
  const brushed = (color, radius, roughness = 0.34, strength = 0.8) => {
    const map = maps.circular.clone();
    map.repeat.set(0.5 / radius, 0.5 / radius);
    map.offset.set(0.5, 0.5);
    map.needsUpdate = true;
    return new MeshPhysicalMaterial({ color, metalness: 1, roughness, anisotropy: strength, anisotropyMap: map });
  };
  const m = {
    brushed,
    plate: metal(0xa39c8e, 0.4, { normalMap: maps.perlage, normalScale: new Vector2(0.8, 0.8) }),
    bridge: metal(0xe4dfd3, 0.27, { normalMap: maps.stripes, normalScale: new Vector2(1, 1) }),
    steel: metal(0xdcdcda, 0.2),
    dark: metal(0x8a8478, 0.32),
    gold: metal(0xe0b566, 0.24),
    brass: metal(0xd2a75a, 0.32),
    blue: metal(0x1a4f9c, 0.16),
    ruby: new MeshPhysicalMaterial({ color: 0xc4123f, metalness: 0, roughness: 0.18, clearcoat: 0.35, clearcoatRoughness: 0.1, envMapIntensity: 0.5, emissive: 0x70001c, emissiveIntensity: 0.6 }),
    ink: new MeshStandardMaterial({ color: 0x211c15, roughness: 0.6, metalness: 0 }),
    enamel: new MeshPhysicalMaterial({ color: 0xeceae6, roughness: 0.35, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    spring: metal(0x2b6cc0, 0.28),
  };
  m.dispose = () => {
    for (const k in maps) maps[k].dispose();
    for (const k in m) if (m[k].isMaterial) m[k].dispose();
  };
  return m;
}

/** A photographer's light tent: soft boxes with dark gaps, which is what makes metal read as metal. */
export function studio(renderer) {
  const s = new Scene();
  s.add(new Mesh(new SphereGeometry(50, 32, 16), new MeshBasicMaterial({ color: new Color(0.42, 0.4, 0.37), side: BackSide })));
  const card = (x, y, z, w, h, r, g, b) => {
    const p = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(r, g, b), side: 2 }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    s.add(p);
  };
  card(-14, 22, 20, 26, 12, 7.5, 7.2, 6.6);
  card(26, 6, 14, 8, 26, 5.2, 5.2, 5.4);
  card(-28, -4, 8, 6, 30, 3.4, 3.7, 4.4);
  card(4, -26, 14, 30, 6, 2.6, 2.4, 2);
  card(0, 4, 34, 7, 7, 3, 2.9, 2.7);
  card(8, 26, -4, 26, 14, 0.02, 0.02, 0.03);
  card(-24, 14, 2, 8, 18, 0.03, 0.03, 0.03);
  card(20, -18, 12, 14, 12, 0.03, 0.03, 0.04);
  card(-8, -14, 26, 12, 6, 0.05, 0.05, 0.05);
  const gen = new PMREMGenerator(renderer);
  const rt = gen.fromScene(s, 0.012);
  gen.dispose();
  s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return rt;
}
