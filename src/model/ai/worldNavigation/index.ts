import type { EnemyDefinition } from "../../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../../data/enemyNavigation.ts";
import type { RoutePosition } from "../../../data/galaxies.ts";
import type { Vec } from "../../../data/types.ts";
import { type Silhouette, silhouetteWorldReach } from "../../asteroids.ts";
import { partsReach, worldParts } from "../../convex.ts";
import { enemyHull } from "../../enemyBody.ts";
import type { SpaceObject } from "../../types.ts";
import { type WorldContext, worldDelta } from "../../world/index.ts";
import type { EnemyState } from "../enemyAi.ts";
import type { NavigationQuery } from "../navigationQuery.ts";
import { navigationLookAhead } from "../prediction.ts";

interface NavigationWorld extends WorldContext {
  readonly drawnOf: (object: SpaceObject) => Silhouette | null;
  /** The rock a miner traces, which it does not steer around. */
  readonly tracedId?: string;
}

/**
 * Steering keeps circles apart: each rock's and the ship's own farthest drawn reach. Physical
 * contact keeps the drawn outlines, which the circles hold. Undefined when no rock comes within
 * reach over the look-ahead. The query reads the rocks as they are now.
 */
export function worldNavigationQuery(
  context: NavigationWorld,
  objects: readonly SpaceObject[],
  definition: Pick<EnemyDefinition, "navigation" | "physics">,
  position: RoutePosition,
  enemy: Pick<EnemyState, "archetype" | "facing" | "position"> &
    Partial<Pick<EnemyState, "hullProfile" | "id">> & { readonly radius: number },
): NavigationQuery | undefined {
  const lookAhead = navigationLookAhead(definition);
  const hull = enemyHull({ ...enemy, aim: null }, position);
  const own = hull ? partsReach(worldParts(hull)) : enemy.radius;
  const travel = definition.physics.maxSpeed * lookAhead + ENEMY_AVOIDANCE.rockBuffer;
  /** Each rock near enough to matter: where it is from the ship, and how close centres may come. */
  const rocks: { from: Vec; reach: number; velocity: Vec }[] = [];
  for (const object of objects) {
    if (
      object.hp <= 0 ||
      !["rock", "debris"].includes(object.kind) ||
      object.id === context.tracedId
    ) {
      continue;
    }
    const drawn = context.drawnOf(object);
    const reach = own + (drawn ? silhouetteWorldReach(drawn) : object.radius);
    const velocity = object.velocity ?? { x: 0, y: 0 };
    const from = worldDelta(context, enemy.position, object);
    const drift = Math.hypot(velocity.x, velocity.y) * lookAhead;
    if (Math.hypot(from.x, from.y) <= travel + reach + drift) {
      rocks.push({ from, reach, velocity });
    }
  }
  if (!rocks.length) {
    return undefined;
  }
  const start = { ...enemy.position };
  return ({ position, time }) => {
    let gap = Infinity;
    let away = { x: 1, y: 0 };
    for (const { from, reach, velocity } of rocks) {
      const x = position.x - start.x - from.x - velocity.x * time;
      const y = position.y - start.y - from.y - velocity.y * time;
      const distance = Math.hypot(x, y);
      if (distance - reach < gap) {
        gap = distance - reach;
        away = distance ? { x: x / distance, y: y / distance } : { x: 1, y: 0 };
      }
    }
    return { away, gap };
  };
}
