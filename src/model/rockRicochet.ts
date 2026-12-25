import { CONTACT_VIEW_MARGIN } from "../data/screen.ts";
import type { RockRicochet, Vec } from "../data/types.ts";
import {
  ASTEROID_SHAPES,
  cappedAsteroidVelocity,
  type SceneryContact,
  sceneryShape,
  silhouetteArea,
  silhouetteWorldReach,
  worldSceneryBodyContact,
} from "./asteroids.ts";
import { nearView } from "./contactView.ts";
import type { Contact } from "./convex.ts";
import { coveredContact } from "./rockPassage.ts";
import type { SpaceObject } from "./types.ts";
import {
  eachWorldCellNear,
  periodicWorldGrid,
  worldCellAt,
  type WorldContext,
  worldDistance,
  wrapPoint,
} from "./world/index.ts";

/** Flight ids of planned moving rocks, which arrival disks also absorb. */
export const MOVING_ROCK_PREFIX = "moving:";

/** Passes over the touching rocks in one step, so a push-out that meets a third rock settles. */
const RICOCHET_PASSES = 8;
/** World units a push-out carries past touching, as for Ada against scenery. */
const SEPARATION = 0.01;

export interface RicochetContext {
  readonly world: WorldContext;
  /** The chunk pitch, whose cells index the rocks. */
  readonly chunkSize: number;
  /** The frame a rock shows and collides with now. */
  readonly frameOf: (object: SpaceObject) => number;
  /** Ada's position: a pair ricochets only while one of its rocks is near her view. */
  readonly player: Vec;
}

/**
 * Whether an object is an asteroid that ricochets: a static rock, placed or in an ore field, or a
 * planned moving rock. River debris, legacy orbiting rocks and quest debris do not.
 */
function ricochetRock(object: SpaceObject): boolean {
  return (
    object.hp > 0 &&
    !object.river &&
    !object.orbit &&
    (object.kind === "rock" || object.id.startsWith(MOVING_ROCK_PREFIX)) &&
    sceneryShape(object) !== null
  );
}

/** A rock's mass: its drawn area (gameplay/rules.md). */
export function rockMass(object: SpaceObject): number {
  return silhouetteArea(sceneryShape(object)!.silhouette);
}

function reachOf(object: SpaceObject): number {
  return silhouetteWorldReach(sceneryShape(object)!.silhouette);
}

/**
 * Screen px past the ricochet margin within which a rock can touch one inside it: that rock's
 * reach, then a world offset of both reaches, which spans at most sqrt(2) as much on the screen.
 */
const TOUCH_MARGIN =
  CONTACT_VIEW_MARGIN +
  Math.max(
    ...[...ASTEROID_SHAPES.values()].map((shape) => silhouetteWorldReach(shape.silhouette)),
  ) *
    (1 + 2 * Math.SQRT2);

/**
 * The rocks within the ricochet margin after the last step. A rock that comes within it may
 * overlap one it passed or came to rest on outside, so it parts from that rock then, moving or
 * not. A restored flight checks each rock once more, which changes nothing: they are apart.
 */
const ricocheting = new WeakSet<SpaceObject>();

/** A canonical pair is clear on this axis if neither the direct gap nor its seam image fits. */
function separatedOnAxis(a: number, b: number, reach: number, halfSide?: number): boolean {
  const gap = Math.abs(a - b);
  return (
    gap > reach &&
    (halfSide === undefined ||
      (a >= -halfSide &&
        a < halfSide &&
        b >= -halfSide &&
        b < halfSide &&
        2 * halfSide - gap > reach))
  );
}

/** Rock `a`'s drawn outline against rock `b`'s, at their current frames; the contact pushes `a`. */
export function rocksContact(
  context: RicochetContext,
  a: SpaceObject,
  b: SpaceObject,
): SceneryContact | null {
  return rockContact(context, a, b, reachOf(a) + reachOf(b));
}

function rockContact(
  context: RicochetContext,
  a: SpaceObject,
  b: SpaceObject,
  reach: number,
): SceneryContact | null {
  if (worldDistance(context.world, a, b) >= reach) {
    return null;
  }
  const own = sceneryShape(a)!.silhouette;
  const other = sceneryShape(b)!.silhouette;
  const frame = context.frameOf(a);
  return worldSceneryBodyContact(
    context.world,
    b,
    a,
    own.frames[frame] ?? own.frames[0]!,
    context.frameOf(b),
    0,
    other,
  );
}

/**
 * A ricochet's new velocity for one rock, capped at the fastest a rock leaves one. A struck
 * static rock then drifts and settles; a moving rock keeps the velocity, its own from now on.
 */
function deflect(tuning: RockRicochet, velocity: Vec, rock: SpaceObject): void {
  rock.velocity = cappedAsteroidVelocity(tuning.maxSpeed, sceneryShape(rock)!.size, velocity);
  if (rock.kind === "rock") {
    rock.settle = tuning.settleSeconds;
  }
}

/**
 * Resolves one touching pair, `a` moving: the closing speed along the contact normal reverses
 * at the restitution, with an impulse each rock takes over its mass, and the overlap splits the
 * same way, so the pair ends apart.
 */
function ricochet(
  context: RicochetContext,
  tuning: RockRicochet,
  contact: Contact,
  a: SpaceObject,
  b: SpaceObject,
): void {
  const { normal } = contact;
  const inverseA = 1 / rockMass(a);
  const inverseB = 1 / rockMass(b);
  const total = inverseA + inverseB;
  const va = a.velocity ?? { x: 0, y: 0 };
  const vb = b.velocity ?? { x: 0, y: 0 };
  const closing = (va.x - vb.x) * normal.x + (va.y - vb.y) * normal.y;
  if (closing < 0) {
    const impulse = (-(1 + tuning.restitution) * closing) / total;
    deflect(
      tuning,
      { x: va.x + normal.x * impulse * inverseA, y: va.y + normal.y * impulse * inverseA },
      a,
    );
    deflect(
      tuning,
      { x: vb.x - normal.x * impulse * inverseB, y: vb.y - normal.y * impulse * inverseB },
      b,
    );
  }
  const push = contact.depth + SEPARATION;
  a.x += (normal.x * push * inverseA) / total;
  a.y += (normal.y * push * inverseA) / total;
  b.x -= (normal.x * push * inverseB) / total;
  b.y -= (normal.y * push * inverseB) / total;
  const side = context.world.worldSide;
  if (side !== undefined) {
    Object.assign(a, wrapPoint(side, a));
    Object.assign(b, wrapPoint(side, b));
  }
}

/**
 * A ship of `mass` moving at `velocity` meets a rock whose surface moves at `surface`, `normal`
 * pointing at the ship: both respond as two rocks do, and the ship's new velocity is returned.
 * Scenery that does not ricochet keeps its motion, so the ship takes the whole bounce.
 */
export function strikeRock(
  tuning: RockRicochet,
  mass: number,
  normal: Vec,
  surface: Vec,
  velocity: Vec,
  rock: SpaceObject,
): Vec {
  const closing = (velocity.x - surface.x) * normal.x + (velocity.y - surface.y) * normal.y;
  if (closing >= 0) {
    return velocity;
  }
  const inverseShip = 1 / mass;
  const inverseRock = ricochetRock(rock) ? 1 / rockMass(rock) : 0;
  const impulse = (-(1 + tuning.restitution) * closing) / (inverseShip + inverseRock);
  if (inverseRock) {
    const { x, y } = rock.velocity ?? { x: 0, y: 0 };
    const push = impulse * inverseRock;
    deflect(tuning, { x: x - normal.x * push, y: y - normal.y * push }, rock);
  }
  const push = impulse * inverseShip;
  return { x: velocity.x + normal.x * push, y: velocity.y + normal.y * push };
}

/**
 * Every moving or arriving rock that touches another asteroid ricochets off it, and both respond
 * (gameplay/rules.md "Space encounters and feedback"). Rocks are taken in id order and found
 * through the chunk grid, so the result follows from the rocks and Ada's position alone, and a
 * step costs the moving rocks' neighbours, never every pair. Two rocks that both lie past
 * CONTACT_VIEW_MARGIN from the widest view pass through each other. Passes repeat while any pair
 * still touches, up to RICOCHET_PASSES.
 */
export function ricochetRocks(
  context: RicochetContext,
  tuning: RockRicochet,
  objects: readonly SpaceObject[],
): void {
  const candidates = objects.filter(
    (object) =>
      ricochetRock(object) && nearView(context.world, context.player, 0, object, TOUCH_MARGIN),
  );
  if (!candidates.length) {
    return;
  }
  candidates.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // Ricochets move the rocks and change their velocities, but keep their silhouettes.
  let maximumReach = 0;
  const rocks = candidates.map((rock) => {
    const reach = reachOf(rock);
    maximumReach = Math.max(maximumReach, reach);
    const near = nearView(
      context.world,
      context.player,
      sceneryShape(rock)!.silhouette.reach,
      rock,
    );
    const entered = near && !ricocheting.has(rock);
    if (entered) {
      ricocheting.add(rock);
    } else if (!near) {
      ricocheting.delete(rock);
    }
    return { entered, moving: false, near, reach, rock };
  });
  if (!rocks.some(({ entered, rock }) => entered || rock.velocity)) {
    return;
  }
  const grid = periodicWorldGrid(context.world, context.chunkSize);
  const halfSide = grid.worldSide === undefined ? undefined : grid.worldSide / 2;
  // The rocks of each cell as a pass began, by column then row; the passes share the lists.
  const columns = new Map<number, Map<number, typeof rocks>>();
  let touched: boolean;
  let a = rocks[0]!.rock;
  let reach = 0;
  let near = false;
  let movingAtStart = false;
  const meet = (x: number, y: number): void => {
    const cell = columns.get(x)?.get(y);
    if (!cell) {
      return;
    }
    for (const other of cell) {
      if (!near && !other.near) {
        continue;
      }
      const b = other.rock;
      const combinedReach = reach + other.reach;
      // Leave floating-point boundary decisions and aliases to the original distance check.
      const limit = combinedReach * (1 + 4 * Number.EPSILON);
      if (
        separatedOnAxis(a.x, b.x, limit, halfSide) ||
        separatedOnAxis(a.y, b.y, limit, halfSide) ||
        b === a ||
        (movingAtStart && other.moving && b.id < a.id)
      ) {
        continue;
      }
      const contact = rockContact(context, a, b, combinedReach);
      // A contact inside a footprint either rock passes beneath counts for nothing.
      if (contact && !coveredContact(contact.point, a) && !coveredContact(contact.point, b)) {
        ricochet(context, tuning, contact, a, b);
        touched = true;
      }
    }
  };
  for (let pass = 0; pass < RICOCHET_PASSES; pass++) {
    for (const column of columns.values()) {
      for (const cell of column.values()) {
        cell.length = 0;
      }
    }
    for (const entry of rocks) {
      const at = worldCellAt(grid, entry.rock);
      let column = columns.get(at.x);
      if (!column) {
        column = new Map();
        columns.set(at.x, column);
      }
      const cell = column.get(at.y);
      if (cell) {
        cell.push(entry);
      } else {
        column.set(at.y, [entry]);
      }
      // A pair of rocks moving as the pass began is resolved once, from its lower id.
      entry.moving = Boolean(entry.rock.velocity);
    }
    touched = false;
    for (const entry of rocks) {
      if (!entry.rock.velocity && !entry.entered) {
        continue;
      }
      a = entry.rock;
      near = entry.near;
      reach = entry.reach;
      movingAtStart = entry.moving;
      eachWorldCellNear(grid, reach + maximumReach, a, meet);
    }
    if (!touched) {
      return;
    }
  }
}
