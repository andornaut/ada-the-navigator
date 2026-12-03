// The repeat arrow on the 20 px grid: an open circle whose upper end carries a right-angled head.
// It is the job board's activity icon (art/tools/jobs-projects-svg.ts), the 12 px Repeatable
// status icon beside it and the mark of the Map's repeat badge (art/tools/map-icons.ts).
const ARC = { radius: 7.4, from: [17, 7], to: [17, 13] } as const;

export const REPEAT_ARROW = {
  d: `M${ARC.from.join(" ")}a${ARC.radius} ${ARC.radius} 0 1 0 0 6m0-10v4.5h-4.5`,
  // The arc's centre: on the chord's perpendicular bisector, left of the chord.
  centre: [ARC.from[0] - Math.sqrt(ARC.radius ** 2 - 3 ** 2), 10],
  radius: ARC.radius,
  // Every end and corner of the path; with the arc's radius, these bound its reach.
  points: [ARC.from, ARC.to, [17, 3], [17, 7.5], [12.5, 7.5]],
} as const;

/** The path's farthest reach from the arc's centre, before the stroke. */
export function repeatArrowReach(): number {
  const [cx, cy] = REPEAT_ARROW.centre;
  return Math.max(
    REPEAT_ARROW.radius,
    ...REPEAT_ARROW.points.map(([x, y]) => Math.hypot(x - cx, y - cy)),
  );
}
