// The final level's star (art/controls.md "Weapon level"), as CSS clip-path polygons.
const POINTS = 5;
const HALF_TURN = Math.PI / POINTS;
// The valleys' radius over the tips': fuller than a drawn pentagram, so it stays solid when small.
const VALLEY = 0.48;

/** A star's size in logical px: its tips' radius, and its ink edge's, whose tips are cut flat. */
export interface LevelStar {
  readonly ink: number;
  readonly outline: number;
  readonly radius: number;
}

/** A polygon in percent of a box `half` from its centre to each side. */
function polygon(half: number, points: readonly (readonly [number, number])[]): string {
  const percent = (value: number) => `${(50 + (50 * value) / half).toFixed(2)}%`;
  return `polygon(${points.map(([x, y]) => `${percent(x)} ${percent(y)}`).join(",")})`;
}

/** The point `along` the direction `angle` clockwise from up, and `across` it. */
const turned = (angle: number, along: number, across: number) =>
  [
    along * Math.sin(angle) + across * Math.cos(angle),
    across * Math.sin(angle) - along * Math.cos(angle),
  ] as const;

const tips = Array.from({ length: POINTS }, (_, index) => 2 * HALF_TURN * index);

/** The star's clip in a box `2 * radius` square. */
export function starClip({ radius }: LevelStar): string {
  return polygon(
    radius,
    tips.flatMap((angle) => [
      turned(angle, radius, 0),
      turned(angle + HALF_TURN, radius * VALLEY, 0),
    ]),
  );
}

/** The clip of the star's edge, `outline` out from every side, in a box `2 * ink` square. */
export function starInkClip({ ink, outline, radius }: LevelStar): string {
  // One side's outward normal, from a tip to the next valley, along the tip and across it.
  const valley = [
    radius * VALLEY * Math.cos(HALF_TURN),
    radius * VALLEY * Math.sin(HALF_TURN),
  ] as const;
  const length = Math.hypot(radius - valley[0], valley[1]);
  const along = valley[1] / length;
  const across = (radius - valley[0]) / length;
  const reach = radius * along + outline;
  const cut = (reach - ink * along) / across;
  const inner = reach / (Math.cos(HALF_TURN) * along + Math.sin(HALF_TURN) * across);
  return polygon(
    ink,
    tips.flatMap((angle) => [
      turned(angle, ink, -cut),
      turned(angle, ink, cut),
      turned(angle + HALF_TURN, inner, 0),
    ]),
  );
}
