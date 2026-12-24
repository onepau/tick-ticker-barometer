// The movement on paper: tooth counts, positions and angles. No drawing code, so it can be
// tested on its own.
//
// An original calibre, not a copy of any real one. 28,800 vibrations an hour (eight beats a
// second), a 15-tooth Swiss lever escapement and a classic four-wheel train:
//
//   barrel 80 / centre pinion 10    barrel turns once in 8 hours
//   centre 80 / third pinion 10     centre wheel once an hour
//   third 75 / fourth pinion 10     third wheel once in 7.5 minutes
//   fourth 112 / escape pinion 7    fourth wheel once a minute (small seconds)
//   escape wheel 15 teeth           16 turns a minute, 30 beats each
//
// Angles are radians, anticlockwise positive, seen from the hand side. Lengths are
// arbitrary units; the main plate has a radius of 15.

export const BEATS_PER_SECOND = 8;
export const TAU = Math.PI * 2;

export const TEETH = {
  barrel: 80, centrePinion: 10,
  centre: 80, thirdPinion: 10,
  third: 75, fourthPinion: 10,
  fourth: 112, escapePinion: 7,
  escape: 15,
  cannonPinion: 12, minuteWheel: 36, minutePinion: 10, hourWheel: 40,
};

/** Gear module (pitch diameter / teeth) of each mesh. */
export const MODULE = { barrel: 0.16, centre: 0.12, third: 0.11, fourth: 0.074, cannon: 0.12 };
// Both motion-work pairs share one centre distance, which fixes the second module.
MODULE.hour = (MODULE.cannon * (12 + 36)) / (10 + 40);

export const pitchRadius = (teeth, module) => (teeth * module) / 2;
const polar = (r, deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const dist = (m, a, b) => (m * (a + b)) / 2;

export const ESCAPE_RADIUS = 2.3;
/** Pallets sit 30 degrees either side of the line of centres, so the lever pivot is at R / cos 30. */
export const PALLET_DISTANCE = ESCAPE_RADIUS / Math.cos(Math.PI / 6);
export const LEVER_TO_BALANCE = 3.4;
const LINE_OF_CENTRES = 205; // degrees, escape wheel to balance

const centre = [0, 0];
const barrel = polar(dist(MODULE.barrel, TEETH.barrel, TEETH.centrePinion), 135);
const third = polar(dist(MODULE.centre, TEETH.centre, TEETH.thirdPinion), 50);
const fourth = add(third, polar(dist(MODULE.third, TEETH.third, TEETH.fourthPinion), -52));
const escape = add(fourth, polar(dist(MODULE.fourth, TEETH.fourth, TEETH.escapePinion), -95));
const lever = add(escape, polar(PALLET_DISTANCE, LINE_OF_CENTRES));
const balance = add(lever, polar(LEVER_TO_BALANCE, LINE_OF_CENTRES));
const minute = polar(dist(MODULE.cannon, TEETH.cannonPinion, TEETH.minuteWheel), 236);
export const POS = { centre, barrel, third, fourth, escape, lever, balance, minute };
export const LINE_ANGLE = (LINE_OF_CENTRES * Math.PI) / 180;

const direction = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/**
 * Angle of the gear at `b` so that its teeth fall in the gaps of the gear at `a`.
 * Tooth 0 of each gear lies at the gear's own angle.
 */
export function mesh(angleA, teethA, posA, teethB, posB) {
  const line = direction(posA, posB);
  return line + Math.PI + Math.PI / teethB - (teethA / teethB) * (angleA - line);
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Share of a beat the wheels take to jump; they stand still for the rest of it. */
const JUMP = 0.22;

/** Beat number, and the train's own time in seconds, which advances in jumps. */
export function beatAt(seconds) {
  const b = seconds * BEATS_PER_SECOND;
  const n = Math.floor(b);
  const step = smooth((b - n) / JUMP);
  return { n, step, trainSeconds: (n - 1 + step) / BEATS_PER_SECOND };
}

export const BALANCE_AMPLITUDE = (140 * Math.PI) / 180;
export const LEVER_SWING = (7 * Math.PI) / 180;

/** Every angle in the movement at `seconds` after midnight. */
export function anglesAt(seconds) {
  const { n, step, trainSeconds: t } = beatAt(seconds);
  const T = TEETH;
  const centreA = (-TAU * t) / 3600; // clockwise, once an hour
  const barrelA = mesh(centreA, T.centrePinion, centre, T.barrel, barrel);
  const thirdA = mesh(centreA, T.centre, centre, T.thirdPinion, third);
  const fourthA = mesh(thirdA, T.third, third, T.fourthPinion, fourth);
  const escapePinionA = mesh(fourthA, T.fourth, fourth, T.escapePinion, escape);
  // The escape wheel is fitted to its pinion so that a tooth rests on a pallet at each beat.
  const escapeA = LINE_ANGLE + Math.PI / 6 + (TAU / 30) * (n - 1 + step);
  const minuteA = mesh(centreA, T.cannonPinion, centre, T.minuteWheel, minute);
  const hourA = mesh(minuteA, T.minutePinion, minute, T.hourWheel, centre);
  const side = n % 2 === 0 ? 1 : -1;
  return {
    centre: centreA, barrel: barrelA, third: thirdA, fourth: fourthA,
    escapePinion: escapePinionA, escape: escapeA, minute: minuteA, hour: hourA,
    // The lever crosses while the balance passes its rest point (the start of each beat).
    lever: LEVER_SWING * side * (2 * step - 1),
    // It turns against the lever, as its ruby pin sits on the side that faces the fork.
    balance: -BALANCE_AMPLITUDE * Math.sin(Math.PI * BEATS_PER_SECOND * seconds),
    // Hands show the time itself. Zero is 12 o'clock.
    minuteHand: (-TAU * (t % 3600)) / 3600,
    hourHand: (-TAU * (t % 43200)) / 43200,
    secondHand: (-TAU * (t % 60)) / 60,
  };
}
