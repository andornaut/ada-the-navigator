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
  grownPart,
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
  worldApart,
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
  /** The widest reach `drawnOf` can return, which rules out far obstacles before it is asked. */
  readonly drawnReach?: number;
  readonly frameOf: (object: SpaceObject) => number;
  /** A rock a miner traces: it is checked at `clearance` at most instead of the berths. */
  readonly traced?: { readonly clearance: number; readonly id: string };
}

/** One convex part with its bounds and its edges' bounds. */
interface BoundedPart {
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
}

/** Bounds follow immutable outline identity; positions, frames and poses are not cached. */
const bounded = new WeakMap<Parts, BoundedPart[]>();

function boundedPart(part: Parts[number]): BoundedPart {
  return {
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
  };
}

/** Whether `center` lies in a part or within `margin` of it. */
function meetsPart(
  { bottom, edges, left, part, right, top }: BoundedPart,
  center: Vec,
  margin: number,
): boolean {
  const { x, y } = center;
  if (x < left - margin || x > right + margin || y < top - margin || y > bottom + margin) {
    return false;
  }
  if (x >= left && x <= right && y >= top && y <= bottom && inside(part, center)) {
    return true;
  }
  if (!(margin > 0)) {
    return false;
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
  return false;
}

function overlaps(parts: Parts, center: Vec, margin: number): boolean {
  let bounds = bounded.get(parts);
  if (!bounds) {
    bounds = parts.map(boundedPart);
    bounded.set(parts, bounds);
  }
  for (const part of bounds) {
    if (meetsPart(part, center, margin)) {
      return true;
    }
  }
  return false;
}

/** Each part's own bounds, by outline identity. */
const partBounds = new WeakMap<Parts, OutlineBounds[]>();

function partBoundsOf(parts: Parts): OutlineBounds[] {
  let bounds = partBounds.get(parts);
  if (!bounds) {
    bounds = parts.map((part) => ({
      bottom: Math.max(...part.map((point) => point.y)),
      left: Math.min(...part.map((point) => point.x)),
      right: Math.max(...part.map((point) => point.x)),
      top: Math.min(...part.map((point) => point.y)),
    }));
    partBounds.set(parts, bounds);
  }
  return bounds;
}

/** Grown parts kept per generation of the navigation cache. */
export const GROWN_PART_GENERATION = 4096;

/** The parts of one obstacle outline grown by one body outline, each built when first met. */
interface GrownPair {
  built: number;
  readonly parts: (BoundedPart | undefined)[];
}
type GrownPairs = WeakMap<Parts, WeakMap<Parts, GrownPair>>;
// Two generations, as `grown` keeps its pairs (convex.ts): a pair met again moves to the current
// one, and a current generation with no room retires the previous, whose parts are then released.
const grownPairs: { current: GrownPairs; previous: GrownPairs; size: number } = {
  current: new WeakMap(),
  previous: new WeakMap(),
  size: 0,
};

/** The grown parts the current navigation generation holds: at most GROWN_PART_GENERATION. */
export function grownPartCacheSize(): number {
  return grownPairs.size;
}

/**
 * Puts a pair in the current generation with `added` more of its built parts counted, retiring
 * the previous generation when they do not fit.
 */
function keepPair(obstacle: Parts, body: Parts, pair: GrownPair, added: number): void {
  if (grownPairs.size + added <= GROWN_PART_GENERATION) {
    grownPairs.size += added;
    if (grownPairs.current.get(obstacle)?.get(body)) {
      return;
    }
  } else {
    grownPairs.previous = grownPairs.current;
    grownPairs.current = new WeakMap();
    grownPairs.size = pair.built;
  }
  let byBody = grownPairs.current.get(obstacle);
  if (!byBody) {
    byBody = new WeakMap();
    grownPairs.current.set(obstacle, byBody);
  }
  byBody.set(body, pair);
}

function grownPair(obstacle: Parts, body: Parts): GrownPair {
  const known = grownPairs.current.get(obstacle)?.get(body);
  if (known) {
    return known;
  }
  const pair = grownPairs.previous.get(obstacle)?.get(body) ?? { built: 0, parts: [] };
  keepPair(obstacle, body, pair, pair.built);
  return pair;
}

/**
 * Whether `center` lies in the obstacle grown by the body (grownParts) or within `margin` of it.
 * A grown part's bounds follow from its two parts' bounds, so it is built only once the point
 * comes within them; the parts, their order and the answer are grownParts' own.
 */
function overlapsGrown(obstacle: Parts, body: Parts, center: Vec, margin: number): boolean {
  const pair = grownPair(obstacle, body);
  const obstacleBounds = partBoundsOf(obstacle);
  const bodyBounds = partBoundsOf(body);
  const { x, y } = center;
  for (let part = 0; part < obstacle.length; part++) {
    const outer = obstacleBounds[part]!;
    for (let piece = 0; piece < body.length; piece++) {
      const inner = bodyBounds[piece]!;
      if (
        x < outer.left - inner.right - margin ||
        x > outer.right - inner.left + margin ||
        y < outer.top - inner.bottom - margin ||
        y > outer.bottom - inner.top + margin
      ) {
        continue;
      }
      const index = part * body.length + piece;
      let grown = pair.parts[index];
      if (!grown) {
        grown = boundedPart(grownPart(obstacle[part]!, body[piece]!));
        pair.parts[index] = grown;
        pair.built++;
        keepPair(obstacle, body, pair, 1);
      }
      if (meetsPart(grown, center, margin)) {
        return true;
      }
    }
  }
  return false;
}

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
  const berthReach = hullRadius + ENEMY_AVOIDANCE.clearance;
  /** Whether an object is certainly out of reach over the look-ahead, whatever its silhouette. */
  const far = (object: SpaceObject): boolean =>
    context.drawnReach !== undefined &&
    worldApart(
      context,
      enemy.position,
      object,
      reach +
        (object.velocity ? Math.hypot(object.velocity.x, object.velocity.y) * lookAhead : 0) +
        (Math.max(context.drawnReach, object.radius) + berthReach) * Math.SQRT2,
    );
  const candidates = objects.filter(
    (object) =>
      object.hp > 0 &&
      !far(object) &&
      ["rock", "debris"].includes(object.kind) &&
      pathDistance(object) <= reach + sceneryBound(object, berthReach, context.drawnOf(object)),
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
      reach: outline ? partsReach(worldParts(outline)) : object.radius,
      velocity:
        object.velocity && (object.velocity.x || object.velocity.y) ? object.velocity : null,
    };
  });
  type Obstacle = (typeof obstacles)[number];
  const obstacleSpeed = Math.max(
    0,
    ...obstacles.map(({ velocity }) => (velocity ? Math.hypot(velocity.x, velocity.y) : 0)),
  );
  // The obstacles by how far the ship starts from each one's reach. A pose nearer its start than
  // that, less the obstacles' own travel, meets neither this one nor those after it.
  const nearest = obstacles
    .map((obstacle) => ({
      obstacle,
      room: worldDistance(context, enemy.position, obstacle.object) - obstacle.reach,
    }))
    .sort((a, b) => a.room - b.room);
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
      const covered =
        (Math.hypot(poseX - enemy.position.x, poseY - enemy.position.y) +
          obstacleSpeed * pose.time +
          bodyReach +
          wanted) *
          (1 + 1e-9) +
        1e-6;
      // Every pose meets the obstacles within its room, so this loop allocates nothing.
      for (const { obstacle, room } of nearest) {
        if (room > covered) {
          break;
        }
        const clearance = berth(wanted, obstacle);
        const { object, outline, projection, velocity } = obstacle;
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
        if (!outline) {
          if (contact(pose, clearance, obstacle) !== null) {
            return false;
          }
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
        // Boolean admission needs no exit normal or depth. Existing primitives retain exact contact boundaries.
        if (
          bodyParts
            ? overlapsGrown(shape, bodyParts, projection, margin)
            : overlaps(shape, projection, margin)
        ) {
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
    obstacleSpeed,
  };
}
