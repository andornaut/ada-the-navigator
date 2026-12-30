import type { TurretArc } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";

/**
 * How far `bearing` lies inside `arc` on a hull at `facing`, negative outside it: the bearing's
 * share along the middle of the arc (gameplay/ships.md "Turret arcs").
 */
function inward(arc: TurretArc, facing: Vec, bearing: Vec): number {
  const middle = arcMiddle(arc, facing);
  return bearing.x * middle.x + bearing.y * middle.y;
}

/** The heading halfway across the arc: abeam for a side, astern for the rear. */
function arcMiddle(arc: TurretArc, facing: Vec): Vec {
  if (arc === "rear") {
    return { x: -facing.x, y: -facing.y };
  }
  return arc === "left" ? { x: facing.y, y: -facing.x } : { x: -facing.y, y: facing.x };
}

/** Whether a turret covers a target on `bearing` from the hull's centre; one without an arc does. */
export function inTurretArc(arc: TurretArc | undefined, facing: Vec, bearing: Vec): boolean {
  return arc === undefined || inward(arc, facing, bearing) >= -1e-9;
}

/**
 * Where a turret aimed at `current` turns to wait for a target outside its arc: the arc's edge
 * nearest the target, by way of the arc's middle from its other edge so it never crosses the hull.
 */
export function waitingAim(arc: TurretArc, facing: Vec, bearing: Vec, current: Vec | null): Vec {
  const middle = arcMiddle(arc, facing);
  const side = bearing.x * -middle.y + bearing.y * middle.x < 0 ? -1 : 1;
  const edge = { x: -middle.y * side, y: middle.x * side };
  const opposite = current !== null && current.x * edge.x + current.y * edge.y < -1e-3;
  return opposite ? middle : edge;
}
