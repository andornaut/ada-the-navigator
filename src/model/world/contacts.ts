import type { Vec } from "../../data/types.ts";
import type { LayoutContext } from "./cells.ts";
import { nearestImage, nearestImageCoordinate, wrappedDelta, wrappedDistance } from "./geometry.ts";

/** Only the flight owner supplies a side; omitted topology preserves legacy Euclidean operands. */
export interface WorldContext extends LayoutContext {
  readonly worldSide?: number;
}

export function worldDelta(context: WorldContext, from: Vec, to: Vec): Vec {
  return context.worldSide === undefined
    ? { x: to.x - from.x, y: to.y - from.y }
    : wrappedDelta(context.worldSide, from, to);
}

export function worldDistance(context: WorldContext, from: Vec, to: Vec): number {
  return context.worldSide === undefined
    ? Math.hypot(to.x - from.x, to.y - from.y)
    : wrappedDistance(context.worldSide, from, to);
}

/** A temporary point in the reference's local chart, never a new entity or saved position. */
export function worldPoint(context: WorldContext, reference: Vec, point: Vec): Vec {
  return context.worldSide === undefined
    ? point
    : nearestImage(context.worldSide, reference, point).point;
}

/** One axis of `worldPoint`, for a caller that keeps no point. */
export function worldCoordinate(context: WorldContext, reference: number, point: number): number {
  return context.worldSide === undefined
    ? point
    : nearestImageCoordinate(context.worldSide, reference, point);
}

/** World units a broad-phase bound keeps beyond its exact test, above any rounding in either. */
const APART_SLACK = 1;

function axisApart(side: number | undefined, a: number, b: number, reach: number): boolean {
  const gap = Math.abs(a - b);
  // On a periodic axis the points are also `side - gap` apart the other way round.
  return gap > reach && (side === undefined || (gap < side && side - gap > reach));
}

/**
 * Whether two points are certainly more than `reach` apart, from one axis alone and without
 * allocating: a broad phase for exact tests that find nothing beyond `reach`. False decides
 * nothing, so the caller then runs its exact test.
 */
export function worldApart(context: WorldContext, a: Vec, b: Vec, reach: number): boolean {
  const limit = reach + APART_SLACK;
  return (
    axisApart(context.worldSide, a.x, b.x, limit) || axisApart(context.worldSide, a.y, b.y, limit)
  );
}
