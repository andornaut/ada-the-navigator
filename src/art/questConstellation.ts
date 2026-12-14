import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import type { Vec } from "../data/types.ts";

const STARS = [
  { radius: 5.5, x: -45, y: 30 },
  { radius: 4.6, x: -21, y: 15 },
  { radius: 6.5, x: 27, y: 28 },
  { radius: 4.6, x: 49, y: -6 },
  { radius: 7.4, x: 81, y: -27 },
] as const;

const TIPS = [
  [0, -1],
  [0.23, -0.23],
  [1, 0],
  [0.23, 0.23],
  [0, 1],
  [-0.23, 0.23],
  [-1, 0],
  [-0.23, -0.23],
] as const;

const HORIZONTAL_SCALE = 1.5;
const VERTICAL_SCALE = 1.15;
const VERTICAL_LIFT = 5;
const STAR_SCALE = 1.5;
// The symmetric keylines preserve the center of the complete star silhouettes.
const HORIZONTAL_CENTRE =
  (Math.min(...STARS.map(({ radius, x }) => x * HORIZONTAL_SCALE - radius * STAR_SCALE)) +
    Math.max(...STARS.map(({ radius, x }) => x * HORIZONTAL_SCALE + radius * STAR_SCALE))) /
  2;
const TIMELINE_SCALE = 1.5;
const LABEL_MS = 2400;
const STAR_DELAY_MS = 75;
const STAR_GROW_MS = 80;
const FADE_MS = 450;

export const QUEST_CONSTELLATION = {
  cream: 0xfff3d1,
  gold: 0xf4d98a,
  ink: 0x181425,
  labelMs: LABEL_MS * TIMELINE_SCALE,
  lineMs: 400 * TIMELINE_SCALE,
  reducedLabelMs: LABEL_MS,
  starsMs: 1250 * TIMELINE_SCALE,
  stroke: { inset: 1.8, keyline: 4.8, starKeyline: 3.2 },
} as const;

/** The approved star path in logical screen space, relative to Ada's rendered pivot. */
export function questConstellation(age: number, pivot: Vec) {
  const { lineMs, starsMs } = QUEST_CONSTELLATION;
  if (age < 0 || age >= starsMs) {
    return null;
  }
  const end = clamp01(age / lineMs) * (STARS.length - 1);
  const whole = Math.floor(end);
  const fraction = end - whole;
  const place = (x: number, y: number): Vec => ({
    x: pivot.x + x * HORIZONTAL_SCALE - HORIZONTAL_CENTRE,
    y: pivot.y + y * VERTICAL_SCALE - VERTICAL_LIFT,
  });
  const path = STARS.slice(0, whole + 1).map(({ x, y }) => place(x, y));
  const start = STARS[whole]!;
  const next = STARS[whole + 1];
  if (next && fraction > 0) {
    path.push(
      place(start.x + (next.x - start.x) * fraction, start.y + (next.y - start.y) * fraction),
    );
  }
  const stars = STARS.flatMap(({ radius, x, y }, index) => {
    const size = radius * clamp01((age / TIMELINE_SCALE - index * STAR_DELAY_MS) / STAR_GROW_MS);
    if (size < 0.55) {
      return [];
    }
    const centre = place(x, y);
    return [
      TIPS.map(([dx, dy]) => ({
        x: centre.x + dx * size * STAR_SCALE,
        y: centre.y + dy * size * STAR_SCALE,
      })),
    ];
  });
  return { alpha: clamp01((starsMs - age) / (FADE_MS * TIMELINE_SCALE)), path, stars };
}
