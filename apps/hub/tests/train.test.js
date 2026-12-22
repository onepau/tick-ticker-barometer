import { describe, expect, it } from "vitest";
import { anglesAt, BEATS_PER_SECOND, ESCAPE_RADIUS, mesh, MODULE, pitchRadius, POS, TAU, TEETH } from "../movement/train.js";

const rate = (k, span = 3600) => (anglesAt(40000 + span)[k] - anglesAt(40000)[k]) / span;
/** A moment late in beat n, when the wheels stand still. */
const settled = (n) => (n + 0.9) / BEATS_PER_SECOND;
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("going train", () => {
  it("turns each wheel at its real rate", () => {
    expect(rate("centre")).toBeCloseTo(-TAU / 3600, 9);
    expect(rate("barrel")).toBeCloseTo(TAU / (8 * 3600), 9);
    expect(rate("third")).toBeCloseTo(TAU / 450, 9);
    expect(rate("fourth")).toBeCloseTo(-TAU / 60, 9);
    expect(rate("escapePinion")).toBeCloseTo((TAU * 16) / 60, 9);
    expect(rate("escape")).toBeCloseTo((TAU * 16) / 60, 9);
    expect(rate("hour", 7200)).toBeCloseTo(-TAU / 43200, 9);
  });
  it("beats 28,800 times an hour, half an escape tooth a beat", () => {
    expect(BEATS_PER_SECOND * 3600).toBe(28800);
    const step = anglesAt(settled(81)).escape - anglesAt(settled(80)).escape;
    expect(step).toBeCloseTo(TAU / (2 * TEETH.escape), 9);
  });
  it("puts meshing gears exactly one centre distance apart", () => {
    const d = (m, a, b) => pitchRadius(a, m) + pitchRadius(b, m);
    expect(gap(POS.centre, POS.barrel)).toBeCloseTo(d(MODULE.barrel, 80, 10), 9);
    expect(gap(POS.centre, POS.third)).toBeCloseTo(d(MODULE.centre, 80, 10), 9);
    expect(gap(POS.third, POS.fourth)).toBeCloseTo(d(MODULE.third, 75, 10), 9);
    expect(gap(POS.fourth, POS.escape)).toBeCloseTo(d(MODULE.fourth, 112, 7), 9);
    expect(gap(POS.centre, POS.minute)).toBeCloseTo(d(MODULE.hour, 10, 40), 9);
  });
  it("puts a tooth of one gear in a gap of the other", () => {
    // Line of centres along x: a tooth of A at 0 must face the middle of a gap in B at pi.
    const b = mesh(0, 80, [0, 0], 10, [5, 0]);
    const toothPhase = (((Math.PI - b) / (TAU / 10)) % 1 + 1) % 1;
    expect(toothPhase).toBeCloseTo(0.5, 9);
  });
  it("rests a tooth on alternate pallets", () => {
    const line = (205 * Math.PI) / 180, pitch = TAU / 15;
    for (const t of [settled(57), settled(58)]) {
      const a = anglesAt(t).escape;
      const off = (pallet) => Math.abs((((a - pallet) / pitch) % 1 + 1.5) % 1 - 0.5);
      const [entry, exit] = [off(line + Math.PI / 6), off(line - Math.PI / 6)];
      expect(Math.min(entry, exit)).toBeLessThan(1e-6);
      expect(Math.max(entry, exit)).toBeCloseTo(0.5, 6);
    }
    expect(ESCAPE_RADIUS).toBeGreaterThan(0);
  });
  it("carries the balance's ruby pin and the lever's fork the same way across", () => {
    // The pin sits on the side of the staff that faces the lever, so the two turn in opposite senses.
    for (const n of [80, 81]) {
      const before = anglesAt((n - 0.05) / BEATS_PER_SECOND), after = anglesAt((n + 0.15) / BEATS_PER_SECOND);
      const fork = Math.sin(after.lever) - Math.sin(before.lever), pin = -(Math.sin(after.balance) - Math.sin(before.balance));
      expect(Math.sign(fork)).toBe(Math.sign(pin));
    }
  });
});

describe("hands", () => {
  it("shows the time of day", () => {
    const a = anglesAt(settled((10 * 3600 + 8 * 60 + 30) * BEATS_PER_SECOND)); // 10:08:30
    const turn = (x) => ((-x / TAU) % 1 + 1) % 1;
    expect(turn(a.hourHand) * 12).toBeCloseTo(10 + 8.5 / 60, 2);
    expect(turn(a.minuteHand) * 60).toBeCloseTo(8.5, 2);
    expect(turn(a.secondHand) * 60).toBeCloseTo(30, 1);
  });
});
