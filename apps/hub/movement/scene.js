// Assembles the movement and draws it for a given instant. The picture depends only on the
// state passed to render(), so a page can drive it from the clock and a video from a frame number.
import {
  DirectionalLight, Euler, Group, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion,
  Scene, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";
import { anglesAt, ESCAPE_RADIUS, LEVER_TO_BALANCE, LINE_ANGLE, MODULE, POS, TEETH } from "./train.js";
import { bridge, dauphine, disc, escapeWheel, gear, Hairspring, machined, polygon, ring, turned } from "./shapes.js";
import { finish, finishSteps, groundShadow, studio } from "./finish.js";

/** The wheels that become links, in the order of the page's link list. */
export const LINK_WHEELS = ["barrel", "centre", "third", "fourth", "balance"];

const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };
/** Progress of one item in a staggered group. */
const stagger = (t, i, n, overlap = 0.55) => ease((t * (1 + (n - 1) * (1 - overlap)) - i * (1 - overlap)));

/** Build the whole movement at once, for the film. */
export const createMovement = (canvas, options) => finish(assemble(canvas, options));

/** Build it a few parts at a time, letting the page handle taps and scrolling in between. */
export async function createMovementGently(canvas, options) {
  const steps = assemble(canvas, options);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
    await new Promise((r) => setTimeout(r));
  }
}

function* assemble(canvas, { dpr = 1, shadow = 2048 } = {}) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = shadow > 0;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(dpr);

  const scene = new Scene();
  yield;
  const env = studio(renderer);
  scene.environment = env.texture;
  scene.environmentIntensity = 1;
  const camera = new PerspectiveCamera(24, 1, 1, 600);
  const sun = new DirectionalLight(0xfffaf0, 3.4);
  sun.position.set(-26, 34, 52);
  if (shadow) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(shadow, shadow);
    Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 5, far: 130 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2.2;
  }
  scene.add(sun, sun.target);
  const ground = groundShadow(39);
  scene.add(ground);

  yield;
  const M = yield* finishSteps();
  M.seat = M.brushed(0xfff0dc, 0.6, 0.3, 0.8);
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const o = new Mesh(geometry, material);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = shadow > 0;
    parent.add(o);
    return o;
  };

  // ── Parts. `lift` is how far a part travels along the axis when the watch comes apart;
  //    `exit` is where it goes when only the five link wheels stay. ──────────────────────
  const parts = [];
  const part = (name, [x, y], lift, exit = [0, 0, 0]) => {
    const group = new Group(), spin = new Group();
    group.add(spin);
    scene.add(group);
    const p = { name, group, spin, home: new Vector3(x, y, 0), lift, exit: new Vector3(...exit), link: LINK_WHEELS.indexOf(name) };
    parts.push(p);
    return p;
  };
  const arbor = (parent, r, z0, z1) => mesh(turned([[0, z0], [r * 0.45, z0], [r * 0.45, z0 + 0.25], [r, z0 + 0.3], [r, z1 - 0.3], [r * 0.45, z1 - 0.25], [r * 0.45, z1], [0, z1]], 24), M.steel, parent);
  const screwHead = (parent, x, y, z, r = 0.42, mat = M.blue) => {
    const s = mesh(machined([[0, 0], [r, 0], [r, 0.2], [r * 0.86, 0.28], [0, 0.28]], 28), mat, parent, x, y, z);
    const slot = mesh(polygon([[-r * 0.8, -r * 0.09], [r * 0.8, -r * 0.09], [r * 0.8, r * 0.09], [-r * 0.8, r * 0.09]], 0.03, 0), M.ink, parent, x, y, z + 0.265);
    slot.rotation.z = (x * 7.3 + y * 3.1) % 3.14;
    slot.castShadow = false;
    return s;
  };
  const jewel = (parent, x, y, z, r = 0.6) => {
    mesh(ring(r * 1.42, r * 0.98, 0.16, 0.05), M.gold, parent, x, y, z);
    // Seat and pivot, seen through the stone.
    mesh(machined([[r * 0.98, 0.1], [r * 0.8, 0.015], [r * 0.2, 0.015], [r * 0.2, -0.06], [0, -0.06]], 48), M.seat, parent, x, y, z);
    mesh(turned([[r * 0.13, -0.05], [r * 0.13, 0.07], [r * 0.08, 0.1], [0, 0.105]], 20), M.steel, parent, x, y, z);
    // The stone: a flat polished top, a narrow chamfer and a small hollow for the oil.
    const pieces = [
      [machined([[r * 0.9, 0.145], [r * 0.4, 0.145]], 64), M.stone],
      [machined([[r * 0.98, 0.1], [r * 0.9, 0.145]], 64), M.stoneEdge],
      [turned([[r * 0.4, 0.145], [r * 0.34, 0.118], [r * 0.25, 0.092], [r * 0.15, 0.08]], 40), M.stoneSink],
    ];
    for (const [g, tint] of pieces) for (const [material, order] of [[tint, 1], [M.gloss, 2]]) {
      const o = mesh(g, material, parent, x, y, z);
      o.castShadow = o.receiveShadow = false;
      o.renderOrder = order;
    }
  };

  // Main plate, with openings so the light comes through behind the balance and barrel.
  const plate = part("plate", [0, 0], -15, [0, -46, -20]);
  mesh(disc(14.9, [[POS.balance[0], POS.balance[1], 3.4], [-9.6, -4.6, 1.7], [-6.9, -9.2, 1.2], [11.2, 5.4, 1.1], [9.6, 8.4, 0.8], [11.2, -5.6, 1.3]], 1, 0.12), M.plate, plate.spin, 0, 0, -1.05);
  mesh(ring(15.25, 14.5, 1.3, 0.25), M.mirror, plate.spin, 0, 0, -1.12);
  for (const k of ["centre", "third", "fourth", "escape"]) jewel(plate.spin, POS[k][0], POS[k][1], -0.1, 0.5);
  for (let i = 0; i < 3; i++) { const a = 0.35 + i * 2.1; screwHead(plate.spin, 13.4 * Math.cos(a), 13.4 * Math.sin(a), -0.05, 0.55); }

  yield;
  // Barrel: a drum with teeth round its foot.
  const barrel = part("barrel", POS.barrel, -7.5);
  const rb = (TEETH.barrel * MODULE.barrel) / 2;
  mesh(gear({ teeth: TEETH.barrel, module: MODULE.barrel, depth: 0.42, bore: 1.2 }), M.brushed(0xd8b06a, rb, 0.3, 0.9), barrel.spin, 0, 0, 0.35);
  mesh(machined([[1.1, 0.7], [rb - 0.42, 0.7], [rb - 0.42, 1.45], [rb - 0.62, 1.62], [rb - 0.9, 1.62], [rb - 1, 1.56], [1.75, 1.56], [1.65, 1.62], [1.1, 1.62]], 120), M.brushed(0xe3bd78, rb, 0.3, 0.92), barrel.spin);
  for (let i = 0; i < 5; i++) mesh(turned([[0, 0], [0.34, 0], [0.34, 0.03], [0, 0.03]], 20), M.dark, barrel.spin, 3.6 * Math.cos((i * Math.PI) / 2.5), 3.6 * Math.sin((i * Math.PI) / 2.5), 1.555);
  arbor(barrel.spin, 0.95, 0.1, 2.5);

  const wheel = (name, lift, { teeth, module, z, arms = 5, color = 0xe0b566, rim = 0.42, arm = 0.42, hub = 0.85, pinion, pinionZ, pinionDepth = 0.95, r = 0.24, z0 = -0.1, z1 = 4.05 }) => {
    const p = part(name, POS[name], lift);
    mesh(gear({ teeth, module, depth: 0.3, arms, rim, arm, hub, bore: 0.2 }), M.brushed(color, (teeth * module) / 2, 0.3, 0.92), p.spin, 0, 0, z);
    mesh(machined([[0, 0], [0.62, 0], [0.62, 0.12], [0.4, 0.2], [0, 0.2]], 28), M.steel, p.spin, 0, 0, z + 0.3);
    if (pinion) mesh(gear({ teeth: pinion[0], module: pinion[1], depth: pinionDepth, bore: 0.1, bevel: 0.03 }), M.steel, p.spin, 0, 0, pinionZ);
    arbor(p.spin, r, z0, z1);
    return p;
  };
  const T = TEETH;
  yield;
  wheel("fourth", -4.5, { teeth: T.fourth, module: MODULE.fourth, z: 1.75, pinion: [T.fourthPinion, MODULE.third], pinionZ: 2.65, z1: 6.1, arms: 4 });
  yield;
  wheel("centre", -1.5, { teeth: T.centre, module: MODULE.centre, z: 2.3, pinion: [T.centrePinion, MODULE.barrel], pinionZ: 0.2, pinionDepth: 0.8, r: 0.34, z1: 6.4 });
  yield;
  wheel("third", 1.5, { teeth: T.third, module: MODULE.third, z: 2.95, pinion: [T.thirdPinion, MODULE.centre], pinionZ: 1.95, pinionDepth: 0.9 });

  yield;
  // Escape wheel and lever.
  const esc = part("escape", POS.escape, -10.5, [40, -14, -6]);
  mesh(escapeWheel({ teeth: T.escape, radius: ESCAPE_RADIUS, depth: 0.22 }), M.steel, esc.spin, 0, 0, 0.75);
  mesh(gear({ teeth: T.escapePinion, module: MODULE.fourth, depth: 0.8, bore: 0.06, bevel: 0.02 }), M.steel, esc.spin, 0, 0, 1.4);
  arbor(esc.spin, 0.16, -0.1, 4.1);
  const lev = part("lever", POS.lever, -10.5, [30, -24, -6]);
  {
    const R = ESCAPE_RADIUS, L = LEVER_TO_BALANCE;
    const g = bridge([[0, 0, 0.32, -0.42, 0.75, 0.17], [-0.42, 0.75, 0.17, -0.6, 1.25, 0.15], [0, 0, 0.32, -0.42, -0.75, 0.17], [-0.42, -0.75, 0.17, -0.6, -1.25, 0.15],
      [0, 0, 0.3, L - 1.35, 0, 0.13], [L - 1.4, 0, 0.13, L - 0.72, 0.34, 0.09], [L - 1.4, 0, 0.13, L - 0.72, -0.34, 0.09]], [], 0.2, { fillet: 0.25, step: 0.045, bevel: 0.03 });
    mesh(g, M.polished, lev.spin, 0, 0, 0.77);
    for (const s of [1, -1]) {
      const stone = mesh(polygon([[-0.13, -0.42], [0.13, -0.42], [0.13, 0.42], [-0.13, 0.42]], 0.26, 0.02), M.ruby, lev.spin, -0.2887 * R - 0.02, s * 0.5 * R * 1.03, 0.74);
      stone.rotation.z = s * -1.02;
    }
    arbor(lev.spin, 0.13, -0.1, 2);
  }

  yield;
  // Balance: rim with timing screws, two arms, roller with its ruby pin, and the hairspring.
  const bal = part("balance", POS.balance, 5);
  {
    const rim = 4.45;
    mesh(gearless(rim, 3.95, 0.5), M.brushed(0xe3bd78, rim, 0.26, 0.9), bal.spin, 0, 0, 3.25);
    mesh(bridge([[-4.1, 0, 0.34, 0, 0, 0.5], [0, 0, 0.5, 4.1, 0, 0.34]], [[0, 0, 0.2]], 0.26, { fillet: 0.5, step: 0.09, bevel: 0.1 }), [M.gold, M.gold, M.gold], bal.spin, 0, 0, 3.36);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) * Math.PI) / 8;
      const s = mesh(turned([[0, 0], [0.2, 0], [0.2, 0.3], [0.15, 0.36], [0, 0.36]], 16), i % 4 === 0 ? M.blue : M.gold, bal.spin, rim * Math.cos(a), rim * Math.sin(a), 3.5);
      s.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), new Vector3(Math.cos(a), Math.sin(a), 0));
    }
    mesh(machined([[0, 0], [0.85, 0], [0.85, 0.14], [0.3, 0.2], [0, 0.2]], 32), M.steel, bal.spin, 0, 0, 1.15);
    mesh(turned([[0, 0], [0.12, 0], [0.12, 0.5], [0, 0.5]], 12), M.ruby, bal.spin, 0.62 * Math.cos(LINE_ANGLE + Math.PI), 0.62 * Math.sin(LINE_ANGLE + Math.PI), 0.72);
    mesh(turned([[0, 0], [0.6, 0], [0.6, 0.35], [0, 0.35]], 28), M.steel, bal.spin, 0, 0, 3.75);
    arbor(bal.spin, 0.2, 0.4, 4.9);
  }
  const hairspring = new Hairspring();
  mesh(hairspring.geometry, M.spring, bal.group, 0, 0, 3.95);

  yield;
  // Bridges. Each outline is a set of bars merged with fillets.
  const [B, C, H, F, E, P, W] = [POS.barrel, POS.centre, POS.third, POS.fourth, POS.escape, POS.lever, POS.balance];
  const barrelBridge = part("barrelBridge", [0, 0], 9.5, [-52, 26, 14]);
  mesh(bridge([[...B, 1.9, -12.6, 5.6, 1.15], [...B, 1.9, -3.6, 13.1, 1.15], [...B, 1.9, -10.6, 9.0, 0.9]], [[...B, 1.05]], 0.75, { fillet: 2.4, within: 14.2, bevel: 0.3, step: 0.1 }), M.bridge, barrelBridge.spin, 0, 0, 2.5);
  screwHead(barrelBridge.spin, -12.4, 5.5, 3.2, 0.55);
  screwHead(barrelBridge.spin, -3.6, 12.7, 3.2, 0.55);
  mesh(gear({ teeth: 36, module: 0.15, depth: 0.32, bore: 0.5 }), M.brushed(0xd9d6cf, 2.7, 0.26, 0.9), barrelBridge.spin, ...B, 3.3);
  screwHead(barrelBridge.spin, ...B, 3.62, 0.85);

  yield;
  const trainBridge = part("trainBridge", [0, 0], 8.2, [50, 30, 16]);
  mesh(bridge([[...C, 1.3, ...H, 1.25], [...H, 1.25, ...F, 1.2], [...F, 1.2, ...E, 1.12], [...H, 1.25, 5.0, 12.4, 1.15], [...F, 1.2, 13.0, 1.2, 1.15], [...E, 1.12, 11.4, -7.6, 1.05]],
    [[...C, 0.62], [...H, 0.62], [...F, 0.62], [...E, 0.54]], 0.65, { fillet: 2.0, within: 14.2, bevel: 0.27, step: 0.1 }), M.bridge, trainBridge.spin, 0, 0, 3.55);
  jewel(trainBridge.spin, ...H, 4.05, 0.62);
  jewel(trainBridge.spin, ...E, 4.05, 0.54);
  for (const [x, y] of [[5.0, 12.4], [12.9, 1.2], [11.4, -7.6]]) screwHead(trainBridge.spin, x, y, 4.17, 0.52);

  yield;
  const palletBridge = part("palletBridge", [0, 0], -8.5, [34, -34, 0]);
  mesh(bridge([[...P, 0.62, P[0] + 1.6, P[1] - 3.4, 0.6]], [[...P, 0.26]], 0.4, { fillet: 0.8, step: 0.09, bevel: 0.14 }), M.bridge, palletBridge.spin, 0, 0, 1.75);
  screwHead(palletBridge.spin, P[0] + 1.6, P[1] - 3.4, 2.12, 0.36);

  yield;
  const cock = part("balanceCock", [0, 0], 13, [-40, -34, 18]);
  mesh(bridge([[...W, 1.5, -3.9, -8.7, 1.2], [-3.9, -8.7, 1.2, -5.6, -9.7, 1.05], [-3.9, -8.7, 1.2, -7.5, -7.6, 1.05]], [[...W, 0.72]], 0.75, { fillet: 2.2, within: 12.1, bevel: 0.3, step: 0.1 }), M.bridge, cock.spin, 0, 0, 4.75);
  jewel(cock.spin, ...W, 5.3, 0.55);
  screwHead(cock.spin, -5.6, -9.7, 5.45, 0.52);
  screwHead(cock.spin, -7.5, -7.6, 5.45, 0.52);
  mesh(bridge([[...W, 0.5, W[0] + 1.9, W[1] + 2.6, 0.1]], [[...W, 0.92]], 0.12, { fillet: 0.6, step: 0.07, bevel: 0.05 }), [M.blue, M.blue, M.blue], cock.spin, 0, 0, 5.52);
  mesh(ring(1.3, 0.92, 0.14, 0.03), M.blue, cock.spin, ...W, 5.52);

  yield;
  // Stud: holds the fixed outer end of the hairspring.
  mesh(bridge([[...W, 0.4, W[0] + 2.7, W[1], 0.24]], [[...W, 0.92]], 0.2, { fillet: 0.5, step: 0.07, bevel: 0.06 }), M.polished, cock.spin, 0, 0, 5.3);
  mesh(turned([[0, 0], [0.17, 0], [0.17, 1.5], [0, 1.5]], 16), M.steel, cock.spin, W[0] + 2.7, W[1], 3.85);

  yield;
  // Motion work under the hands.
  const minute = part("minute", POS.minute, 11, [-30, 40, 16]);
  mesh(gear({ teeth: T.minuteWheel, module: MODULE.cannon, depth: 0.22, arms: 4, hub: 0.6, rim: 0.3, arm: 0.26, bore: 0.15 }), M.brass, minute.spin, 0, 0, 4.45);
  mesh(gear({ teeth: T.minutePinion, module: MODULE.hour, depth: 0.45, bore: 0.12, bevel: 0.02 }), M.steel, minute.spin, 0, 0, 4.68);
  const hour = part("hour", POS.centre, 12.5, [-14, 46, 18]);
  mesh(gear({ teeth: T.hourWheel, module: MODULE.hour, depth: 0.22, arms: 4, hub: 0.9, rim: 0.34, arm: 0.3, bore: 0.42 }), M.brass, hour.spin, 0, 0, 4.85);
  mesh(gear({ teeth: T.cannonPinion, module: MODULE.cannon, depth: 0.5, bore: 0.3, bevel: 0.02 }), M.steel, hour.spin, 0, 0, 4.3);

  yield;
  // Chapter ring, minute track and small seconds.
  const dial = part("dial", [0, 0], 15.5, [0, 54, 26]);
  mesh(ring(14.75, 12.35, 0.3, 0.06), M.enamel, dial.spin, 0, 0, 5.0);
  mesh(ring(15.0, 14.68, 0.55, 0.14), M.mirror, dial.spin, 0, 0, 4.9);
  mesh(ring(12.44, 12.14, 0.45, 0.13), M.mirror, dial.spin, 0, 0, 4.95);
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30, major = i % 5 === 0;
    const o = major
      ? mesh(polygon([[-0.62, -0.17], [0.62, -0.13], [0.62, 0.13], [-0.62, 0.17]], 0.22, 0.05), M.blue, dial.spin, 13.42 * Math.cos(a), 13.42 * Math.sin(a), 5.28)
      : mesh(polygon([[-0.17, -0.035], [0.17, -0.035], [0.17, 0.035], [-0.17, 0.035]], 0.03, 0), M.ink, dial.spin, 14.32 * Math.cos(a), 14.32 * Math.sin(a), 5.29);
    o.rotation.z = major ? a + Math.PI : a;
    o.castShadow = major && shadow > 0;
  }
  mesh(ring(2.75, 2.2, 0.22, 0.05), M.enamel, dial.spin, ...F, 5.05);
  mesh(ring(2.88, 2.7, 0.34, 0.08), M.mirror, dial.spin, ...F, 5.0);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const o = mesh(polygon([[-0.13, -0.035], [0.13, -0.035], [0.13, 0.035], [-0.13, 0.035]], 0.03, 0), M.ink, dial.spin, F[0] + 2.47 * Math.cos(a), F[1] + 2.47 * Math.sin(a), 5.27);
    o.rotation.z = a;
    o.castShadow = false;
  }

  yield;
  // Hands: blued and ridged, pointing to 12 at zero.
  const hand = (name, pos, lift, z, length, half, tail, height, cap) => {
    const p = part(name, pos, lift, [6, 60, 34]);
    mesh(dauphine(length, half, tail, height), M.blue, p.spin, 0, 0, z);
    mesh(machined([[0, 0], [cap, 0], [cap, height], [cap * 0.8, height + 0.1], [0, height + 0.12]], 32), M.steel, p.spin, 0, 0, z);
    return p;
  };
  hand("hourHand", POS.centre, 17.5, 5.75, 8.3, 0.78, 1.9, 0.3, 0.42);
  hand("minuteHand", POS.centre, 19.5, 6.2, 12.6, 0.62, 2.1, 0.26, 0.36);
  hand("secondHand", POS.fourth, 17.5, 5.5, 2.35, 0.17, 0.8, 0.1, 0.17);

  const byName = Object.fromEntries(parts.map((p) => [p.name, p]));
  const linkRadius = { barrel: rb, centre: 4.8, third: 4.13, fourth: 4.2, balance: 4.7 };
  // Middle of each link wheel's own depth, so it turns about itself when it floats free.
  const linkMid = { barrel: 1, centre: 2.4, third: 2.9, fourth: 1.9, balance: 3.5 };

  const q = new Quaternion(), qLink = new Quaternion(), e = new Euler(), v = new Vector3(), target = new Vector3();
  let width = 1, height = 1;

  function resize(w, h, ratio = dpr) {
    width = w; height = h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  /**
   * state: seconds (after midnight), explode 0–1, links 0–1, yaw and pitch (radians),
   * diameter (of the watch, px), x and y (its centre, px), slots ([{ x, y, r }] px, one per
   * link wheel), extra (additional turn per link wheel, radians).
   */
  function render(s) {
    const a = anglesAt(s.seconds);
    const D = (30.5 / (s.diameter / height)) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const unit = 30.5 / s.diameter; // world units per pixel at z = 0
    camera.position.set(0, 0, D);
    camera.far = D + 200;
    camera.near = Math.max(1, D - 90);
    camera.updateProjectionMatrix();
    const ox = (s.x - width / 2) * unit, oy = (height / 2 - s.y) * unit;
    q.setFromEuler(e.set(s.pitch || 0, s.yaw || 0, 0, "XYZ"));
    qLink.setFromEuler(e.set(-0.32, 0.38, 0, "XYZ"));
    const out = ease(s.links || 0), lift = s.explode || 0;
    for (const p of parts) {
      p.group.scale.setScalar(1);
      v.copy(p.home);
      v.z += p.lift * lift - lift * 2.5;
      if (p.link < 0) {
        v.applyQuaternion(q);
        v.x += ox; v.y += oy;
        v.addScaledVector(p.exit, out * 1.15);
        p.group.quaternion.copy(q);
        p.group.position.copy(v);
        p.group.visible = out < 0.995;
        continue;
      }
      p.group.visible = true;
      const f = s.slots ? stagger(s.links || 0, p.link, 5) : 0, mid = linkMid[p.name];
      v.z += mid;
      v.applyQuaternion(q);
      v.x += ox; v.y += oy;
      p.group.quaternion.copy(q);
      let k = 1;
      if (f > 0) {
        const slot = s.slots[p.link];
        target.set((slot.x - width / 2) * unit, (height / 2 - slot.y) * unit, 0);
        v.lerp(target, f);
        v.z += Math.sin(Math.PI * f) * 7;
        p.group.quaternion.slerp(qLink, f);
        k = 1 + ((slot.r * unit) / linkRadius[p.name] - 1) * f;
      }
      p.group.scale.setScalar(k);
      p.group.position.copy(v).sub(target.set(0, 0, mid * k).applyQuaternion(p.group.quaternion));
    }
    for (const k of ["barrel", "centre", "third", "fourth", "escape", "minute", "hour", "hourHand", "minuteHand", "secondHand"]) byName[k].spin.rotation.z = a[k];
    byName.lever.spin.rotation.z = LINE_ANGLE + a.lever;
    byName.balance.spin.rotation.z = a.balance;
    if (s.extra) LINK_WHEELS.forEach((k, i) => { if (k !== "balance") byName[k].spin.rotation.z += s.extra[i] || 0; });
    hairspring.update(a.balance);
    // The watch rests just above the page; its shadow goes as soon as it comes apart.
    ground.material.opacity = clamp(1 - lift * 8);
    ground.visible = lift < 0.125;
    ground.position.set(ox + 0.9, oy - 1.6, -9);
    renderer.render(scene, camera);
  }

  /** Compile the shaders without blocking the page. */
  const ready = () => renderer.compileAsync(scene, camera);

  function dispose() {
    scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    M.dispose();
    env.dispose();
    ground.material.map.dispose();
    ground.material.dispose();
    renderer.dispose();
  }
  return { render, resize, ready, dispose, renderer };
}

/** Plain rim for the balance. */
function gearless(outer, inner, depth) {
  return ring(outer, inner, depth, 0.07);
}
