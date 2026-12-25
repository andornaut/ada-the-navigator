import type { Vec } from "../data/types.ts";
import type { SpaceObject } from "./types.ts";
import { type WorldContext, worldPoint } from "./world/index.ts";

interface GuardObstacle extends Vec {
  readonly radius: number;
}

/** The least turn around an obstacle that a guard at its edge aims for, in radians. */
const EDGE_TURN = 0.4;
/** How far outside a zone that holds Ada a ship makes for, as a share of the distance it keeps. */
const EDGE_MARGIN = 1.02;

/** A local tangent detour keeps a summoned or pursuing ship outside exclusion zones on its way to Ada. */
export function guardApproach(
  context: WorldContext,
  obstacles: readonly GuardObstacle[],
  player: Vec,
  guard: Pick<SpaceObject, "radius" | "x" | "y">,
): Vec {
  let target = worldPoint(context, guard, player);
  // Ada can be inside a zone, which the ship cannot enter: it makes for the edge nearest her.
  for (const obstacle of obstacles) {
    const center = worldPoint(context, guard, obstacle);
    const offset = { x: target.x - center.x, y: target.y - center.y };
    const depth = Math.hypot(offset.x, offset.y);
    const radius = (obstacle.radius + guard.radius) * EDGE_MARGIN;
    if (depth > 0 && depth < radius) {
      target = {
        x: center.x + (offset.x / depth) * radius,
        y: center.y + (offset.y / depth) * radius,
      };
    }
  }
  const delta = { x: target.x - guard.x, y: target.y - guard.y };
  const squared = delta.x ** 2 + delta.y ** 2;
  if (!squared) {
    return target;
  }
  const blocked = obstacles
    .flatMap((obstacle) => {
      const center = worldPoint(context, guard, obstacle);
      const offset = { x: center.x - guard.x, y: center.y - guard.y };
      const along = (offset.x * delta.x + offset.y * delta.y) / squared;
      const radius = obstacle.radius + guard.radius;
      if (along <= 0) {
        return [];
      }
      const nearest = Math.min(1, along);
      if (Math.hypot(offset.x - nearest * delta.x, offset.y - nearest * delta.y) >= radius) {
        return [];
      }
      return [{ along, center, radius }];
    })
    .sort((a, b) => a.along - b.along);
  const obstacle = blocked[0];
  if (!obstacle) {
    return target;
  }
  // One hull radius of steering clearance leaves room for the ship's existing turn physics.
  const radius = obstacle.radius + guard.radius;
  const offset = { x: guard.x - obstacle.center.x, y: guard.y - obstacle.center.y };
  const distance = Math.hypot(offset.x, offset.y);
  const angle = Math.atan2(offset.y, offset.x);
  // At the edge itself the tangent has no length, so it aims a little way along the edge.
  const turn = Math.max(Math.acos(Math.min(1, radius / distance)), EDGE_TURN);
  const reach = turn === EDGE_TURN ? radius / Math.cos(EDGE_TURN) : radius;
  const candidates = [angle + turn, angle - turn].map((heading) => ({
    x: obstacle.center.x + Math.cos(heading) * reach,
    y: obstacle.center.y + Math.sin(heading) * reach,
  }));
  return candidates.sort(
    (a, b) =>
      Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y),
  )[0]!;
}
