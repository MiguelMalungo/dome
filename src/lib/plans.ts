// Example floor plans, in metres: origin at the centre, y towards the door. Furniture at real sizes.
export type Shape =
  | { k: 'rect'; x: number; y: number; w: number; h: number; r?: number; turn?: number }
  | { k: 'round'; x: number; y: number; r: number }
  | { k: 'line'; d: string; dash?: boolean };

const rect = (x: number, y: number, w: number, h: number, turn = 0, r = 0.04): Shape => ({ k: 'rect', x, y, w, h, turn, r });
const round = (x: number, y: number, r: number): Shape => ({ k: 'round', x, y, r });
const line = (d: string, dash = false): Shape => ({ k: 'line', d, dash });
/** Double or single bed, head at the top. */
const bed = (x: number, y: number, w: number): Shape[] => [
  rect(x, y, w, 2),
  ...(w > 1.2 ? [rect(x + 0.1, y + 0.1, w / 2 - 0.15, 0.4, 0, 0.08), rect(x + w / 2 + 0.05, y + 0.1, w / 2 - 0.15, 0.4, 0, 0.08)] : [rect(x + 0.1, y + 0.1, w - 0.2, 0.4, 0, 0.08)]),
  line(`M${x} ${y + 0.75}H${x + w}`),
];
const chair = (x: number, y: number) => rect(x - 0.21, y - 0.21, 0.42, 0.42, 0, 0.1);
/** Sofa centred on (x, y), its back towards `turn` degrees from the top. */
const sofa = (x: number, y: number, w: number, turn: number): Shape[] => [rect(x - w / 2, y - 0.42, w, 0.84, turn, 0.1), rect(x - w / 2 + 0.16, y - 0.2, w - 0.32, 0.62, turn, 0.06)];
const wc = (x: number, y: number): Shape[] => [rect(x - 0.19, y - 0.34, 0.38, 0.18), round(x, y + 0.06, 0.2)];

export interface Plan {
  walls: string;
  shapes: Shape[];
}
export const plans: Record<'4' | '6' | '8', Plan> = {
  '4': {
    walls: '',
    shapes: [
      rect(-1, -1.5, 2, 0.9),
      rect(-0.9, -1.4, 0.4, 0.7, 0, 0.08),
      line('M-0.3 -1.5V-0.6'),
      rect(0.95, -0.35, 0.6, 1.3),
      chair(0.68, 0.3),
      ...sofa(-1.2, 0.35, 1.05, -90),
      round(-0.42, 0.35, 0.24),
    ],
  },
  '6': {
    walls: 'M-0.6 -2.74V-0.8M-0.6 -0.8H-0.8M-1.6 -0.8H-2.7',
    shapes: [
      ...bed(0, -2.26, 1.6),
      rect(-1.5, -2.36, 0.82, 0.82, 0, 0.02),
      line('M-1.5 -2.36L-0.68 -1.54M-0.68 -2.36L-1.5 -1.54'),
      ...wc(-1.95, -1.5),
      rect(-2.42, -1.16, 0.55, 0.34, 0, 0.1),
      rect(-2.56, -0.62, 0.6, 1.75),
      rect(-2.46, -0.46, 0.4, 0.5, 0, 0.06),
      round(-2.26, 0.42, 0.1),
      round(-2.26, 0.74, 0.1),
      round(-0.5, 0.95, 0.52),
      chair(-0.5, 0.2),
      chair(-0.5, 1.7),
      chair(-1.25, 0.95),
      chair(0.25, 0.95),
      ...sofa(2.02, 0.98, 1.6, 114),
    ],
  },
  '8': {
    walls: 'M0.15 -3.79V-0.1M0.15 -0.1H0.35M1.2 -0.1H3.79M-1.95 -3.25V-1.55M-1.95 -1.55H-1.1M-0.25 -1.55H0.15',
    shapes: [
      ...bed(1.32, -2.34, 1.6),
      rect(0.26, -3.55, 0.85, 0.6),
      rect(-1.86, -3.16, 0.88, 0.88, 0, 0.02),
      line('M-1.86 -3.16L-0.98 -2.28M-0.98 -3.16L-1.86 -2.28'),
      ...wc(-0.42, -3.1),
      rect(-0.4, -2.4, 0.42, 0.6, 0, 0.1),
      rect(-3.5, -1.24, 0.6, 2.5),
      rect(-3.4, -1.05, 0.4, 0.55, 0, 0.06),
      ...[0, 1].flatMap((i) => [round(-3.31, 0.35 + i * 0.3, 0.1), round(-3.06, 0.35 + i * 0.3, 0.1)]),
      rect(-2.05, -0.7, 0.8, 1.6),
      rect(-2.0, 1.75, 1.8, 0.9),
      ...[-1.7, -1.1, -0.5].flatMap((x) => [chair(x, 1.45), chair(x, 2.95)]),
      // Stairs up to the mezzanine, whose edge is the dashed line.
      rect(0.5, 0.05, 2.5, 0.8, 0, 0),
      line([...Array(9)].map((_, i) => `M${0.75 + i * 0.25} 0.05v0.8`).join('')),
      line('M2.85 0.45H0.7M0.9 0.33L0.68 0.45L0.9 0.57'),
      line('M-3.78 -0.42H0.15', true),
      ...sofa(2.62, 1.95, 2.1, 126),
      round(1.55, 1.75, 0.38),
    ],
  },
};
