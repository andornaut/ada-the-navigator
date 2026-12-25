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
import {
  canonicalPosition,
  flightWorldContext,
  worldDelta,
  worldDistance,
} from "../world/index.ts";
import { isExplorationWreck } from "./destruction.ts";
import { sceneryResolution } from "./flightShared.ts";
import { farScenery, type SceneryContactOf } from "./sceneryResolution.ts";

/** World units between the distances a ship tries for a clear position, and how many it tries. */
const STRIDE = 16;
const STRIDES = 80;
/** The directions it tries at each distance. */
const DIRECTIONS = 16;
/** The most outline contacts it computes for them; past these it judges rocks by their circles. */
const OUTLINE_CONTACTS = 60;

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
export const shipNearView = (flight: FlightState, object: SpaceObject, at: Vec = object): boolean =>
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

/** Whether a ship at its position overlaps a rock, a ship near the view or a zone it keeps out of. */
function overlaps(
  content: GameContent,
  flight: FlightState,
  ships: readonly SpaceObject[],
  object: SpaceObject,
): boolean {
  const world = flightWorldContext(flight);
  const { contactOf, reach } = shipSceneryContact(flight, object);
  return (
    needleChannelContains({ radius: object.radius }, flight, object) ||
    flight.objects.some((other) => {
      const zone = exclusionZoneRadius(content, other);
      if (zone !== null) {
        return worldDistance(world, other, object) < zone + object.radius;
      }
      return (
        other.hp > 0 &&
        sceneryResolution.kinds.includes(other.kind) &&
        !farScenery(sceneryResolution, world, reach, object, other) &&
        contactOf(
          other,
          object,
          sceneryResolution.frameOf(flight, other),
          sceneryResolution.drawnOf(flight, other),
        ) !== null
      );
    }) ||
    ships.some((other) => {
      const apart = other.radius + object.radius;
      return peerNearView(object, other) && worldDistance(world, other, object) < apart;
    })
  );
}

const peerNearView = (object: SpaceObject, other: SpaceObject): boolean =>
  other !== object && other.hp > 0 && other.enemy?.inView === true;

/**
 * Moves a ship that comes near the view while it overlaps a rock, a ship or a zone it must keep
 * out of to the nearest clear position outside the widest view, so Ada never sees it move
 * (gameplay/rules.md "Movement off screen"). It keeps its velocity. The search compares
 * circles first and outlines only where circles overlap, so its hundreds of positions cost little.
 */
export function enterView(
  content: GameContent,
  flight: FlightState,
  ships: readonly SpaceObject[],
  object: SpaceObject,
): void {
  if (!overlaps(content, flight, ships, object)) {
    return;
  }
  const world = flightWorldContext(flight);
  const { contactOf, reach } = shipSceneryContact(flight, object);
  // Circles around the ship's position: in world units for zones and ships, on the screen for
  // rocks, whose outlines are drawn there. A world circle reaches sqrt(2) as far on the screen.
  const zones: { r: number; x: number; y: number }[] = [];
  const rocks: { r: number; rock: SpaceObject; x: number; y: number }[] = [];
  const furthest = STRIDE * STRIDES;
  const hull = enemyHull(object.enemy!, ROUTE_POSITION[flight.galaxy]) ? reach : reach * Math.SQRT2;
  const addZone = (radius: number, other: SpaceObject) => {
    const { x, y } = worldDelta(world, object, other);
    const r = radius + object.radius;
    if (Math.hypot(x, y) < furthest + r) {
      zones.push({ r, x, y });
    }
  };
  for (const other of flight.objects) {
    const zone = exclusionZoneRadius(content, other);
    if (zone !== null) {
      addZone(zone, other);
    } else if (other.hp > 0 && sceneryResolution.kinds.includes(other.kind)) {
      const { x, y } = worldDelta(world, object, other);
      const drawn = sceneryResolution.drawnOf(flight, other);
      const r = hull + (drawn?.reach ?? other.radius * Math.SQRT2);
      if (Math.hypot(x, y) < furthest + r * Math.SQRT2) {
        rocks.push({ r, rock: other, x: x - y, y: (x + y) / 2 });
      }
    }
  }
  for (const other of ships) {
    if (peerNearView(object, other)) {
      addZone(other.radius, other);
    }
  }
  const inside = (circle: (typeof zones)[number], share: number, x: number, y: number): boolean =>
    (circle.x - x) ** 2 + (circle.y - y) ** 2 < (circle.r * share) ** 2;
  let contacts = 0;
  /** Whether a rock is in the way at `at`, which projects to `x`, `y` from the ship's position. */
  const blocked = (at: Vec, x: number, y: number): boolean => {
    // Circles that overlap this deeply hold outlines that nearly always meet.
    const share = contacts < OUTLINE_CONTACTS ? 0.5 : 1;
    return (
      rocks.some((circle) => inside(circle, share, x, y)) ||
      (share < 1 &&
        rocks.some(
          (circle) =>
            inside(circle, 1, x, y) &&
            (++contacts,
            contactOf(
              circle.rock,
              at,
              sceneryResolution.frameOf(flight, circle.rock),
              sceneryResolution.drawnOf(flight, circle.rock),
            ) !== null),
        ))
    );
  };
  // It stays near the view, or it would pass through the same zone again and never arrive.
  for (let stride = 1; stride <= STRIDES; stride++) {
    for (let index = 0; index < DIRECTIONS; index++) {
      const angle = (index * Math.PI * 2) / DIRECTIONS;
      const x = Math.cos(angle) * stride * STRIDE;
      const y = Math.sin(angle) * stride * STRIDE;
      const at = { x: object.x + x, y: object.y + y };
      if (
        shipNearView(flight, object, at) &&
        !nearView(world, flight.player, reach, at, 0) &&
        !zones.some((circle) => inside(circle, 1, x, y)) &&
        !blocked(at, x - y, (x + y) / 2) &&
        !needleChannelContains({ radius: object.radius }, flight, at)
      ) {
        object.x = at.x;
        object.y = at.y;
        return;
      }
    }
  }
}
