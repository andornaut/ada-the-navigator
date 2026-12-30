import { CONTACT_VIEW_MARGIN } from "../data/screen.ts";
import type { RockRicochet, Vec } from "../data/types.ts";
import {
  ASTEROID_SHAPES,
  cappedAsteroidVelocity,
  type SceneryContact,
  sceneryShape,
  type Silhouette,
  silhouetteArea,
  silhouetteWorldReach,
  worldSceneryBodyContact,
} from "./asteroids.ts";
import { nearView } from "./contactView.ts";
import type { Contact } from "./convex.ts";
import { coveredContact } from "./rockPassage.ts";
import type { SpaceObject } from "./types.ts";
import { worldApart, type WorldContext, worldDistance, wrapPoint } from "./world/index.ts";

/** Flight ids of planned moving rocks, which arrival disks also absorb. */
export const MOVING_ROCK_PREFIX = "moving:";

/** Passes over the touching rocks in one step, so a push-out that meets a third rock settles. */
const RICOCHET_PASSES = 8;
/** World units a push-out carries past touching, as for Ada against scenery. */
const SEPARATION = 0.01;

/** Screen px past the view within which a rock can touch one near the view: across that rock. */
const TOUCH_MARGIN =
  CONTACT_VIEW_MARGIN +
  2 * Math.max(...[...ASTEROID_SHAPES.values()].map(({ silhouette }) => silhouette.reach));

export interface RicochetContext {
  readonly world: WorldContext;
  /** The silhouette a rock is drawn with now. */
  readonly drawnOf: (object: SpaceObject) => Silhouette | null;
  /** The frame a rock shows and collides with now. */
  readonly frameOf: (object: SpaceObject) => number;
  /** Ada's position: rocks ricochet only near her view. */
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

/** Rock `a`'s drawn outline against rock `b`'s, at their current frames; the contact pushes `a`. */
export function rocksContact(
  context: RicochetContext,
  a: SpaceObject,
  b: SpaceObject,
): SceneryContact | null {
  if (worldDistance(context.world, a, b) >= reachOf(a) + reachOf(b)) {
    return null;
  }
  const own = context.drawnOf(a)!;
  const other = context.drawnOf(b)!;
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
 * Two rocks that touch ricochet off each other, and both respond (gameplay/rules.md "Space
 * encounters and feedback"), while at least one is near the view: a rock near it can overlap one
 * that is not, and they must part before Ada sees either. Rocks are taken in id order, so the
 * result follows from the rocks and Ada's position alone. Passes repeat while any pair still
 * touches, up to RICOCHET_PASSES.
 */
export function ricochetRocks(
  context: RicochetContext,
  tuning: RockRicochet,
  objects: readonly SpaceObject[],
): void {
  const within = (rock: SpaceObject, margin?: number): boolean =>
    nearView(context.world, context.player, sceneryShape(rock)!.silhouette.reach, rock, margin);
  const rocks = objects
    .filter((object) => ricochetRock(object) && within(object, TOUCH_MARGIN))
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const near = rocks.map((rock) => within(rock));
  // Most pairs are far apart, so each rock's reach is found once and rules those out first.
  const reaches = rocks.map(reachOf);
  for (let pass = 0; pass < RICOCHET_PASSES; pass++) {
    let touched = false;
    for (let first = 0; first < rocks.length; first++) {
      for (let second = first + 1; second < rocks.length; second++) {
        if (
          (!near[first] && !near[second]) ||
          worldApart(
            context.world,
            rocks[first]!,
            rocks[second]!,
            reaches[first]! + reaches[second]!,
          )
        ) {
          continue;
        }
        const pair = [rocks[first]!, rocks[second]!] as const;
        // The contact's point is a corner of `a`, so `a` is the rock that moves.
        const [a, b] = pair[0].velocity ? pair : [pair[1], pair[0]];
        const contact = rocksContact(context, a, b);
        // A contact inside a footprint either rock passes beneath counts for nothing.
        if (contact && !coveredContact(contact.point, a) && !coveredContact(contact.point, b)) {
          ricochet(context, tuning, contact, a, b);
          touched = true;
        }
      }
    }
    if (!touched) {
      return;
    }
  }
}
