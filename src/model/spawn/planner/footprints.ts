import type { Vec } from "../../../data/types.ts";

/** Spacings computed to exactly two radii plus the gap still clear it in floating point. */
export const EPSILON = 1e-9;

export interface Footprint extends Vec {
  readonly radius: number;
}

/** The first placed footprint that comes within the gap of `at`. */
export function overlapping(
  placed: readonly Footprint[],
  gap: number,
  at: Footprint,
): Footprint | undefined {
  return placed.find((other) => {
    const reach = other.radius + at.radius + gap - EPSILON;
    const dx = other.x - at.x;
    const dy = other.y - at.y;
    return Math.abs(dx) < reach && Math.abs(dy) < reach && Math.hypot(dx, dy) < reach;
  });
}
