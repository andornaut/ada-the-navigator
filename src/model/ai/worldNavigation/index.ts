import { modulo } from "@andornaut/game-kit/runtime/numbers";

import type { EnemyDefinition } from "../../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../../data/enemyNavigation.ts";
import type { RoutePosition } from "../../../data/galaxies.ts";
import type { Vec } from "../../../data/types.ts";
import {
  sceneryBound,
  type Silhouette,
  worldSceneryBodyContact,
  worldSceneryContact,
} from "../../asteroids.ts";
import {
  closestOnSegment,
  type Contact,
  grown,
  inside,
  outlineContact,
  outlinesContact,
  type Parts,
  partsReach,
  worldParts,
} from "../../convex.ts";
import { enemyHullByFacing } from "../../enemyBody.ts";
import type { SpaceObject } from "../../types.ts";
import {
  type WorldContext,
  worldCoordinate,
  worldDistance,
  worldPoint,
} from "../../world/index.ts";
import type { EnemyState } from "../enemyAi.ts";
import type { NavigationPose, NavigationQuery } from "../navigationQuery.ts";
import { navigationLookAhead } from "../prediction.ts";

interface NavigationWorld extends WorldContext {
  readonly drawnOf: (object: SpaceObject) => Silhouette | null;
  readonly frameOf: (object: SpaceObject) => number;
  /** A rock a miner traces: it is checked at `clearance` at most instead of the berths. */
  readonly traced?: { readonly clearance: number; readonly id: string };
}

/** Bounds follow immutable outline identity; positions, frames and poses are not cached. */
const bounded = new WeakMap<
  Parts,
  {
    edges: {
      a: Parts[number][number];
      b: Parts[number][number];
      left: number;
      right: number;
      top: number;
      bottom: number;
    }[];
    part: Parts[number];
    left: number;
    right: number;
    top: number;
    bottom: number;
  }[]
>();

interface OutlineBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const outlineBounds = new WeakMap<Parts, OutlineBounds>();

function boundsOf(parts: Parts): OutlineBounds {
  let bounds = outlineBounds.get(parts);
  if (!bounds) {
    bounds = { bottom: -Infinity, left: Infinity, right: -Infinity, top: Infinity };
    for (const part of parts) {
      for (const point of part) {
        bounds.left = Math.min(bounds.left, point.x);
        bounds.right = Math.max(bounds.right, point.x);
        bounds.top = Math.min(bounds.top, point.y);
        bounds.bottom = Math.max(bounds.bottom, point.y);
      }
    }
    outlineBounds.set(parts, bounds);
  }
  return bounds;
}

/**
 * Scenery berth uses authored geometry; protected-area routing and physical collision stay separate.
 * A moving obstacle is tested at its position extrapolated by its velocity to each pose's time,
 * and is a candidate when that path over the look-ahead passes within reach. The enemy keeps its
 * berth from its hull as drawn at route `position`: its galaxy design, variant and mounts.
 */
export function worldNavigationQuery(
  context: NavigationWorld,
  objects: readonly SpaceObject[],
  definition: Pick<EnemyDefinition, "navigation" | "physics">,
  position: RoutePosition,
  enemy: Pick<EnemyState, "archetype" | "facing" | "position"> &
    Partial<Pick<EnemyState, "aim" | "hullProfile" | "id">> & { readonly radius: number },
): NavigationQuery | undefined {
  const lookAhead = navigationLookAhead(definition);
  // Broad-phase reach: the farthest the enemy can travel over the look-ahead.
  const reach = definition.physics.maxSpeed * lookAhead;
  // Its mounts face with the hull, so each ship has one outline per heading and the grown
  // obstacle pairs stay few.
  const hullAt = enemyHullByFacing({ ...enemy, aim: null }, position);
  const initialHull = hullAt(enemy.facing);
  const hullRadius = initialHull ? partsReach(worldParts(initialHull)) : enemy.radius;
  const pathDistance = (object: SpaceObject): number => {
    const velocity = object.velocity;
    if (!velocity || (!velocity.x && !velocity.y)) {
      return worldDistance(context, enemy.position, object);
    }
    const start = worldPoint(context, enemy.position, object);
    const end = { x: start.x + velocity.x * lookAhead, y: start.y + velocity.y * lookAhead };
    const nearest = closestOnSegment(enemy.position, start, end);
    return Math.hypot(nearest.x - enemy.position.x, nearest.y - enemy.position.y);
  };
  const candidates = objects.filter(
    (object) =>
      object.hp > 0 &&
      ["rock", "debris"].includes(object.kind) &&
      pathDistance(object) <=
        reach +
          sceneryBound(object, hullRadius + ENEMY_AVOIDANCE.clearance, context.drawnOf(object)),
  );
  if (!candidates.length) {
    return undefined;
  }
  // Frames and silhouettes are fixed for this query's simulation slice.
  const obstacles = candidates.map((object) => {
    const drawn = context.drawnOf(object);
    const frame = context.frameOf(object);
    const outline = drawn?.frames[modulo(drawn.frames.length, frame)];
    return {
      drawn,
      frame,
      object,
      outline,
      projection: { centreX: NaN, centreY: NaN, distance: 0, poseX: NaN, poseY: NaN, x: 0, y: 0 },
      reach: outline ? partsReach(worldParts(outline)) : 0,
      velocity:
        object.velocity && (object.velocity.x || object.velocity.y) ? object.velocity : null,
    };
  });
  type Obstacle = (typeof obstacles)[number];
  /** The obstacle's centre at the pose's time; a stationary one stays where it is. */
  const centreAt = (pose: NavigationPose, { object, velocity }: Obstacle): Vec =>
    velocity && pose.time
      ? { x: object.x + velocity.x * pose.time, y: object.y + velocity.y * pose.time }
      : object;
  let previousPose: NavigationPose | undefined;
  let body: ReturnType<typeof hullAt> = null;
  let bodyReach = enemy.radius;
  const bodyAt = (pose: NavigationPose): void => {
    if (previousPose !== pose) {
      previousPose = pose;
      body = hullAt(pose.facing);
      bodyReach = body ? partsReach(worldParts(body)) : enemy.radius;
    }
  };
  const overlaps = (parts: Parts, x: number, y: number, margin: number): boolean => {
    let bounds = bounded.get(parts);
    if (!bounds) {
      bounds = parts.map((part) => ({
        bottom: Math.max(...part.map((point) => point.y)),
        edges: part.map((a, index) => {
          const b = part[(index + 1) % part.length]!;
          return {
            a,
            b,
            bottom: Math.max(a.y, b.y),
            left: Math.min(a.x, b.x),
            right: Math.max(a.x, b.x),
            top: Math.min(a.y, b.y),
          };
        }),
        left: Math.min(...part.map((point) => point.x)),
        part,
        right: Math.max(...part.map((point) => point.x)),
        top: Math.min(...part.map((point) => point.y)),
      }));
      bounded.set(parts, bounds);
    }
    const center = { x, y };
    for (const { bottom, edges, left, part, right, top } of bounds) {
      if (x < left - margin || x > right + margin || y < top - margin || y > bottom + margin) {
        continue;
      }
      if (x >= left && x <= right && y >= top && y <= bottom && inside(part, center)) {
        return true;
      }
      if (!(margin > 0)) {
        continue;
      }
      for (const edge of edges) {
        if (
          x < edge.left - margin ||
          x > edge.right + margin ||
          y < edge.top - margin ||
          y > edge.bottom + margin
        ) {
          continue;
        }
        const nearest = closestOnSegment(center, edge.a, edge.b);
        const dx = center.x - nearest.x;
        const dy = center.y - nearest.y;
        if (dx * dx + dy * dy < margin * margin) {
          return true;
        }
      }
    }
    return false;
  };
  /** The traced rock is checked at its edge clearance instead of a wider berth. */
  const berth = (clearance: number, obstacle: Obstacle): number =>
    context.traced && obstacle.object.id === context.traced.id
      ? Math.min(clearance, context.traced.clearance)
      : clearance;
  const contact = (pose: NavigationPose, wanted: number, obstacle: Obstacle): Contact | null => {
    const clearance = berth(wanted, obstacle);
    bodyAt(pose);
    const { drawn, frame, outline, reach } = obstacle;
    const centre = centreAt(pose, obstacle);
    const object =
      centre === obstacle.object
        ? obstacle.object
        : { ...obstacle.object, x: centre.x, y: centre.y };
    const image = worldPoint(context, pose.position, centre);
    const bound = outline
      ? reach + bodyReach + clearance
      : sceneryBound(object, bodyReach + clearance, drawn);
    if (Math.hypot(pose.position.x - image.x, pose.position.y - image.y) >= bound) {
      return null;
    }
    return outline
      ? body
        ? outlinesContact(outline, image, body, pose.position, clearance)
        : outlineContact(outline, image, pose.position, enemy.radius + clearance)
      : body
        ? worldSceneryBodyContact(context, object, pose.position, body, frame, clearance, drawn)
        : worldSceneryContact(
            context,
            object,
            pose.position,
            enemy.radius + clearance,
            frame,
            drawn,
          );
  };
  return {
    clear(pose, wanted) {
      bodyAt(pose);
      const poseX = pose.position.x;
      const poseY = pose.position.y;
      // Every pose meets every obstacle, mostly out of reach, so this loop allocates nothing.
      for (const obstacle of obstacles) {
        const clearance = berth(wanted, obstacle);
        const { object, outline, projection, velocity } = obstacle;
        if (!outline) {
          if (contact(pose, clearance, obstacle) !== null) {
            return false;
          }
          continue;
        }
        // A predicted pose is checked at both contact and berth clearance. Reuse its
        // relative image only while both centres are unchanged. The centre is `centreAt`'s.
        const drifted = velocity && pose.time;
        const centreX = drifted ? object.x + velocity.x * pose.time : object.x;
        const centreY = drifted ? object.y + velocity.y * pose.time : object.y;
        if (
          projection.poseX !== poseX ||
          projection.poseY !== poseY ||
          projection.centreX !== centreX ||
          projection.centreY !== centreY
        ) {
          const imageX = worldCoordinate(context, poseX, centreX);
          const imageY = worldCoordinate(context, poseY, centreY);
          projection.poseX = poseX;
          projection.poseY = poseY;
          projection.centreX = centreX;
          projection.centreY = centreY;
          projection.x = poseX - imageX;
          projection.y = poseY - imageY;
          projection.distance = Math.hypot(projection.x, projection.y);
        }
        if (projection.distance >= obstacle.reach + bodyReach + clearance) {
          continue;
        }
        const shape = worldParts(outline);
        const bodyParts = body ? worldParts(body) : null;
        const margin = body ? clearance : enemy.radius + clearance;
        if (bodyParts) {
          const obstacleBounds = boundsOf(shape);
          const bodyBounds = boundsOf(bodyParts);
          // These extrema enclose every obstacle vertex minus every body vertex, as in grownParts.
          const { x, y } = projection;
          if (
            x < obstacleBounds.left - bodyBounds.right - margin ||
            x > obstacleBounds.right - bodyBounds.left + margin ||
            y < obstacleBounds.top - bodyBounds.bottom - margin ||
            y > obstacleBounds.bottom - bodyBounds.top + margin
          ) {
            continue;
          }
        }
        const parts = bodyParts ? grown(shape, bodyParts) : shape;
        // Boolean admission needs no exit normal or depth. Existing primitives retain exact contact boundaries.
        if (overlaps(parts, projection.x, projection.y, margin)) {
          return false;
        }
      }
      return true;
    },
    escape(pose, clearance) {
      let deepest: Contact | null = null;
      for (const object of obstacles) {
        const hit = contact(pose, clearance, object);
        if (hit && (!deepest || hit.depth > deepest.depth)) {
          deepest = hit;
        }
      }
      return deepest?.normal ?? null;
    },
    obstacleSpeed: Math.max(
      0,
      ...obstacles.map(({ velocity }) => (velocity ? Math.hypot(velocity.x, velocity.y) : 0)),
    ),
  };
}
