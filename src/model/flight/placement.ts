/**
 * What every placement in the flight shares: spawning an enemy, canonical objects, footprints and
 * clearance from scenery, exclusion zones and the required world's occupants, the generated chunk
 * record, the spawn rules and the pinned encounter randoms.
 */
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ANDROMEDA_REDACT, CARTWHEEL_CLAIM, NEEDLE_CADENCE } from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import { enemyActorDefinition } from "../../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../../data/enemyActors.ts";
import type { HeavyHullProfile } from "../../data/enemyIdentity.ts";
import type { PlatformWeapon } from "../../data/enemySignatures.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import { enemyWeaponLevel } from "../../data/enemyWeaponLevels.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { createEnemy } from "../ai/index.ts";
import { placementRadius } from "../asteroids.ts";
import { phantomStoodDown } from "../bounty.ts";
import { holdingField } from "../cartwheel/holding/index.ts";
import { cartwheelRequiredSites } from "../cartwheel/sites/index.ts";
import { layoutZoneRadius } from "../exclusionZones.ts";
import {
  liveEnemy,
  persistentObject,
  recordUnloadedPackMember,
  worldPrunePackState,
} from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import type { OreField } from "../oreFields.ts";
import {
  phantomFutureFlagshipGeometry,
  phantomRequiredActors,
} from "../phantom/reservations/index.ts";
import { readRequiredRolePlan } from "../requiredRolePlans.ts";
import { requiredRouteGeometry } from "../requiredRouteGeometry.ts";
import {
  type OptionalWorldFootprint,
  type RequiredWorldOccupants,
  requiredWorldOccupantsPlacementClear,
  requiredWorldPlacementClear,
} from "../requiredWorldReservations.ts";
import type { SpawnRules } from "../spawn/planner/index.ts";
import { spawnRules } from "../spawn/targets/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import {
  canonicalPosition,
  flightEncounterSeed,
  flightWorldContext,
  worldDistance,
} from "../world/index.ts";
import { arrivalPoints, enemyRadiusForFlight } from "./flightShared.ts";
import { reservedDiskSites } from "./reservedDisk.ts";

/**
 * Authored story actors and sites and Phantom's pending and future geometry, which optional
 * placements keep clear of beside the required routes.
 */
export function requiredOccupants(
  content: GameContent,
  flight: FlightState,
): RequiredWorldOccupants {
  const authored =
    flight.galaxy === 2 ||
    flight.galaxy === 3 ||
    (flight.galaxy === 5 && andromedaRelaySites.has(flight)) ||
    flight.galaxy === 6 ||
    (flight.galaxy === 4 && flight.needle)
      ? stationPopulationObjects(flight)
      : [];
  return {
    actors: [
      ...phantomRequiredActors(flight),
      ...phantomFutureFlagshipGeometry(content, flight),
      ...authored.filter(
        (object) =>
          liveEnemy(object) &&
          (flight.galaxy === 4
            ? object.enemy?.packId === "needle:exit" || object.id === NEEDLE_CADENCE.id
            : flight.galaxy === 5
              ? object.id === ANDROMEDA_REDACT.id
              : object.id === CARTWHEEL_CLAIM.id ||
                object.routeId !== undefined ||
                object.enemy?.packId?.startsWith("route:") ||
                object.enemy?.escortOf?.startsWith("route:")),
      ),
    ],
    sites: [
      ...(flight.galaxy === 5 ? [] : authored.filter((object) => object.kind === "destination")),
      ...cartwheelSiteGeometry(flight),
      ...reservedDiskSites(flight),
      ...(andromedaRelaySites.get(flight) ?? []),
    ],
  };
}

export function requiredFootprintClear(
  content: GameContent,
  flight: FlightState,
  footprint: OptionalWorldFootprint,
): boolean {
  const context = { ...flightWorldContext(flight), content, galaxy: flight.galaxy };
  return (
    requiredWorldPlacementClear(context, requiredRouteGeometry(content, flight), footprint) &&
    requiredWorldOccupantsPlacementClear(context, requiredOccupants(content, flight), footprint)
  );
}

function requiredPlacementClear(
  content: GameContent,
  flight: FlightState,
  object: SpaceObject,
): boolean {
  return requiredFootprintClear(content, flight, {
    center: object.orbit ?? object,
    radius: placementRadius(object) + (object.orbit?.radius ?? 0),
  });
}

/**
 * An object's whole reach for clearances: a drawn rock's silhouette radius, else its radius, and
 * a drifting asteroid's covers its path around the orbit center.
 */
export function footprint(object: SpaceObject): Vec & { radius: number } {
  const radius = placementRadius(object);
  return object.orbit
    ? { radius: radius + object.orbit.radius, x: object.orbit.x, y: object.orbit.y }
    : { radius, x: object.x, y: object.y };
}

/** Whether an object's footprint stays more than `clearance` from `point`. */
export function clearOf(
  flight: FlightState,
  clearance: number,
  point: Vec,
  object: SpaceObject,
): boolean {
  const reach = footprint(object);
  return worldDistance(flightWorldContext(flight), reach, point) > clearance + reach.radius;
}

/**
 * Whether an object's whole footprint stays outside every exclusion zone and the arrival clearance of
 * every launch point, so no rock or drift path reaches one.
 */
export function clearOfExclusionZones(
  content: GameContent,
  object: SpaceObject,
  flight: FlightState,
) {
  return (
    requiredPlacementClear(content, flight, object) &&
    flight.objects.every((o) => {
      const radius = layoutZoneRadius(content, o);
      return radius === null || clearOf(flight, radius, o, object);
    }) &&
    arrivalPoints(flight).every((point) =>
      clearOf(flight, content.tuning.exclusionRadius, point, object),
    )
  );
}

export function canonicalObject(flight: FlightState, object: SpaceObject): void {
  canonicalPosition(flight, object);
  if (object.enemy) {
    canonicalPosition(flight, object.enemy.position);
    canonicalPosition(flight, object.enemy.home);
    if (object.enemy.lastSeen) {
      canonicalPosition(flight, object.enemy.lastSeen);
    }
    if (object.enemy.retreat) {
      canonicalPosition(flight, object.enemy.retreat.origin);
    }
  }
}

export function placeStation(site: Vec & { id: string }, flight: FlightState): SpaceObject {
  const station: SpaceObject = {
    hp: 1,
    id: site.id,
    kind: "station",
    radius: ECONOMY.station.radius,
    x: site.x,
    y: site.y,
  };
  flight.objects.push(station);
  // A station's exclusion zone holds no layout object or drift path from chunks generated before it.
  clearLayoutObjects(
    (object) =>
      object === station ||
      object.kind === "destination" ||
      clearOf(flight, ECONOMY.station.exclusionRadius, station, object),
    flight,
  );
  return station;
}

export const planningRequiredWorld = new WeakSet<FlightState>();

export const initializingRequiredChapter = new WeakSet<FlightState>();

export const pinnedEncounterRandoms = new WeakMap<FlightState, () => number>();

export const offeredEncounterRandoms = new WeakMap<FlightState, () => number>();

const ownEncounterRandoms = new WeakMap<FlightState, () => number>();

/** A flight's encounter source: pinned, else offered, else a stream of its own. */
export function encounterRandom(flight: FlightState): () => number {
  const chosen = pinnedEncounterRandoms.get(flight) ?? offeredEncounterRandoms.get(flight);
  if (chosen) {
    return chosen;
  }
  let random = ownEncounterRandoms.get(flight);
  if (!random) {
    random = randomStream(flightEncounterSeed(flight), "ambient-encounters");
    ownEncounterRandoms.set(flight, random);
  }
  return random;
}

const clearedGalaxies = new WeakSet<FlightState>();

/** Tells spawning whether the flight's galaxy is cleared: its story is complete. */
export function noteGalaxyCleared(cleared: boolean, flight: FlightState): void {
  if (cleared) {
    clearedGalaxies.add(flight);
  } else {
    clearedGalaxies.delete(flight);
  }
}

const ambientRules = new Map<string, SpawnRules>();

/**
 * The spawn rules for a flight's galaxy and world: the target catalog, with capitals in every
 * cleared galaxy and no enemy groups once Phantom's flagship is salvaged.
 */
export function flightSpawnRules(flight: FlightState): SpawnRules {
  const { worldSide } = flightWorldContext(flight);
  const quiet = phantomStoodDown(flight);
  const cleared = clearedGalaxies.has(flight);
  const key = `${flight.galaxy}:${worldSide}:${quiet}:${cleared}`;
  return getOrInsertComputed(
    key,
    () => {
      const catalog = spawnRules(flight.galaxy, worldSide, cleared);
      return quiet
        ? { ...catalog, bands: catalog.bands.map((band) => ({ ...band, enemies: [] })) }
        : catalog;
    },
    ambientRules,
  );
}

/** A required actor's footprint: an enemy's spacing radius, else its placement radius. */
export function actorFootprint(flight: FlightState, actor: SpaceObject): number {
  return actor.enemy
    ? spacingRadius(ROUTE_POSITION[flight.galaxy], actor.enemy)
    : placementRadius(actor);
}

export const claimedOreFields = new WeakMap<FlightState, string>();

/** Whether an ore field keeps its clearance of stations, the hub and jump arrivals, so it loads. */
export function oreFieldClear(field: Vec, flight: FlightState): boolean {
  const reach = ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2;
  const hub = cartwheelHub(flight);
  return !(
    worldStationsNear(flightStationContext(flight), ECONOMY, flight.galaxy, reach, field).length ||
    (hub && worldDistance(flightWorldContext(flight), hub, field) < reach) ||
    (flight.arrivals ?? []).some(
      (arrival) => worldDistance(flightWorldContext(flight), arrival, field) < reach,
    )
  );
}

export const andromedaRelaySites = new WeakMap<FlightState, readonly SpaceObject[]>();

/** A new enemy with its galaxy's archetype changes, hit points and hardpoints. */
export function spawnEnemy(
  content: GameContent,
  flight: FlightState,
  archetype: EnemyActorKind,
  id: string,
  point: Vec,
  packId: string | null = null,
  phase = 0,
  escortOf: string | null = null,
  hullProfile?: HeavyHullProfile,
  platformWeapon?: PlatformWeapon,
): SpaceObject {
  const weaponLevel = enemyWeaponLevel(flight.galaxy);
  const definition = enemyActorDefinition(
    flight.galaxy,
    archetype,
    id,
    weaponLevel,
    hullProfile,
    platformWeapon,
  );
  const enemy = createEnemy(
    definition,
    {
      archetype,
      escortOf,
      ...(hullProfile === undefined ? {} : { hullProfile }),
      id,
      packId,
      phase,
      ...(platformWeapon === undefined ? {} : { platformWeapon }),
      weaponLevel,
    },
    point,
  );
  return {
    ...point,
    enemy,
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: enemyRadiusForFlight(
      flight,
      enemy,
      content.tuning.flight.shipRadius * definition.sizeRatio,
    ),
  };
}

/** Layout clearance changes the roster without recording a combat casualty. */
export function clearLayoutObjects(
  keep: (object: SpaceObject) => boolean,
  flight: FlightState,
): void {
  flight.objects = flight.objects.filter((object) => {
    if (keep(object) || persistentObject(object)) {
      return true;
    }
    recordUnloadedPackMember(object, flight);
    return false;
  });
  worldPrunePackState(flightWorldContext(flight), flight);
}

/** The hub, placed or planned, in Cartwheel. */
function cartwheelHub(flight: FlightState): SpaceObject | undefined {
  if (flight.galaxy !== 2) {
    return undefined;
  }
  return (
    readRequiredRolePlan(flight, CARTWHEEL_STORY_SHIPS.station)?.site ??
    stationPopulationObjects(flight).find(
      (object) => object.kind === "destination" && object.id === CARTWHEEL_STORY_SHIPS.station,
    )
  );
}

const holdingSites = (flight: FlightState, hub: Vec) =>
  cartwheelRequiredSites(flightWorldContext(flight), hub, ["miner", "visitors"]);

/** Future held buoy sites reserve geometry without adding actors, markers or population. */
function cartwheelSiteGeometry(flight: FlightState): readonly SpaceObject[] {
  const hub = cartwheelHub(flight);
  return hub ? holdingSites(flight, hub).map((site) => ({ ...hub, ...site })) : [];
}

/** The ore rocks round Cartwheel's two holding points, once the hub has its site. */
export function holdingFields(flight: FlightState): readonly OreField[] {
  const hub = cartwheelHub(flight);
  return hub
    ? holdingSites(flight, hub).map((site) => holdingField(flight.layoutSeed ?? flight.seed, site))
    : [];
}
