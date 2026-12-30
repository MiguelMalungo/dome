// Small curves that the scenes share.

/** 0 before `a`, 1 after `b`, straight in between. */
export const ramp = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
/** The same with soft ends. */
export const smooth = (a: number, b: number, x: number) => {
  const t = ramp(a, b, x);
  return t * t * (3 - 2 * t);
};
/** Stable pseudo-random number, 0 to 1. */
export const hash = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
