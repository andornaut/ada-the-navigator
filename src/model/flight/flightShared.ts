/**
 * What every part of the flight step shares: scenery drawing frames and silhouettes, the scenery
 * and hit resolution and projectile step built on them, Ada's arrivals, the combat record, the
 * required world's pending population, and shield damage.
 */
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { ENEMY_PERCEPTION } from "../../data/ranges.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import type { EnemyState } from "../ai/index.ts";
import { ASTEROID_SHAPES, scenerySilhouette, type Silhouette } from "../asteroids.ts";
import { partsReach, worldParts } from "../convex.ts";
import { DEBRIS_DRAWN_REACH, debrisSilhouette } from "../debrisBody.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { readPendingPhantomEncounter } from "../phantom/pending/index.ts";
import { requiredPlanActors } from "../requiredEncounterPlans.ts";
import {
  requiredWorldOccupantsPopulation,
  type RequiredWorldReservation,
} from "../requiredWorldReservations.ts";
import { SceneryFrames } from "../sceneryFrames.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightAudio } from "./flightAudio.ts";
import { createHitResolution } from "./hitResolution.ts";
import { arrivalGraceActive as adaProtected } from "./lifecycle.ts";
import { createProjectileStep } from "./projectileStep.ts";
import { bounceShips as bounceAdaShips } from "./shipContact.ts";

// Whether the current step runs under reduced motion, which holds every rock on frame 0.
export const reducedMotions = new WeakMap<FlightState, boolean>();

/**
 * The silhouette a scenery object is drawn with in this flight: traveling debris's piece in its
 * galaxy, else a rock's; null for a circle obstacle.
 */
export function drawnOf(flight: FlightState, object: SpaceObject): Silhouette | null {
  return debrisSilhouette(flight.galaxy, object) ?? scenerySilhouette(object);
}

/**
 * The frame a scenery object shows and collides with now: traveling debris's tumble frame, a
 * rock's spin frame, or 0 when it is still.
 */
const sceneryFrames = new SceneryFrames();

export function frameOf(flight: FlightState, object: SpaceObject): number {
  return sceneryFrames.frame(flight, reducedMotions.get(flight) ?? false, object);
}

/** The widest screen reach `drawnOf` can return. */
const DRAWN_REACH = Math.max(
  DEBRIS_DRAWN_REACH,
  ...[...ASTEROID_SHAPES.values()].map(({ silhouette }) => silhouette.reach),
);

export const projectileScenery = { drawnOf, drawnReach: DRAWN_REACH, frameOf };

/** Whether a point lies inside an existing friendly protected place. */
export function pendingRequiredRoutes(flight: FlightState): readonly RequiredWorldReservation[] {
  return Object.values(flight.requiredPlans ?? {}).flatMap((plan) =>
    requiredPlanActors(plan).map((guard) => ({ guard, site: plan.site })),
  );
}

/** Optional capacity counts canonical pending hulls once without treating home proxies as actors. */
export function requiredPopulation(flight: FlightState): readonly SpaceObject[] {
  return requiredWorldOccupantsPopulation(flight, [
    ...pendingRequiredRoutes(flight).map(({ guard }) => guard),
    ...(readPendingPhantomEncounter(flight)?.actors ?? []),
  ]);
}

export const SCENERY = ["rock", "debris"];

export const sceneryResolution = { ...projectileScenery, kinds: SCENERY };

export const bounceShips = bounceAdaShips.bind(undefined, sceneryResolution);

export const { blast, strike } = createHitResolution(sceneryResolution);

export function combat(flight: FlightState) {
  return (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
}

export function enemyRadiusForFlight(
  flight: FlightState,
  enemy: EnemyState,
  radius: number,
): number {
  if (enemy.archetype !== "hostileStation" || flight.galaxy === 2) {
    return radius;
  }
  const body = enemyPhysicalBody(ROUTE_POSITION[flight.galaxy], enemy);
  return body ? Math.max(radius, partsReach(worldParts(body))) : radius;
}

/** Canonical scenery and arrivals for read-only guard planning and explicit formation admission. */
export function questGuardPlacementContext(content: GameContent, flight: FlightState) {
  return {
    arrivals: arrivalPoints(flight),
    content,
    drawnOf: (object: SpaceObject) => drawnOf(flight, object),
    flight,
    frameOf: (object: SpaceObject) => frameOf(flight, object),
  };
}

/** Flight starts and Travel arrivals, which encounters keep clear of. */
export function arrivalPoints(flight: FlightState): Vec[] {
  return [FLIGHT_START, ...(flight.arrivals ?? [])];
}

export const FLIGHT_START: Vec = { x: 0, y: 0 };

/** Removes `amount` HP from Ada's shield unless she is protected (adaProtected). */
export function damage(amount: number, flight: FlightState): void {
  if (adaProtected(flight)) {
    return;
  }
  const shield = flight.shield;
  flight.shield = Math.max(0, shield - amount);
  if (flight.shield < shield) {
    flightAudio(flight).ordinaryDamage = true;
  }
  flight.sinceDamage = 0;
}

/**
 * Loaded enemies not engaged with Ada and beyond every enemy's perception, outside the view and
 * out of reach of Ada's weapons, step at 10 Hz: once per OFFSCREEN_STEP_SECONDS of flight time, at a phase their id
 * staggers, each step covering that interval. They cannot see Ada, so they fire nothing, and
 * their motion still moves in collision substeps of at most 4 world units, so nothing tunnels.
 * Within this distance every enemy steps each slice. The schedule reads only flight time, so a
 * saved flight continues exactly.
 */
export const OFFSCREEN_STEP_DISTANCE = ENEMY_PERCEPTION;

export const OFFSCREEN_STEP_SECONDS = 0.1;

export const shots = createProjectileStep({ blast, damage, scenery: sceneryResolution, strike });
