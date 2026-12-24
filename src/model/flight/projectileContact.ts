import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { Vec } from "../../data/types.ts";
import { MISSILE_HIT_RADIUS } from "../../data/weaponCatalog.ts";
import {
  sceneryBound,
  type Silhouette,
  silhouetteWorldReach,
  worldSceneryContact,
} from "../asteroids.ts";
import { outlineContact } from "../convex.ts";
import { enemyHull, enemyPartOutline } from "../enemyBody.ts";
import { impactEntry, impactSurface } from "../projectileImpact.ts";
import { direction } from "../shipPhysics.ts";
import type { FlightState, Shot, SpaceObject } from "../types.ts";
import { flightWorldContext, worldApart, worldPoint } from "../world/index.ts";
import { farScenery } from "./sceneryResolution.ts";

export const shotRadius = (shot: Pick<Shot, "projectile">) =>
  shot.projectile === "missile" ? MISSILE_HIT_RADIUS : 3;

interface ProjectileScenery {
  readonly drawnOf: (flight: FlightState, object: SpaceObject) => Silhouette | null;
  readonly drawnReach?: number;
  readonly frameOf: (flight: FlightState, object: SpaceObject) => number;
}

/** The farthest from a scenery object's position a shot of `radius` can touch it. */
export function projectileSceneryReach(
  scenery: ProjectileScenery,
  flight: FlightState,
  object: SpaceObject,
  radius: number,
): number {
  const drawn = scenery.drawnOf(flight, object);
  return radius === MISSILE_HIT_RADIUS && drawn
    ? silhouetteWorldReach(drawn) + radius
    : sceneryBound(object, radius, drawn);
}

/** Missile widths are world-space circles against the existing drawn scenery outlines. */
export function projectileSceneryContact(
  scenery: ProjectileScenery,
  flight: FlightState,
  object: SpaceObject,
  at: Vec,
  radius: number,
) {
  const world = flightWorldContext(flight);
  if (farScenery(scenery, world, radius, at, object)) {
    return null;
  }
  const drawn = scenery.drawnOf(flight, object);
  const missile = radius === MISSILE_HIT_RADIUS && drawn;
  // Most scenery is far from any one shot: neither contact below reaches past its bound.
  const bound = missile
    ? silhouetteWorldReach(drawn) + radius
    : sceneryBound(object, radius, drawn);
  if (worldApart(world, at, object, bound)) {
    return null;
  }
  if (missile) {
    const frame = scenery.frameOf(flight, object);
    const image = worldPoint(world, at, object);
    return outlineContact(drawn.frames[frame] ?? drawn.frames[0]!, image, at, radius);
  }
  return worldSceneryContact(world, object, at, radius, scenery.frameOf(flight, object), drawn);
}

/** The detected contact's surface, refined within the existing sampled movement segment. */
export function projectileContact(
  scenery: ProjectileScenery,
  flight: FlightState,
  object: SpaceObject,
  point: Vec,
  radius: number,
  from = point,
  part?: string | null,
): Vec {
  // The struck part first, then the hull and every hardpoint. The enemy does not move or turn
  // during one contact evaluation, so the ordered set is built once for all its samples.
  const enemy = object.kind === "enemy" ? object.enemy : undefined;
  const position = ROUTE_POSITION[flight.galaxy];
  const outlines = enemy
    ? [
        ...(part ? [enemyPartOutline(position, enemy, part)] : []),
        enemyHull(enemy, position),
        ...enemy.hardpoints.map((hardpoint) => enemyPartOutline(position, enemy, hardpoint.id)),
      ]
    : [];
  const contactAt = (at: Vec) => {
    if (object.kind !== "enemy") {
      return projectileSceneryContact(scenery, flight, object, at, radius);
    }
    const local = worldPoint(flightWorldContext(flight), object, at);
    for (const outline of outlines) {
      const contact = outline && outlineContact(outline, object, local, radius);
      if (contact) {
        return contact;
      }
    }
    return null;
  };
  const at = impactEntry(
    (at) => contactAt(at) !== null,
    worldPoint(flightWorldContext(flight), point, from),
    point,
  );
  const contact = contactAt(at);
  if (contact) {
    return impactSurface(
      {
        contact,
        projected:
          object.kind !== "enemy" &&
          radius !== MISSILE_HIT_RADIUS &&
          scenery.drawnOf(flight, object) !== null,
        radius,
      },
      at,
    );
  }
  // Circle-only enemies use the same outward normal and overlap as their collision fallback.
  const image = worldPoint(flightWorldContext(flight), at, object);
  const normal = direction({ x: at.x - image.x, y: at.y - image.y });
  return { x: image.x + normal.x * object.radius, y: image.y + normal.y * object.radius };
}
