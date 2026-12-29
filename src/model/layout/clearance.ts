import type { Vec } from "../../data/types.ts";
import { wrappedDistanceSquared } from "../world/index.ts";

/** A place already laid out and the distance another one's centre keeps from it. */
export interface Obstacle extends Vec {
  readonly keep: number;
}

/** Places that a later one keeps `keep` from, each measured from its centre. */
export const obstacles = (keep: number, places: readonly Vec[]): Obstacle[] =>
  places.map(({ x, y }) => ({ keep, x, y }));

/**
 * The layout's one clearance check: whether a disc round a point, or the point alone, keeps its
 * distance from every obstacle.
 */
export const clearOf = (
  side: number,
  standing: readonly Obstacle[],
  point: Vec,
  radius = 0,
): boolean =>
  standing.every(
    (obstacle) => wrappedDistanceSquared(side, obstacle, point) >= (obstacle.keep + radius) ** 2,
  );

/** The obstacles that a point within `reach` of `center` could come too near. */
export const obstaclesNear = (
  side: number,
  standing: readonly Obstacle[],
  reach: number,
  center: Vec,
): Obstacle[] =>
  standing.filter(
    (obstacle) => wrappedDistanceSquared(side, obstacle, center) < (obstacle.keep + reach) ** 2,
  );
