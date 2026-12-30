// A 1.75 m person, front view, in metres: x to the reader's right, y up. Used for scale in the drawings and in the manual.
type Point = [number, number];

/** The outline from the neck round to the crotch, on the reader's right. */
const NECK: Point[] = [[0.046, 1.57], [0.05, 1.495]];
const ARM: Point[] = [
  [0.13, 1.455], [0.205, 1.425], [0.24, 1.33], [0.262, 1.12], [0.29, 0.9], [0.298, 0.79], [0.272, 0.735], [0.243, 0.765], [0.236, 0.88], [0.196, 1.08], [0.176, 1.235],
];
/** Stretched out, with the hand on something 1.1 m high. */
const REACHING: Point[] = [
  [0.13, 1.458], [0.215, 1.432], [0.34, 1.352], [0.48, 1.236], [0.578, 1.16], [0.618, 1.112], [0.575, 1.092], [0.525, 1.112], [0.42, 1.185], [0.29, 1.262], [0.19, 1.285],
  [0.174, 1.235],
];
const BELOW: Point[] = [
  [0.166, 1.1], [0.17, 0.98], [0.182, 0.84], [0.17, 0.83], [0.166, 0.62], [0.154, 0.4], [0.146, 0.075], [0.178, 0.038], [0.184, 0], [0.05, 0], [0.05, 0.075], [0.044, 0.36],
  [0.026, 0.62], [0.01, 0.78],
];
const mirror = (points: Point[]) => [...points].reverse().map(([x, y]): Point => [-x, y]);
/** Cuts every corner once, so that the outline reads as cloth and not as card. */
const soften = (points: Point[]) =>
  points.flatMap(([x, y], i): Point[] => {
    const [u, v] = points[(i + 1) % points.length];
    return [[x + (u - x) / 4, y + (v - y) / 4], [x + ((u - x) * 3) / 4, y + ((v - y) * 3) / 4]];
  });
const figure = (arm: Point[]) => soften([...NECK, ...arm, ...BELOW, ...mirror([...NECK, ...ARM, ...BELOW])]);

export const PERSON = {
  height: 1.75,
  head: { x: 0, y: 1.645, r: 0.105 },
  body: figure(ARM),
  /** The same person holding something upright beside them: the hand is at `hand`. */
  holding: figure(REACHING),
  hand: { x: 0.565, y: 1.1 },
};
