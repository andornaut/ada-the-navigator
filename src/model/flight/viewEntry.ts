import { ROUTE_POSITION, type RoutePosition } from "../../data/galaxies.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { partsArea, worldSceneryBodyContact, worldSceneryContact } from "../asteroids.ts";
import { nearView } from "../contactView.ts";
import { partsReach } from "../convex.ts";
import { enemyHull } from "../enemyBody.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { needleChannelContains } from "../needle/contact/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { canonicalPosition, flightWorldContext, worldDistance } from "../world/index.ts";
import { isExplorationWreck } from "./destruction.ts";
import { sceneryResolution } from "./flightShared.ts";
import { farScenery, type SceneryContactOf } from "./sceneryResolution.ts";

/** World units between the distances a ship tries for a clear position, and how many it tries. */
const STRIDE = 16;
const STRIDES = 80;
/** The directions it tries at each distance. */
const DIRECTIONS = 16;

/** A ship's drawn hull against scenery, and how far that hull reaches. */
export function shipSceneryContact(
  flight: FlightState,
  object: SpaceObject,
): { contactOf: SceneryContactOf; reach: number } {
  const world = flightWorldContext(flight);
  const hull = enemyHull(object.enemy!, ROUTE_POSITION[flight.galaxy]);
  return {
    contactOf: (obstacle, position, frame, drawn) =>
      hull
        ? worldSceneryBodyContact(world, obstacle, position, hull, frame, 0, drawn)
        : worldSceneryContact(world, obstacle, position, object.radius, frame, drawn),
    reach: hull ? partsReach(hull) : object.radius,
  };
}

/** A ship's mass: the drawn area of its hull, as a rock's is, else of its hull circle. */
export function shipMass(position: RoutePosition, object: SpaceObject): number {
  const hull = enemyHull(object.enemy!, position);
  return hull ? partsArea(hull) : Math.PI * object.radius ** 2;
}

/** Whether a ship of `object`'s size at `at` is near the view, where it meets other objects. */
const shipNearView = (flight: FlightState, object: SpaceObject, at: Vec = object): boolean =>
  nearView(flightWorldContext(flight), flight.player, object.radius * Math.SQRT2, at);

/**
 * Whether a ship is near the view. One that has just come near it, a launch, a jump and Travel
 * included, first leaves what it passed through (enterView).
 */
export function meetsView(
  content: GameContent,
  flight: FlightState,
  ships: readonly SpaceObject[],
  object: SpaceObject,
): boolean {
  const state = object.enemy!;
  if (!shipNearView(flight, object)) {
    delete state.inView;
    return false;
  }
  if (!state.inView) {
    if (enemyEquipmentDefinition(flight.galaxy, state).behaviour.kind !== "stationary") {
      enterView(content, flight, ships, object);
      canonicalPosition(flight, object);
      state.position = { x: object.x, y: object.y };
    }
    state.inView = true;
  }
  return true;
}

/** Settles every ship near the view before a flight's or an arrival's first frame. */
export function meetFirstView(content: GameContent, flight: FlightState): void {
  const ships = flight.objects.filter(
    (object) =>
      object.kind === "enemy" &&
      object.enemy !== undefined &&
      object.hp > 0 &&
      !object.enemy.salvaged &&
      !isExplorationWreck(flight, object),
  );
  for (const ship of ships) {
    meetsView(content, flight, ships, ship);
  }
}

/**
 * Moves a ship that comes near the view while it overlaps a rock, a ship or a zone it must keep
 * out of to the nearest clear position outside the widest view, so Ada never sees it move
 * (gameplay/rules.md "Movement off screen"). It keeps its velocity.
 */
export function enterView(
  content: GameContent,
  flight: FlightState,
  ships: readonly SpaceObject[],
  object: SpaceObject,
): void {
  const world = flightWorldContext(flight);
  const { contactOf, reach } = shipSceneryContact(flight, object);
  const clear = (at: Vec): boolean =>
    !needleChannelContains({ radius: object.radius }, flight, at) &&
    !flight.objects.some((other) => {
      const zone = exclusionZoneRadius(content, other);
      if (zone !== null) {
        return worldDistance(world, other, at) < zone + object.radius;
      }
      return (
        other.hp > 0 &&
        sceneryResolution.kinds.includes(other.kind) &&
        !farScenery(sceneryResolution, world, reach, at, other) &&
        contactOf(
          other,
          at,
          sceneryResolution.frameOf(flight, other),
          sceneryResolution.drawnOf(flight, other),
        ) !== null
      );
    }) &&
    !ships.some(
      (other) =>
        other !== object &&
        other.hp > 0 &&
        other.enemy?.inView &&
        worldDistance(world, other, at) < other.radius + object.radius,
    );
  if (clear(object)) {
    return;
  }
  // It stays near the view, or it would pass through the same zone again and never arrive.
  for (let stride = 1; stride <= STRIDES; stride++) {
    for (let index = 0; index < DIRECTIONS; index++) {
      const angle = (index * Math.PI * 2) / DIRECTIONS;
      const at = {
        x: object.x + Math.cos(angle) * stride * STRIDE,
        y: object.y + Math.sin(angle) * stride * STRIDE,
      };
      if (
        shipNearView(flight, object, at) &&
        !nearView(world, flight.player, reach, at, 0) &&
        clear(at)
      ) {
        object.x = at.x;
        object.y = at.y;
        return;
      }
    }
  }
}
