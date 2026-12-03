import { EDGE_MARKERS } from "../../data/edgeMarkers.ts";
import { MAP_SYMBOL } from "../../data/layout.ts";

/**
 * A target badge (art/space-palette.md "Target badges"): the target's Map chip, a `chip` disc with
 * its 1 ink edge, plus a teardrop pointer whose apex sits `apex` from the disc's centre on the
 * bearing, its sides tangent to the rim. The face is the same teardrop inset by the edge, its apex
 * `faceApex` from the centre.
 */
export const PENNY_MARKER = {
  /** The badge's centre in from the safe edge with the bearing square to it. */
  inset: 20 + EDGE_MARKERS.gap,
  pointer: {
    apex: 20,
    faceApex: 20 - MAP_SYMBOL.edge / 0.7,
  },
  size: MAP_SYMBOL.chip,
} as const;

/** The teardrop of a disc of `radius` with its apex `apex` along +x, in SVG path data. */
export function teardropPath(radius: number, apex: number): string {
  const angle = Math.acos(radius / apex);
  const x = radius * Math.cos(angle);
  const y = radius * Math.sin(angle);
  const round = (value: number) => Number(value.toFixed(4));
  return `M${round(apex)} 0L${round(x)} ${round(y)}A${radius} ${radius} 0 1 1 ${round(x)} ${round(-y)}Z`;
}

/**
 * A badge's drawn extent for a pointer on `bearing` (radians, screen axes): the disc's radius in
 * every direction and the apex along the bearing, with the offset of the box's centre from the
 * disc's. On an edge whose normal makes angle `a` with the bearing, the centre sits
 * `max(14, 20 cos a)` plus the gap in (art/layout.md "Edge markers").
 */
export function badgeExtent(bearing: number): {
  readonly height: number;
  readonly offset: { readonly x: number; readonly y: number };
  readonly width: number;
} {
  const radius = PENNY_MARKER.size / 2;
  const tipX = PENNY_MARKER.pointer.apex * Math.cos(bearing);
  const tipY = PENNY_MARKER.pointer.apex * Math.sin(bearing);
  const left = Math.min(-radius, tipX);
  const right = Math.max(radius, tipX);
  const top = Math.min(-radius, tipY);
  const bottom = Math.max(radius, tipY);
  return {
    height: bottom - top,
    offset: { x: (left + right) / 2, y: (top + bottom) / 2 },
    width: right - left,
  };
}

/** The chip badges a target badge carries (art/space-palette.md "Chip badges on edge markers"). */
export interface ChipBadges {
  readonly lead?: boolean;
  readonly repeat?: boolean;
}

/**
 * A badge's drawn extent with its chip badges: each badge keeps its Map chip corner, the repeat
 * badge upper left and the lead badge upper right, and widens the extent on that corner's two
 * sides to its reach, 9 plus its 6 radius (art/layout.md "Edge markers").
 */
export function chipBadgeExtent(
  badges: ChipBadges,
  bearing: number,
): ReturnType<typeof badgeExtent> {
  const base = badgeExtent(bearing);
  let left = base.offset.x - base.width / 2;
  let right = base.offset.x + base.width / 2;
  let top = base.offset.y - base.height / 2;
  let bottom = base.offset.y + base.height / 2;
  for (const [used, { offset, size }] of [
    [badges.repeat, MAP_SYMBOL.repeat],
    [badges.lead, MAP_SYMBOL.lead],
  ] as const) {
    if (used) {
      left = Math.min(left, offset.x - size / 2);
      right = Math.max(right, offset.x + size / 2);
      top = Math.min(top, offset.y - size / 2);
      bottom = Math.max(bottom, offset.y + size / 2);
    }
  }
  return {
    height: bottom - top,
    offset: { x: (left + right) / 2, y: (top + bottom) / 2 },
    width: right - left,
  };
}
