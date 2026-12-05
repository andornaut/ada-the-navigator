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

export const QUEST_CONSTELLATION = {
  cream: 0xfff3d1,
  gold: 0xfee096,
  ink: 0x181425,
  labelMs: 2400,
  lineMs: 400,
  starsMs: 1250,
} as const;

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** The approved star path in logical screen space, relative to Ada's rendered pivot. */
export function questConstellation(age: number, pivot: Vec) {
  const { lineMs, starsMs } = QUEST_CONSTELLATION;
  if (age < 0 || age >= starsMs) {
    return null;
  }
  const end = clamp(age / lineMs) * (STARS.length - 1);
  const whole = Math.floor(end);
  const fraction = end - whole;
  const path = STARS.slice(0, whole + 1).map(({ x, y }) => ({ x: pivot.x + x, y: pivot.y + y }));
  const start = STARS[whole]!;
  const next = STARS[whole + 1];
  if (next && fraction > 0) {
    path.push({
      x: pivot.x + start.x + (next.x - start.x) * fraction,
      y: pivot.y + start.y + (next.y - start.y) * fraction,
    });
  }
  const stars = STARS.flatMap(({ radius, x, y }, index) => {
    const size = radius * clamp((age - index * 75) / 80);
    return size < 0.55
      ? []
      : [TIPS.map(([dx, dy]) => ({ x: pivot.x + x + dx * size, y: pivot.y + y + dy * size }))];
  });
  return { alpha: clamp((starsMs - age) / 450), path, stars };
}
