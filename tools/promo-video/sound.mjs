// Makes a stereo soundtrack from a list of timed events. Everything is synthesised, and the
// noise comes from a seeded generator, so the same list always gives the same file.
import { writeFileSync } from "node:fs";

const RATE = 48000;

function noise(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return (((t ^ (t >>> 14)) >>> 0) / 2147483648) - 1; };
}

/** Each voice returns a sample for time t (seconds since the event); `len` is how long it rings. */
const VOICES = {
  // One beat of a lever escapement is three quick knocks: unlock, impulse, drop.
  tick: { len: 0.14, make: (r, e) => ringing(r, [[0, 0.35], [0.0042, 0.6], [0.0098, 1]], [[3150, 260], [5200, 340], [1480, 150], [7900, 520]], e.pitch ?? 1) },
  tock: { len: 0.14, make: (r, e) => ringing(r, [[0, 0.3], [0.0048, 0.55], [0.0106, 0.95]], [[2650, 240], [4450, 320], [1230, 140], [6900, 500]], e.pitch ?? 1) },
  // A beat heard through a closed case: the same pallets and fork every time, so one sound with
  // only a hair of variation. Three knocks within 7 ms, bright, and damped almost at once.
  beat: { len: 0.05, make: (r, e) => {
    const attack = e.attack ?? 0.0006, vary = 1 + 0.006 * r(), hit = 1 + 0.05 * r(), grit = noise(4242), hiss = Array.from({ length: 200 }, grit);
    const knocks = [[0, 0.3], [0.0031, 0.5], [0.0068, 1]], modes = [[4750, 560, 1], [7600, 760, 0.56], [10400, 1000, 0.23], [2900, 480, 0.33]];
    return (t) => knocks.reduce((s, [at, gain]) => {
      const u = t - at;
      if (u < 0) return s;
      const ring = modes.reduce((m, [hz, decay, a]) => m + a * Math.exp(-u * decay) * Math.sin(2 * Math.PI * hz * vary * u), 0);
      const rise = 1 - Math.exp(-((u / attack) ** 2)); // the knock swells in rather than clicking
      return s + gain * hit * rise * (ring * 0.5 + (hiss[Math.floor(u * RATE)] ?? 0) * Math.exp(-u * 2200) * 0.2);
    }, 0);
  } },
  whoosh: { len: 1.6, make: (r, e) => { let lo = 0, hi = 0; const d = e.length ?? 1.4; return (t) => { const p = t / d; if (p > 1) return 0; const x = r(); const f = 0.015 + 0.09 * Math.sin(Math.PI * p); lo += f * (x - lo); hi += 0.004 * (lo - hi); return (lo - hi) * Math.sin(Math.PI * p) ** 2 * 1.6; }; } },
  // A small bell for a figure or a new leader.
  bell: { len: 2.6, make: (r, e) => (t) => [[1, 1, 2.2], [2.01, 0.5, 3.2], [2.98, 0.28, 4.6], [4.21, 0.16, 7]].reduce((s, [m, a, d]) => s + a * Math.exp(-t * d) * Math.sin(2 * Math.PI * (e.hz ?? 880) * m * t), 0) * 0.35 * Math.min(1, t / 0.002) },
  // Wood on wood, with the room answering.
  gavel: { len: 1.2, make: (r) => { let lp = 0; return (t) => { lp += 0.32 * (r() - lp); return (Math.sin(2 * Math.PI * (150 + 90 * Math.exp(-t * 70)) * t) * Math.exp(-t * 19) * 1.1 + Math.sin(2 * Math.PI * 412 * t) * Math.exp(-t * 34) * 0.6 + lp * Math.exp(-t * 75) * 1.7); }; } },
  low: { len: 12, make: (r, e) => (t) => { const d = e.length ?? 6; if (t > d) return 0; const env = Math.min(1, t / 1.2, (d - t) / 1.2); return env * (Math.sin(2 * Math.PI * (e.hz ?? 55) * t) + 0.4 * Math.sin(2 * Math.PI * (e.hz ?? 55) * 1.5 * t + 1) + 0.25 * Math.sin(2 * Math.PI * (e.hz ?? 55) * 2.005 * t)) * 0.3; } },
};

function ringing(r, knocks, modes, pitch) {
  const grit = Array.from({ length: 700 }, r);
  return (t) => {
    let s = 0;
    for (const [at, gain] of knocks) {
      const u = t - at;
      if (u < 0) continue;
      for (const [hz, decay] of modes) s += gain * Math.exp(-u * decay) * Math.sin(2 * Math.PI * hz * pitch * u) * 0.32;
      const k = Math.floor(u * RATE);
      if (k < 700) s += gain * grit[k] * Math.exp(-u * 900) * 0.5;
    }
    return s;
  };
}

/**
 * events: [{ t, type, gain = 1, pan = 0 (-1 left to 1 right), …voice options }]
 * room: how much the space answers (0 is dry). drive: how hard the limiter pushes quiet detail up.
 * level: the loudest peak, 0 to 1.
 */
export function soundtrack(path, duration, events, { room = 1, drive = 3.2, level = 0.86 } = {}) {
  const n = Math.round(duration * RATE), L = new Float32Array(n), R = new Float32Array(n);
  events.forEach((e, i) => {
    const v = VOICES[e.type];
    if (!v) throw new Error(`unknown sound: ${e.type}`);
    const f = v.make(noise(i * 7919 + 17), e), start = Math.round(e.t * RATE), g = e.gain ?? 1, pan = e.pan ?? 0;
    for (let k = 0, m = Math.round(v.len * RATE); k < m; k++) {
      const o = start + k;
      if (o < 0 || o >= n) continue;
      const s = f(k / RATE) * g;
      L[o] += s * Math.min(1, 1 - pan); R[o] += s * Math.min(1, 1 + pan);
    }
  });
  // A short room: a few echoes at uneven spacings, swapped between the ears.
  const echo = [[0.0113, 0.22], [0.0197, 0.17], [0.0311, 0.12], [0.0473, 0.08], [0.0709, 0.05]].map(([d, g]) => [Math.round(d * RATE), g * room]);
  const outL = new Float32Array(n), outR = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let l = L[i], r = R[i];
    for (const [d, g] of echo) if (i >= d) { l += R[i - d] * g; r += L[i - d] * g; }
    const fade = Math.min(1, (n - i) / (RATE * 0.6));
    outL[i] = l * fade; outR[i] = r * fade;
    peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
  }
  // Gentle limiting: ticks are all peak, so this makes them loud enough for a phone.
  const soft = (x) => (level * Math.tanh(drive * x)) / Math.tanh(drive);
  const k = peak ? 1 / peak : 0, pcm = Buffer.alloc(44 + n * 4);
  pcm.write("RIFF", 0); pcm.writeUInt32LE(36 + n * 4, 4); pcm.write("WAVEfmt ", 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22); pcm.writeUInt32LE(RATE, 24);
  pcm.writeUInt32LE(RATE * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34); pcm.write("data", 36); pcm.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { pcm.writeInt16LE(Math.round(soft(outL[i] * k) * 32767), 44 + i * 4); pcm.writeInt16LE(Math.round(soft(outR[i] * k) * 32767), 46 + i * 4); }
  writeFileSync(path, pcm);
}
