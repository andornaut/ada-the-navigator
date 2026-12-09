import { modulo } from "@andornaut/game-kit/runtime/numbers";

/**
 * The nearest of `count` equal headings to a direction: index `k` faces world angle
 * `k * 360 / count` degrees, and a tie rounds to the larger index.
 */
export function headingIndex(
  count: number,
  direction: { readonly x: number; readonly y: number },
): number {
  return modulo(count, Math.round(Math.atan2(direction.y, direction.x) / ((2 * Math.PI) / count)));
}
