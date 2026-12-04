import GALAXIES_FILE from "../../public/art/galaxies.json" with { type: "json" };
import type { EconomyCatalog } from "../data/economy.ts";
import type { Vec } from "../data/types.ts";

export interface PickupObstacle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}
type StardustSpacing = Pick<EconomyCatalog, "stardustPickupGap"> & {
  readonly obstacles?: readonly PickupObstacle[];
};

/** A conservative projected radius for a glyph and its light-field keyline. */
export function pickupSpacingRadius(size: number): number {
  return Math.SQRT2 * (size / 2 + GALAXIES_FILE.lightField.keyline);
}

/** Space a row by visible glyph bounds, including both light-field keylines. */
export function pickupRowGap(gap: number): number {
  return gap + 2 * GALAXIES_FILE.lightField.keyline;
}

/** Preserve random drop candidates while separating the actual pickup sizes. */
export function stardustDropOffsets(
  context: StardustSpacing,
  candidates: readonly PickupObstacle[],
): Vec[] {
  const placed: Vec[] = [];
  const footprints: PickupObstacle[] = [];
  for (const { radius, x, y } of candidates) {
    const point = { x, y };
    const blocked = [...(context.obstacles ?? []), ...footprints].flatMap((other) => {
      const minimum = other.radius + radius + context.stardustPickupGap;
      const dy = Math.abs(y - other.y);
      if (dy >= minimum) {
        return [];
      }
      const dx = Math.sqrt(minimum ** 2 - dy ** 2);
      return [{ left: other.x - dx, right: other.x + dx }];
    });
    blocked.sort((a, b) => a.left - b.left);
    for (const { left, right } of blocked) {
      if (point.x <= left) {
        break;
      }
      if (point.x < right) {
        point.x = Math.ceil(right);
      }
    }
    placed.push(point);
    footprints.push({ ...point, radius });
  }
  return placed;
}
