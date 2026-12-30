/**
 * What every part of the flight step shares: scenery drawing frames and silhouettes, the scenery
 * and hit resolution and projectile step built on them, Ada's arrivals, the combat record, the
 * required world's pending population, and shield damage.
 */
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import type { EnemyState } from "../ai/index.ts";
import { drawnSilhouette, scenerySilhouette, type Silhouette } from "../asteroids.ts";
import { partsReach, worldParts } from "../convex.ts";
import { debrisSilhouette } from "../debrisBody.ts";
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
 * The silhouette ships meet of a scenery object in this flight: traveling debris's piece in its
 * galaxy, else a rock's stone; null for a circle obstacle.
 */
export function drawnOf(flight: FlightState, object: SpaceObject): Silhouette | null {
  return debrisSilhouette(flight, object) ?? scenerySilhouette(object);
}

/** The silhouette shots meet: as `drawnOf`, with the crystals that stick out of an ore-field rock. */
export function shotOutlineOf(flight: FlightState, object: SpaceObject): Silhouette | null {
  return debrisSilhouette(flight, object) ?? drawnSilhouette(object);
}

/**
 * The frame a scenery object shows and collides with now: traveling debris's tumble frame, a
 * rock's spin frame, or 0 when it is still.
 */
const sceneryFrames = new SceneryFrames();

export function frameOf(flight: FlightState, object: SpaceObject): number {
  return sceneryFrames.frame(flight, reducedMotions.get(flight) ?? false, object);
}

export const solidScenery = { drawnOf, frameOf };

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

export const sceneryResolution = { ...solidScenery, kinds: SCENERY };
/** Scenery as shots, beams and blasts meet it. */
export const shotScenery = { drawnOf: shotOutlineOf, frameOf, kinds: SCENERY };

export const bounceShips = bounceAdaShips.bind(undefined, sceneryResolution);

export const { blast, strike } = createHitResolution(shotScenery);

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

/** The same for a story boss, which arrival calm never keeps away (gameplay/rules.md "Ranges"). */
export const bossPlacementContext = (content: GameContent, flight: FlightState) => ({
  ...questGuardPlacementContext(content, flight),
  arrivals: [],
});

/** The origin, and the stations Ada started or arrived by Travel at, which encounters keep clear of. */
export function arrivalPoints(flight: FlightState): Vec[] {
  return [FLIGHT_START, ...(flight.arrivals ?? [])];
}

/** The origin: a first flight's start, which every layout is measured from. */
export const FLIGHT_START: Vec = { x: 0, y: 0 };

/**
 * Removes `amount` HP from Ada's shield unless she is protected (adaProtected). `sound` names the
 * audio receipt of a shield that fell: a bump's own cue stands for its damage.
 */
export function damage(
  amount: number,
  flight: FlightState,
  sound: "collisionDamage" | "ordinaryDamage" = "ordinaryDamage",
): void {
  if (adaProtected(flight)) {
    return;
  }
  const shield = flight.shield;
  flight.shield = Math.max(0, shield - amount);
  if (flight.shield < shield) {
    flightAudio(flight)[sound] = true;
  }
  flight.sinceDamage = 0;
}

/**
 * Loaded enemies not engaged with Ada and beyond the galaxy's enemy perception (enemyPerception),
 * outside the view and out of reach of Ada's weapons, step at 10 Hz: once per this many seconds of
 * flight time, at a phase their id staggers, each step covering that interval. They cannot see Ada,
 * so they fire nothing, and their motion still moves in collision substeps of at most 4 world
 * units, so nothing tunnels. Within that distance every enemy steps each slice. The schedule reads
 * only flight time, so a saved flight continues exactly.
 */
export const OFFSCREEN_STEP_SECONDS = 0.1;

export const shots = createProjectileStep({ blast, damage, scenery: shotScenery, strike });
