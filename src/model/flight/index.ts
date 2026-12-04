import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ANDROMEDA_PLACES } from "../../data/andromeda.ts";
import { ASTEROID_ART } from "../../data/asteroidCatalog.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { ASTEROID_FIELDS, CHUNK_CATALOG } from "../../data/chunkCatalog.ts";
import { SHIP_IMPACT_DAMAGE, SHIP_IMPACT_SECONDS } from "../../data/collisionDamage.ts";
import { ECONOMY } from "../../data/economy.ts";
import { enemyActorDefinition } from "../../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../../data/enemyActors.ts";
import {
  ENEMY_AIM,
  type EnemyArchetype,
  enemyCatalog,
  enemyOnly,
  enemyWeaponReach,
  FRIGATE_ESCORT_COUNT,
} from "../../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../../data/enemyDimensions.ts";
import {
  type HeavyHullProfile,
  ordinaryHeavy,
  retaliatorVariant,
} from "../../data/enemyIdentity.ts";
import { ENEMY_AVOIDANCE, ENEMY_KEEP_MOVING, MINING_HULLS } from "../../data/enemyNavigation.ts";
import { drawPlatformWeapon, type PlatformWeapon } from "../../data/enemySignatures.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import { enemyWeaponLevel } from "../../data/enemyWeaponLevels.ts";
import { byPosition, ROUTE_POSITION } from "../../data/galaxies.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { HOLODISKS } from "../../data/holodisks.ts";
import { LANDMARK_TUNING } from "../../data/jobs.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_TUNING } from "../../data/phantom.ts";
import {
  ENEMY_PERCEPTION,
  PACK_ALERT_RADIUS,
  RESPAWN_RADIUS,
  SIGHT_CHECK_SECONDS,
  SIMULATION_RADIUS,
  SUMMONS_RELEASE_DISTANCE,
  SUMMONS_RELEASE_SECONDS,
} from "../../data/ranges.ts";
import { SCREEN } from "../../data/screen.ts";
import { SIMULATION_STEP_SECONDS } from "../../data/simulation.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import { TARGET_MARKER_RANGE } from "../../data/targetMarkers.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { BEAM, weaponAt } from "../../data/weaponCatalog.ts";
import {
  averageVelocity,
  circlingSide,
  createEnemy,
  type EnemyAttackOpportunity,
  enemyDefeated,
  enemyIntegrity,
  type EnemyState,
  type StationGuardAnchor,
  stepEnemy,
  viewExtent,
} from "../ai/index.ts";
import { worldNavigationQuery } from "../ai/worldNavigation/index.ts";
import {
  ASTEROID_SHAPES,
  bounce,
  placementRadius,
  scenerySilhouette,
  type Silhouette,
  worldSceneryBodyContact,
  worldSceneryContact,
} from "../asteroids.ts";
import {
  CARTWHEEL_MINING_PATROL,
  type CartwheelMiningPatrolPlan,
  type CartwheelMiningRockPath,
  cartwheelPatrolAdmits,
  cartwheelPatrolRockPaths,
  planCartwheelMiningPatrol,
  warnCartwheelPatrol,
} from "../cartwheel/patrol/index.ts";
import { planChunkCaches } from "../chunkCaches.ts";
import { onScreen } from "../conversations.ts";
import { worldFlowAt } from "../currents.ts";
import {
  hammerAllowsMount,
  mantaEscortCommand,
  mantaEscortMayFire,
} from "../earlyEncounterPatterns.ts";
import {
  EARLY_LANCE_MOUNT,
  earlyEncounterCueDue,
  earlyEncounterKind,
} from "../earlyEncounterRuntime.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import {
  type ProceduralPoi,
  type ProceduralPoiOpportunityEligibility,
  proceduralPoisNear,
} from "../proceduralPois.ts";
export { rollEncounter } from "../encounterRoll.ts";
import { courierSpawnExclusions } from "../andromeda/courierAmbush/index.ts";
import { settlementsNear } from "../andromeda/places/index.ts";
import { selectCartwheelClaimField } from "../cartwheel/claim/index.ts";
import { cartwheelRequiredSites } from "../cartwheel/sites/index.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import {
  createFrigateEscorts,
  FRIGATE_ESCORT_ROLE,
  frigateEscortStation,
  requiredFrigateEscortId,
} from "../frigateEscorts.ts";
import {
  ambientPackId,
  beginFlightStep,
  encounterOf,
  escortPackId,
  liveEnemy,
  packMemberId,
  persistentObject,
  recordUnloadedPackMember,
  worldActivateFlightRegion,
  worldActivateRouteEncounter,
  worldPrunePackState,
  worldRecordObjectRemoval,
  worldRetainedPackMembers,
  worldSyncFlightRegion,
} from "../geography.ts";
import { guardApproach } from "../guardApproach.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import {
  hostileStationContext,
  materializeHostileStation,
  type PlannedHostileStation,
  type StationMaterialization,
} from "../hostileStations/placement/index.ts";
import { queueHostileStationReward } from "../hostileStations/reward/index.ts";
import type { NeedleCadencePlacement } from "../needle/routePlan/index.ts";
import { activePhantomSong, phantomSongSpeed, stepPhantomAllies } from "../phantom/allies/index.ts";
import { readPendingPhantomEncounter } from "../phantom/pending/index.ts";
import {
  nextPhantomBatchReserved,
  phantomFutureFlagshipGeometry,
  phantomRequiredActors,
} from "../phantom/reservations/index.ts";
import {
  questGuardAnchor,
  questGuardFormationReach,
  questGuardHomePorts,
} from "../questGuardPlacement.ts";
import {
  requiredPlanActors,
  storeRequiredPlan,
  takeRequiredPlan,
} from "../requiredEncounterPlans.ts";
import {
  readRequiredRolePlan,
  storeRequiredRolePlan,
  takeRequiredRolePlan,
} from "../requiredRolePlans.ts";
import { requiredRouteGeometry } from "../requiredRouteGeometry.ts";
import {
  type OptionalWorldFootprint,
  type RequiredWorldOccupants,
  requiredWorldOccupantsPlacementClear,
  requiredWorldOccupantsPopulation,
  requiredWorldPlacementClear,
  requiredWorldPopulation,
  type RequiredWorldReservation,
} from "../requiredWorldReservations.ts";
import { retaliatorAsteroidQuery } from "../retaliatorAsteroids.ts";
import { rockPassing, updateRockPassage } from "../rockPassage.ts";
import { MOVING_ROCK_PREFIX } from "../rockRicochet.ts";
import { routeGuardEvidence } from "../routeGuardEvidence.ts";
import { discoveryStardustId } from "../stardustPlacement.ts";
import {
  stationFormationClear,
  type StationPlacementContext,
} from "../stations/formation/index.ts";
import { impactFamily } from "../weaponImpacts.ts";
import {
  canonicalPosition,
  flightEncounterSeed,
  flightWorldContext,
  periodicWorldGrid,
  segmentDistance,
  worldCell,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  worldCellOrigin,
  worldCellsNear,
  worldDelta,
  worldDistance,
  type WorldGrid,
  worldPoint,
  wrapPoint,
} from "../world/index.ts";
import { touchesAda } from "./adaContactQueries.ts";
import { sceneryEntry } from "./beamContact.ts";
import { crossbowAttack, crossbowFrame } from "./crossbow.ts";
import { inBattle, inDanger } from "./danger.ts";
import { ensureDebrisRivers, moveDebris } from "./debrisMotion.ts";
import {
  DESTINATION_SEARCH_REACH,
  destinationCandidates,
  destinationClear,
  ensureDestination as ensureFlightDestination,
  ensureDestinationAt as ensureFlightDestinationAt,
  isHeld,
  placeDestinationAhead as placeFlightDestinationAhead,
  storyPlaceSpaced,
} from "./destinationPlacement.ts";
import { destroyEnemy, isExplorationWreck, stepWrecks, wreckId } from "./destruction.ts";
import {
  chargeEnemyBeam,
  rememberEarlyLance,
  restoreEarlyLance,
  stepEnemyBeams,
} from "./enemyBeams.ts";
import { movementSpeedFraction, shipSpeedFraction, towing } from "./handling.ts";
import { createHitResolution, hit } from "./hitResolution.ts";
import {
  ensureHuntingPacks as ensureFlightHuntingPacks,
  placeHuntingPack as placeFlightHuntingPack,
} from "./huntingPacks.ts";
import { ageFlashes } from "./impactFeedback.ts";
import {
  arrivalGraceActive as adaProtected,
  beginArrivalGrace,
  createUnpopulatedFlight,
  type Loadout,
} from "./lifecycle.ts";
import { planMantaEscorts } from "./mantaEscorts.ts";
import { minerInput } from "./minerPatrol.ts";
import { layMine, stepMines } from "./mines.ts";
import { stepPickup } from "./pickups.ts";
import { flightChunkKey, type FreshTravel, movePilot } from "./pilotMovement.ts";
import { fireBeam } from "./playerBeam.ts";
import { createProjectileStep } from "./projectileStep.ts";
import { recordRingEmission, stepRingEmissions } from "./ringEmissions.ts";
import { capital, enemySpacing, placeGuards } from "./routeGuardPlacement.ts";
import {
  guardPack,
  routeBlocked,
  type RouteGuardPlanResult,
  routeGuardPlanResult,
} from "./routeGuards.ts";
import { resolveScenery, sceneryBlocksFlightSegment } from "./sceneryResolution.ts";
import {
  adaContact,
  adaSceneryContact,
  bounceShips as bounceAdaShips,
  bumpAda,
  settleAda,
} from "./shipContact.ts";
import { firePlayerWeapon, releaseFriendlyVolley, releasePendingPellets } from "./weaponRelease.ts";
import {
  planSounderFormation,
  protectedWhirlpoolDiskSites,
  reserveWhirlpoolDiskSite,
  restoreWhirlpoolSounder as restoreSounder,
} from "./whirlpoolSounder.ts";

export { activateRouteEncounter, syncFlightRegion } from "../geography.ts";
import { partsReach, worldParts } from "../convex.ts";
import { debrisSilhouette } from "../debrisBody.ts";
import { enemyHull, enemyPhysicalBody } from "../enemyBody.ts";
import { planEnemyProjectile } from "../enemyProjectiles.ts";
import { landmarkSites } from "../landmarks.ts";
import {
  clearNeedleEnemies,
  ensureNeedleDebris,
  needleChannelContains,
} from "../needle/contact/index.ts";
import { activeNeedleCourses } from "../needle/index.ts";
import {
  ORE_FIELD_CLEAR_RADIUS,
  ORE_FIELD_ROLE,
  type OreField,
  worldOreFieldsNear,
} from "../oreFields.ts";
import { stardustPickupReach } from "../pickupBody.ts";
import { SceneryFrames } from "../sceneryFrames.ts";
import { rechargeShield } from "../shieldRecharge.ts";
import { direction, turnToward } from "../shipPhysics.ts";
import {
  worldFitsEncounter,
  worldRegionalEngagementAdmissions,
  worldSpawnerStage,
} from "../spawn/encounters/index.ts";
import {
  type ExclusionZone,
  planRegion,
  SpawnMemo,
  type SpawnPlacement,
  type SpawnRules,
} from "../spawn/planner/index.ts";
import {
  chunkSpawnReach,
  spawnGatherReach,
  spawnMargin,
  spawnRules,
  worldSpawnExclusions,
  worldSpawnSites,
} from "../spawn/targets/index.ts";
import { flightStationContext, worldStationById, worldStationsNear } from "../stations/index.ts";
import type {
  FlightEvent,
  FlightInput,
  FlightState,
  GalaxyProgress,
  RequiredRoleEncounterPlan,
  Shot,
  SpaceObject,
  Vec,
} from "../types.ts";
import { leveledValue, shipTuning } from "../upgrades.ts";
import { markVisited, visitedChunk } from "../visited.ts";

export { wreckId };
export type { EnemyBeam } from "../enemyBeamState.ts";
export { explorationWreckId, explorationWreckSite } from "../explorationWrecks.ts";
export { pickupTouched } from "./adaContactQueries.ts";
export { dockFlight, undockFlight } from "./berth.ts";
export { recoverExplorationWreck, salvage, salvageTarget } from "./destruction.ts";
export { activeEnemyBeams } from "./enemyBeams.ts";
export {
  arrivalGraceActive,
  beginArrivalGrace,
  createUnpopulatedFlight,
  type Loadout,
} from "./lifecycle.ts";
export { carryPickup } from "./pickups.ts";
export { activeRingEmissions, type RingEmission } from "./ringEmissions.ts";
export { BUMP_DAMAGE } from "./shipContact.ts";
export { routeBlocked, type RouteGuardPlanResult, routeGuardPlanResult };
export { retireLegacyWhirlpoolDiskGuard, whirlpoolSounderActor } from "./whirlpoolSounder.ts";
export { reserveWhirlpoolDiskSite };
export { inBattle, inDanger, movementSpeedFraction, shipSpeedFraction, towing };
export {
  activeBeamFlashes,
  activeBlastFlashes,
  activeProjectileImpacts,
  activeWeaponImpacts,
  type BeamFlash,
  BLAST_FLASH_SECONDS,
  type BlastFlash,
  drawnBeamFlash,
  type ProjectileImpact,
} from "./impactFeedback.ts";

const length = (v: Vec) => Math.hypot(v.x, v.y);
/**
 * Ada's velocity averaged for enemy aim per flight (ENEMY_AIM.velocitySeconds). It is transient
 * like the movement heading: a restored or new flight starts it at her current velocity.
 */
const aimVelocities = new WeakMap<FlightState, Vec>();
/** Ada's averaged velocity for enemy aim after `dt` more seconds at her current velocity. */
function averageAimVelocity(dt: number, flight: FlightState): Vec {
  const next = averageVelocity(dt, aimVelocities.get(flight) ?? flight.velocity, flight.velocity);
  aimVelocities.set(flight, next);
  return next;
}
// Whether the current step runs under reduced motion, which holds every rock on frame 0.
const reducedMotions = new WeakMap<FlightState, boolean>();
/**
 * The silhouette a scenery object is drawn with in this flight: traveling debris's piece in its
 * galaxy, else a rock's; null for a circle obstacle.
 */
function drawnOf(flight: FlightState, object: SpaceObject): Silhouette | null {
  return debrisSilhouette(flight.galaxy, object) ?? scenerySilhouette(object);
}
/**
 * The frame a scenery object shows and collides with now: traveling debris's tumble frame, a
 * rock's spin frame, or 0 when it is still.
 */
const sceneryFrames = new SceneryFrames();
function frameOf(flight: FlightState, object: SpaceObject): number {
  return sceneryFrames.frame(flight, reducedMotions.get(flight) ?? false, object);
}
const projectileScenery = { drawnOf, frameOf };
const debrisMotion = { ...projectileScenery, bumpAda };

/** Whether a point lies inside an existing friendly protected place. */
function pendingRequiredRoutes(flight: FlightState): readonly RequiredWorldReservation[] {
  return Object.values(flight.requiredPlans ?? {}).flatMap((plan) =>
    requiredPlanActors(plan).map((guard) => ({ guard, site: plan.site })),
  );
}

/** Optional capacity counts canonical pending hulls once without treating home proxies as actors. */
function requiredPopulation(flight: FlightState): readonly SpaceObject[] {
  return requiredWorldOccupantsPopulation(flight, [
    ...pendingRequiredRoutes(flight).map(({ guard }) => guard),
    ...(readPendingPhantomEncounter(flight)?.actors ?? []),
  ]);
}

/**
 * Authored story actors and sites and Phantom's pending and future geometry, which optional
 * placements keep clear of beside the required routes.
 */
function requiredOccupants(content: GameContent, flight: FlightState): RequiredWorldOccupants {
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
      ...protectedWhirlpoolDiskSites(flight),
      ...(andromedaRelaySites.get(flight) ?? []),
    ],
  };
}

function requiredFootprintClear(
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
function footprint(object: SpaceObject): Vec & { radius: number } {
  const radius = placementRadius(object);
  return object.orbit
    ? { radius: radius + object.orbit.radius, x: object.orbit.x, y: object.orbit.y }
    : { radius, x: object.x, y: object.y };
}
/** Whether an object's footprint stays more than `clearance` from `point`. */
function clearOf(flight: FlightState, clearance: number, point: Vec, object: SpaceObject): boolean {
  const reach = footprint(object);
  return worldDistance(flightWorldContext(flight), reach, point) > clearance + reach.radius;
}
/**
 * Whether an object's whole footprint stays outside every exclusion zone and the arrival clearance of
 * every launch point, so no rock or drift path reaches one.
 */
function clearOfExclusionZones(content: GameContent, object: SpaceObject, flight: FlightState) {
  return (
    requiredPlacementClear(content, flight, object) &&
    flight.objects.every((o) => {
      const radius = exclusionZoneRadius(content, o);
      return radius === null || clearOf(flight, radius, o, object);
    }) &&
    arrivalPoints(flight).every((point) =>
      clearOf(flight, content.tuning.exclusionRadius, point, object),
    )
  );
}
/**
 * Whether an object's footprint keeps clear of every landmark's charting range, so chunk
 * generation leaves the space around landmarks open (gameplay/quests.md "Landmarks").
 */
function clearOfLandmarks(object: SpaceObject, flight: FlightState): boolean {
  return landmarkSites(flight.galaxy).every((site) =>
    clearOf(flight, LANDMARK_TUNING.chart, site, object),
  );
}
const SCENERY = ["rock", "debris"];
const sceneryResolution = { ...projectileScenery, kinds: SCENERY };
export const bounceShips = bounceAdaShips.bind(undefined, sceneryResolution);
const { blast, strike } = createHitResolution(sceneryResolution);
const weaponReleaseContact = {
  fireBeam: fireBeam.bind(undefined, { hit, scenery: sceneryResolution }),
  strike,
};
const pilotScenery = {
  contactOf: adaContact,
  onContact: adaSceneryContact,
  resolution: sceneryResolution,
};
const ASTEROID_SHAPE_LIST = [...ASTEROID_SHAPES.values()];

function canonicalObject(flight: FlightState, object: SpaceObject): void {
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
/** Station sites within the active region become persistent station objects. */
function ensureStations(point: Vec, flight: FlightState): void {
  const reach = RESPAWN_RADIUS;
  for (const site of worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    reach,
    point,
  )) {
    if (
      !flight.objects.some((object) => object.id === site.id) &&
      !Object.hasOwn(flight.world.notables, site.id)
    ) {
      placeStation(site, flight);
    }
  }
}
function placeStation(site: Vec & { id: string }, flight: FlightState): SpaceObject {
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
/** Ensures a discovered station is present, for travel. */
export function ensureStation(
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject | null {
  const existing = flight.objects.find((o) => o.id === id && o.kind === "station");
  if (existing) {
    return existing;
  }
  const site = worldStationById(flightStationContext(flight), ECONOMY, flight.galaxy, id);
  if (!site) {
    return null;
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, site, flight);
  return (
    flight.objects.find((o) => o.id === id && o.kind === "station") ?? placeStation(site, flight)
  );
}
const chunkIndexes = new WeakMap<
  FlightState,
  { keys: Set<string>; length: number; source: string[] }
>();
function generatedChunks(flight: FlightState): Set<string> {
  let index = chunkIndexes.get(flight);
  if (!index || index.source !== flight.chunks || index.length !== flight.chunks.length) {
    index = { keys: new Set(flight.chunks), length: flight.chunks.length, source: flight.chunks };
    chunkIndexes.set(flight, index);
  }
  return index.keys;
}

/** Chunks generate within this many chunk widths of Ada. */
const GENERATED_CELLS = 2;

const planningRequiredWorld = new WeakSet<FlightState>();
const initializingRequiredChapter = new WeakSet<FlightState>();

function generate(
  content: GameContent,
  point: Vec,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): void {
  if (
    planningRequiredWorld.has(flight) ||
    initializingRequiredChapter.has(flight) ||
    !nextPhantomBatchReserved(flight)
  ) {
    return;
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, point, flight);
  ensureStations(point, flight);
  ensureDebrisRivers(canonicalObject, content, point, flight);
  ensureNeedleDebris(content, flight);
  clearNeedleEnemies(flight);
  const existing = generateChunks(content, point, flight);
  // Encounter cells roll around Ada alone.
  rollEncounterCells(content, point, existing, cartwheelHubKnown, flight);
}

/**
 * Generates the ordinary chunks around a point away from Ada, as her own travel would, so planned
 * story geometry can be checked against their terrain before she reaches it. Nothing retained is
 * activated there, and no encounter cell rolls.
 */
export function generateChunksAround(content: GameContent, point: Vec, flight: FlightState): void {
  generateChunks(content, point, flight);
}

/** Generates the chunks around a point and returns the ids then loaded. */
function generateChunks(content: GameContent, point: Vec, flight: FlightState): Set<string> {
  const size = content.tuning.chunkSize;
  const generated = generatedChunks(flight);
  const existing = new Set(flight.objects.map((object) => object.id));
  const grid = periodicWorldGrid(flightWorldContext(flight), size);
  // Generated chunks may hold packs, whose sizes the combat record keeps.
  combat(flight);
  // Chunks within two of Ada's generate; a chunk's record lapses once any of it lies beyond the
  // simulation radius (geography.ts), so no content it held streams out while it is recorded.
  const fresh: Vec[] = [];
  for (const cell of worldCellsNear(grid, grid.pitch * GENERATED_CELLS, point)) {
    const key = worldCellKey(grid, cell);
    if (!generated.has(key)) {
      fresh.push(cell);
    }
  }
  // The new chunks' rocks are planned together, which shares the neighbourhood they depend on;
  // each plans as it would alone.
  const planned = plannedRocks(content, grid, fresh, point, flight);
  for (const cell of fresh) {
    const key = worldCellKey(grid, cell);
    flight.chunks.push(key);
    generated.add(key);
    chunkIndexes.get(flight)!.length = flight.chunks.length;
    placeRocks(grid, worldCell(grid, cell), planned.get(key) ?? [], existing, flight);
    placeCaches(content, cell, existing, flight);
    placeOreFields(content, grid, cell, existing, flight);
  }
  return existing;
}

const pinnedEncounterRandoms = new WeakMap<FlightState, () => number>();
const offeredEncounterRandoms = new WeakMap<FlightState, () => number>();
const ownEncounterRandoms = new WeakMap<FlightState, () => number>();

/**
 * Pins the unseeded source ambient encounter cells and ore-field platforms draw from, over any
 * the game offers. Tests pin it.
 */
export function useEncounterRandom(flight: FlightState, random: () => number): void {
  pinnedEncounterRandoms.set(flight, random);
}

/** Offers the game's entropy as a flight's encounter source, unless a source is pinned. */
export function offerEncounterRandom(flight: FlightState, random: () => number): void {
  offeredEncounterRandoms.set(flight, random);
}

/** A flight's encounter source: pinned, else offered, else a stream of its own. */
function encounterRandom(flight: FlightState): () => number {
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

const ambientRules = new Map<string, SpawnRules>();

/**
 * The spawn rules for a flight's galaxy and world: the target catalog, with no enemy groups once
 * Phantom's flagship is salvaged.
 */
function flightSpawnRules(flight: FlightState): SpawnRules {
  const { worldSide } = flightWorldContext(flight);
  const quiet = flight.galaxy === 6 && flight.phantom?.phase === "salvaged";
  const key = `${flight.galaxy}:${worldSide}:${quiet}`;
  let rules = ambientRules.get(key);
  if (!rules) {
    const catalog = spawnRules(flight.galaxy, worldSide);
    rules = quiet
      ? { ...catalog, bands: catalog.bands.map((band) => ({ ...band, enemies: [] })) }
      : catalog;
    ambientRules.set(key, rules);
  }
  return rules;
}

/** A required actor's footprint: an enemy's spacing radius, else its placement radius. */
function actorFootprint(flight: FlightState, actor: SpaceObject): number {
  return actor.enemy
    ? spacingRadius(ROUTE_POSITION[flight.galaxy], actor.enemy)
    : placementRadius(actor);
}

/**
 * The exclusion zones within `radius` of `point`: the seeded world's (station exclusion zones,
 * launch and arrival radii, landmarks, currents and ore fields), the exclusion zones of placed
 * stations and destinations, required routes and their hulls,
 * with each required hull's local admission neighbourhood for enemies, and the Needle channel.
 */
function flightSpawnExclusions(
  content: GameContent,
  flight: FlightState,
  radius: number,
  point: Vec,
): ExclusionZone[] {
  const context = flightWorldContext(flight);
  const near = (at: Vec, reach: number) => worldDistance(context, at, point) <= radius + reach;
  const disc = (
    rule: string,
    applies: ExclusionZone["applies"],
    at: Vec,
    reach: number,
  ): ExclusionZone[] =>
    near(at, reach)
      ? [{ applies, rule, shape: { kind: "disc", radius: reach, x: at.x, y: at.y } }]
      : [];
  const { gap } = flightSpawnRules(flight);
  const occupants = requiredOccupants(content, flight);
  const routes = requiredRouteGeometry(content, flight);
  const required = {
    actors: [...routes.map(({ guard }) => guard), ...occupants.actors],
    sites: [...routes.map(({ site }) => site), ...occupants.sites],
  };
  return [
    ...worldSpawnExclusions(
      context,
      flight.galaxy,
      flight.seed,
      arrivalPoints(flight),
      radius,
      point,
    ),
    ...flight.objects.flatMap((object) => {
      if (object.id === SUNFLOWER_CAPITAL_BOSS.id && object.enemy && !object.enemy.salvaged) {
        return [
          ...disc(
            "authored-capital",
            ["rock", "moving"],
            object.enemy.home,
            Math.max(actorFootprint(flight, object), object.radius + content.tuning.talkRange) +
              gap,
          ),
          ...disc("authored-capital", ["enemy"], object, actorFootprint(flight, object) + gap),
        ];
      }
      if (object.id === SUNFLOWER_CAPITAL_BOSS.cacheId) {
        return disc("authored-cache", ["rock", "moving"], object, object.radius + gap);
      }
      const reach = exclusionZoneRadius(content, object);
      return reach === null ? [] : disc(object.kind, ["rock", "moving", "enemy"], object, reach);
    }),
    ...required.sites.flatMap((site) => {
      const reach = exclusionZoneRadius(content, site);
      return reach === null ? [] : disc("required", ["rock", "moving", "enemy"], site, reach);
    }),
    ...required.actors.flatMap((actor) => [
      // Rocks keep the spawn gap from a required hull's footprint.
      ...disc("required", ["rock", "moving"], actor, actorFootprint(flight, actor) + gap),
      // Ambient groups stay out of a required hull's local admission neighbourhood, so its
      // budget remains for the required encounter.
      ...disc(
        "required",
        ["enemy"],
        actor,
        2 * SPAWNER_POLICIES[flight.galaxy].localRadius + actorFootprint(flight, actor),
      ),
    ]),
    ...courierSpawnExclusions(flight, radius, point),
    ...(flight.cartwheelMiningPatrol
      ? [
          {
            applies: ["rock", "moving"] as const,
            rule: "cartwheel-patrol-bypass",
            shape: {
              halfWidth: CARTWHEEL_MINING_PATROL.bypassWidth / 2,
              kind: "path" as const,
              points: flight.cartwheelMiningPatrol.plan.bypass,
            },
          },
        ]
      : []),
    ...activeNeedleCourses(flight).map((course) => ({
      applies: ["rock", "moving", "enemy"] as const,
      rule: "needle-channel",
      shape: { halfWidth: course.width / 2, kind: "path" as const, points: course.path },
    })),
  ];
}

const rockRules = new Map<SpawnRules, SpawnRules>();

/** The flight's spawn rules without enemy groups: the seeded rock and moving-rock passes. */
function flightRockRules(flight: FlightState): SpawnRules {
  const rules = flightSpawnRules(flight);
  let rocks = rockRules.get(rules);
  if (!rocks) {
    rocks = { ...rules, bands: rules.bands.map((band) => ({ ...band, enemies: [] })) };
    rockRules.set(rules, rocks);
  }
  return rocks;
}

/**
 * Ada's clearance for rocks. It moves with her, so it removes the rocks of the chunks being
 * generated where they touch it and never shapes the neighbourhood plans that later chunks share.
 */
function playerClearance(content: GameContent, flight: FlightState): ExclusionZone {
  return {
    applies: ["rock", "moving"],
    rule: "player-clearance",
    shape: {
      kind: "disc",
      radius: content.tuning.exclusionRadius,
      x: flight.player.x,
      y: flight.player.y,
    },
  };
}

/** Each flight's rock layers, kept between the steps that generate chunks and never saved. */
const spawnMemos = new WeakMap<FlightState, SpawnMemo>();

/** The chunks a flight's spawn memo holds. */
export function flightSpawnMemoSize(flight: FlightState): number {
  return spawnMemos.get(flight)?.size ?? 0;
}

/**
 * The seeded rocks and moving rocks of `cells`, planned without enemy groups in one region around
 * them, as each chunk's placements by its key, in the chunk's own canonical frame. Rocks follow
 * the galaxy's seed alone. The region reuses the rock layers of earlier steps' regions, and the
 * memo forgets chunks beyond any region planned from here.
 */
function plannedRocks(
  content: GameContent,
  grid: WorldGrid,
  cells: readonly Vec[],
  point: Vec,
  flight: FlightState,
): Map<string, SpawnPlacement[]> {
  const byChunk = new Map<string, SpawnPlacement[]>();
  if (!cells.length) {
    return byChunk;
  }
  // Each cell in one frame beside the point's cell, so the region stays whole across a seam.
  const home = worldCellAt(grid, point);
  const period = grid.periodCells;
  const unwrap = (value: number, from: number) =>
    period === undefined
      ? value
      : from +
        ((((value - from) % period) + period + Math.floor(period / 2)) % period) -
        Math.floor(period / 2);
  const frame = cells.map((cell) => ({
    canonical: worldCell(grid, cell),
    cell: { x: unwrap(cell.x, home.x), y: unwrap(cell.y, home.y) },
  }));
  const xs = frame.map(({ cell }) => cell.x);
  const ys = frame.map(({ cell }) => cell.y);
  const first = { x: Math.min(...xs), y: Math.min(...ys) };
  const columns = Math.max(...xs) - first.x + 1;
  const rows = Math.max(...ys) - first.y + 1;
  const rules = flightRockRules(flight);
  const margin = spawnMargin(rules);
  const corner = worldCellOrigin(grid, first);
  const centre = {
    x: corner.x + (columns * grid.pitch) / 2,
    y: corner.y + (rows * grid.pitch) / 2,
  };
  const reach = chunkSpawnReach(rules) + (Math.hypot(columns - 1, rows - 1) * grid.pitch) / 2;
  let memo = spawnMemos.get(flight);
  if (!memo) {
    memo = new SpawnMemo();
    spawnMemos.set(flight, memo);
  }
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    {
      cell: { x: first.x - margin, y: first.y - margin },
      columns: columns + 2 * margin,
      exclusions: flightSpawnExclusions(content, flight, reach, centre),
      memo,
      report: { cell: first, columns, neighbours: ["enemies"], rows },
      reportExclusions: [playerClearance(content, flight)],
      rows: rows + 2 * margin,
      sites: worldSpawnSites(
        flightWorldContext(flight),
        flight.galaxy,
        reach + spawnGatherReach(rules),
        centre,
      ),
    },
  );
  const farthest = Math.max(
    ...frame.map(({ cell }) => Math.max(Math.abs(cell.x - home.x), Math.abs(cell.y - home.y))),
  );
  memo.retain(worldCell(grid, home), Math.max(farthest, GENERATED_CELLS + 1) + margin);
  const shifts = new Map(
    frame.map(({ canonical, cell }) => [
      worldCellKey(grid, canonical),
      {
        x: (canonical.x - cell.x) * grid.pitch,
        y: (canonical.y - cell.y) * grid.pitch,
      },
    ]),
  );
  for (const placement of placements) {
    const shift = shifts.get(placement.chunk);
    if (shift) {
      const list = byChunk.get(placement.chunk) ?? [];
      list.push({ ...placement, x: placement.x + shift.x, y: placement.y + shift.y });
      byChunk.set(placement.chunk, list);
    }
  }
  return byChunk;
}

/**
 * Adds one chunk's planned rocks and moving rocks that are not already present or recorded as
 * removed. A rolled ambient group already loaded keeps its footprint: a rock that would meet it
 * is left out while the chunk is loaded, as the seeded planner kept rocks off its seeded groups.
 */
function placeRocks(
  grid: WorldGrid,
  cell: Vec,
  planned: readonly SpawnPlacement[],
  existing: Set<string>,
  flight: FlightState,
): void {
  const world = flightWorldContext(flight);
  const { gap } = flightSpawnRules(flight);
  const centre = worldCellCenter(grid, cell);
  const groups = flight.objects.flatMap((object) =>
    object.enemy?.packId?.startsWith(AMBIENT_PACK) &&
    worldDistance(world, object.enemy.home, centre) <= grid.pitch * 2
      ? [{ ...object.enemy.home, radius: actorFootprint(flight, object) }]
      : [],
  );
  for (const placement of planned) {
    if (
      groups.every(
        (member) =>
          worldDistance(world, member, placement) >= member.radius + placement.radius + gap,
      )
    ) {
      placeRock(placement, existing, flight);
    }
  }
}

const AMBIENT_PACK = ambientPackId("");

/** The centre of encounter lattice cell `i,j` on a lattice of `size`. */
function latticeCentre(size: number, key: string): Vec {
  const [i, j] = key.split(",").map(Number) as [number, number];
  return { x: (i + 0.5) * size, y: (j + 0.5) * size };
}

/** Whether a pack's encounter still has a live member loaded. */
function encounterLoaded(flight: FlightState, packId: string): boolean {
  const encounter = encounterOf(packId);
  return flight.objects.some((object) => {
    const pack = object.enemy?.packId;
    return liveEnemy(object) && typeof pack === "string" && encounterOf(pack) === encounter;
  });
}

/**
 * Ambient enemy groups (gameplay/rules.md "Persistence and regeneration"): each time Ada comes
 * within the respawn radius of an encounter lattice cell's centre, on her first visit or once the
 * cell's enemies have despawned, the cell rolls afresh from the unseeded encounter source:
 * whether it holds a group, its kind and size and its anchor offset. A cell's record lapses once
 * its centre is beyond the simulation radius and none of its group is loaded.
 */
function rollEncounterCells(
  content: GameContent,
  point: Vec,
  existing: Set<string>,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): void {
  const rules = flightSpawnRules(flight);
  const lattice = rules.lattice;
  if (!lattice) {
    return;
  }
  const world = flightWorldContext(flight);
  const size = lattice.cell;
  const cells = flight.encounterCells;
  if (cells) {
    for (const [key, pack] of Object.entries(cells)) {
      if (
        worldDistance(world, latticeCentre(size, key), point) > SIMULATION_RADIUS &&
        (pack === null || !encounterLoaded(flight, pack))
      ) {
        delete cells[key];
      }
    }
    if (!Object.keys(cells).length) {
      delete flight.encounterCells;
    }
  }
  const span = Math.ceil(RESPAWN_RADIUS / size) + 1;
  const at = world.worldSide === undefined ? point : wrapPoint(world.worldSide, point);
  for (let column = -span; column <= span; column++) {
    for (let row = -span; row <= span; row++) {
      const probe = { x: at.x + column * size, y: at.y + row * size };
      const image = world.worldSide === undefined ? probe : wrapPoint(world.worldSide, probe);
      const cell = { x: Math.floor(image.x / size), y: Math.floor(image.y / size) };
      const key = `${cell.x},${cell.y}`;
      if (
        Object.hasOwn(flight.encounterCells ?? {}, key) ||
        worldDistance(world, latticeCentre(size, key), point) > RESPAWN_RADIUS
      ) {
        continue;
      }
      const group = rollEncounterCell(content, rules, cell, flight);
      (flight.encounterCells ??= {})[key] = group.length
        ? placeAmbientGroup(content, key, group, existing, cartwheelHubKnown, flight)
        : null;
    }
  }
}

/**
 * One encounter lattice cell's group, drawn from the unseeded encounter source among the loaded
 * scenery, and never within Ada's two-chunk generation reach.
 */
function rollEncounterCell(
  content: GameContent,
  rules: SpawnRules,
  cell: Vec,
  flight: FlightState,
): SpawnPlacement[] {
  const lattice = rules.lattice!;
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, rules.chunkSize);
  const reach = chunkSpawnReach(rules);
  const chunk = (value: number) => Math.floor((value - grid.phase) / grid.pitch);
  const margin = 1;
  const first = {
    x: chunk(cell.x * lattice.cell) - margin,
    y: chunk(cell.y * lattice.cell) - margin,
  };
  const last = {
    x: chunk((cell.x + 1) * lattice.cell) + margin,
    y: chunk((cell.y + 1) * lattice.cell) + margin,
  };
  const centre = latticeCentre(lattice.cell, `${cell.x},${cell.y}`);
  const radius = Math.hypot(lattice.cell, lattice.cell) / 2 + reach;
  // Loaded scenery blocks the group; rocks of chunks still to load give way to it (placeRocks).
  const placed: SpawnPlacement[] = flight.objects.flatMap((object, index) =>
    (object.kind === "rock" || object.kind === "debris") &&
    object.hp > 0 &&
    worldDistance(world, object, centre) <= radius
      ? [
          {
            category: "rock" as const,
            chunk: "",
            id: `loaded:${index}`,
            kind: object.kind,
            radius: placementRadius(object),
            ...worldPoint(world, centre, object),
          },
        ]
      : [],
  );
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    {
      cell: first,
      columns: last.x - first.x + 1,
      exclusions: [
        ...flightSpawnExclusions(content, flight, radius, centre),
        {
          applies: ["enemy"],
          rule: "generation-reach",
          shape: { kind: "disc", radius: 2 * grid.pitch, x: flight.player.x, y: flight.player.y },
        },
      ],
      rows: last.y - first.y + 1,
      sites: worldSpawnSites(world, flight.galaxy, radius + spawnGatherReach(rules), centre),
    },
    { cell, placed, random: encounterRandom(flight) },
  );
  return placements.filter((placement) => placement.category === "enemy");
}

/** Places a rolled group as a fresh pack, or as Cartwheel's mining patrol; returns its pack. */
function placeAmbientGroup(
  content: GameContent,
  key: string,
  group: readonly SpawnPlacement[],
  existing: Set<string>,
  cartwheelHubKnown: boolean,
  flight: FlightState,
): string {
  const pack = ambientPackId(`${key}#${flight.nextId++}`);
  const patrol =
    cartwheelHubKnown && flight.galaxy === 2 && !flight.cartwheelMiningPatrol
      ? planAmbientCartwheelPatrol(content, pack, group, existing, flight)
      : undefined;
  if (patrol) {
    const actors = group.map((_, index) => packMemberId(pack, index));
    placeGroup(
      content,
      pack,
      group.map((placement, index) => ({ ...placement, ...patrol.homes[index]! })),
      existing,
      flight,
    );
    // Keep the selected physical cover through normal paging, without changing how it moves.
    for (const object of flight.objects) {
      if (actors.includes(object.id) || patrol.coverIds.includes(object.id)) {
        object.persistent = true;
      }
    }
    flight.cartwheelMiningPatrol = { actors, plan: patrol };
  } else {
    placeGroup(content, pack, group, existing, flight);
  }
  return pack;
}

/** Redirect one unspent, already-selected ordinary fighter pack in place of its usual spawn. */
function planAmbientCartwheelPatrol(
  content: GameContent,
  pack: string,
  group: readonly SpawnPlacement[],
  existing: ReadonlySet<string>,
  flight: FlightState,
): CartwheelMiningPatrolPlan | undefined {
  const anchor = group[0];
  if (
    !anchor ||
    group.length > 4 ||
    Object.hasOwn(combat(flight).initialPackSizes, pack) ||
    group.some(({ archetype, leader }, index) => {
      const id = packMemberId(pack, index);
      return (
        archetype !== "fighter" ||
        leader !== undefined ||
        existing.has(id) ||
        Object.hasOwn(flight.world.notables, id)
      );
    })
  ) {
    return undefined;
  }
  const world = flightWorldContext(flight);
  // A group rolls before its field may load, so a field qualifies by its seeded clearance.
  const fields = worldOreFieldsNear(world, flight.galaxy, content.tuning.chunkSize * 2, anchor)
    .filter((field) => oreFieldClear(field, flight))
    .map(({ id, x, y }) => ({
      guarded: flight.objects.some((object) => object.id === `platform:${id}` && liveEnemy(object)),
      id,
      x,
      y,
    }))
    .sort((a, b) => worldDistance(world, anchor, a) - worldDistance(world, anchor, b));
  if (!fields.length) {
    return undefined;
  }
  const actors = group.map((point, index) =>
    spawnEnemy(content, flight, "fighter", packMemberId(pack, index), point, pack),
  );
  const population = requiredWorldPopulation(flight, pendingRequiredRoutes(flight));
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const route = requiredRouteGeometry(content, flight);
  const requiredSites = [
    ...route.map(({ site }) => site),
    ...requiredOccupants(content, flight).sites,
    ...flight.objects.filter((object) => object.kind === "destination" && object.id === "hub"),
  ];
  const result = planCartwheelMiningPatrol({
    ...world,
    admits: (plan) => {
      const placed = actors.map((actor, index) => ({ ...actor, ...plan.homes[index]! }));
      const reach = Math.max(
        ...placed.map(
          (actor) => worldDistance(world, actor, plan.anchor) + actorFootprint(flight, actor),
        ),
      );
      return (
        worldFitsEncounter(
          hostileStationContext(flight),
          policy,
          worldSpawnerStage(world, policy, plan.anchor),
          ROUTE_POSITION[flight.galaxy],
          population,
          plan.anchor,
          { archetype: "fighter", count: placed.length },
          reach,
        ) && stationFormationClear(questGuardPlacementContext(content, flight), placed)
      );
    },
    allocation: {
      anchor,
      fighters: actors.map((actor) => {
        const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
        // Every weapon's reach fits within the play view. Allow the full screen diagonal
        // transformed to world units, plus the launcher's inherited motion.
        const coverage = Math.hypot(SCREEN.width, SCREEN.height) * Math.SQRT2;
        return {
          pursuitRadius: definition.pursuit.homeRadius,
          radius: actorFootprint(flight, actor),
          weaponReach:
            coverage * (1 + definition.physics.maxSpeed / definition.fire.projectileSpeed),
        };
      }),
      id: pack,
    },
    fieldIsClear: (field) =>
      claimedOreFields.get(flight) !== field.id &&
      requiredSites.every(
        (site) =>
          worldDistance(world, field, site) >= ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2,
      ),
    fields,
    hubKnown: true,
    rocksNear: (field, radii) => cartwheelPatrolTerrain(content, field, radii, flight),
  });
  return result.status === "planned" ? result.plan : undefined;
}

/** Check seeded terrain beyond the active chunks before placing a patrol. */
function cartwheelPatrolTerrain(
  content: GameContent,
  field: Vec,
  radii: Readonly<{ homes: number; route: number }>,
  flight: FlightState,
): CartwheelMiningRockPath[] {
  const rocks = cartwheelPatrolRockPaths(placementRadius, field, radii.route, flight);
  const rules = flightRockRules(flight);
  const grid = periodicWorldGrid(flightWorldContext(flight), rules.chunkSize);
  const cell = worldCellAt(grid, field);
  const chunkReach = chunkSpawnReach(rules);
  // The reserved bypass excludes future ambient rocks when their chunks generate.
  // The pending rocks only need to leave the fighters' possible starting footprints clear.
  const span = Math.ceil((radii.homes + chunkReach) / grid.pitch);
  const radius = (span + 1) * grid.pitch * Math.SQRT2 + chunkReach;
  const generated = generatedChunks(flight);
  const { placements } = planRegion(
    rules,
    { encounter: flightEncounterSeed(flight), world: flight.seed },
    {
      cell: { x: cell.x - span, y: cell.y - span },
      columns: span * 2 + 1,
      // A prediction of chunks not yet generated, with Ada's clearance where she is now.
      exclusions: [
        ...flightSpawnExclusions(content, flight, radius, field),
        playerClearance(content, flight),
      ],
      rows: span * 2 + 1,
      sites: worldSpawnSites(grid, flight.galaxy, radius + spawnGatherReach(rules), field),
    },
  );
  for (const placement of placements) {
    if (placement.category !== "rock" || generated.has(placement.chunk)) {
      continue;
    }
    const asteroid = ASTEROID_SHAPES.get(placement.shape!)!;
    const movement = placement.moving?.velocity;
    const footprint = placementRadius({
      asteroid: asteroid.id,
      kind: movement ? "debris" : "rock",
      radius: asteroid.radius,
    });
    if (worldDistance(grid, field, placement) > radii.homes + footprint) {
      continue;
    }
    rocks.push({
      id: movement ? MOVING_ROCK_PREFIX + placement.id : placement.id,
      radius: footprint,
      start: { x: placement.x, y: placement.y },
      unspawned: "ambient",
    });
  }
  for (const ore of worldOreFieldsNear(
    grid,
    flight.galaxy,
    radii.route + ORE_FIELD_CLEAR_RADIUS,
    field,
  )) {
    if (generated.has(worldCellKey(grid, worldCellAt(grid, ore)))) {
      continue;
    }
    for (const [index, rock] of ore.rocks.entries()) {
      const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
      rocks.push({
        id: `${ore.id}:${index}`,
        radius: placementRadius({ asteroid: shape.id, kind: "rock", radius: shape.radius }),
        start: rock,
        unspawned: "fixed",
      });
    }
  }
  return rocks;
}

/** A planned rock as a static asteroid, or as moving debris with its planned velocity. */
function placeRock(placement: SpawnPlacement, existing: Set<string>, flight: FlightState): void {
  const shape = ASTEROID_SHAPES.get(placement.shape!)!;
  const id = placement.moving ? `${MOVING_ROCK_PREFIX}${placement.id}` : placement.id;
  if (existing.has(id) || Object.hasOwn(flight.world.notables, id)) {
    return;
  }
  const object: SpaceObject = {
    asteroid: shape.id,
    hp: byPosition(ASTEROID_FIELDS, flight.galaxy).hp[shape.size],
    id,
    kind: placement.moving ? "debris" : "rock",
    radius: shape.radius,
    x: placement.x,
    y: placement.y,
    ...(placement.crystals ? { crystals: placement.crystals } : {}),
    ...(placement.moving ? { velocity: { ...placement.moving.velocity } } : {}),
  };
  canonicalObject(flight, object);
  flight.objects.push(object);
  existing.add(id);
}

/** A rolled enemy group as one fresh pack of members on its line and, for frigates, an escort pack. */
function placeGroup(
  content: GameContent,
  packId: string,
  group: readonly SpawnPlacement[],
  existing: Set<string>,
  flight: FlightState,
): void {
  const leaders = group.filter((placement) => placement.leader === undefined);
  const archetype = leaders[0]!.archetype as EnemyArchetype;
  const ids = new Map(
    leaders.map((placement, index) => [placement.id, packMemberId(packId, index)]),
  );
  const phase = (id: string) =>
    randomStream(flightEncounterSeed(flight), `ambient-phase:${id}`)() * 2 * Math.PI;
  placePack(
    content,
    existing,
    flight,
    { archetype, escort: false, id: packId },
    (id) => ({ escortOf: null, phase: phase(id) }),
    leaders,
  );
  const escorts = group.filter((placement) => placement.leader !== undefined);
  if (!escorts.length) {
    return;
  }
  placePack(
    content,
    existing,
    flight,
    { archetype: escorts[0]!.archetype as EnemyArchetype, escort: true, id: escortPackId(packId) },
    (_, placement) => {
      const leader = leaders.find((member) => member.id === placement.leader)!;
      return {
        escortOf: ids.get(leader.id)!,
        phase: Math.atan2(placement.y - leader.y, placement.x - leader.x),
        ...(archetype === "frigate" ? { role: FRIGATE_ESCORT_ROLE } : {}),
      };
    },
    escorts,
  );
}

/** Adds one fresh pack's members, by index, complete at full hull HP. */
function placePack(
  content: GameContent,
  existing: Set<string>,
  flight: FlightState,
  pack: { readonly archetype: EnemyArchetype; readonly escort: boolean; readonly id: string },
  member: (
    id: string,
    placement: SpawnPlacement,
  ) => { escortOf: string | null; phase: number; role?: string },
  placements: readonly SpawnPlacement[],
): void {
  const { archetype, id: packId } = pack;
  const state = combat(flight);
  let admitted = 0;
  for (const [index, placement] of placements.entries()) {
    const id = packMemberId(packId, index);
    if (existing.has(id) || Object.hasOwn(flight.world.notables, id)) {
      continue;
    }
    const { escortOf, phase, role } = member(id, placement);
    const object = spawnEnemy(
      content,
      flight,
      archetype,
      id,
      { x: placement.x, y: placement.y },
      packId,
      phase,
      escortOf,
    );
    if (role) {
      object.role = role;
    }
    if (persistentObject(object)) {
      object.persistent = false;
    }
    canonicalObject(flight, object);
    flight.objects.push(object);
    existing.add(id);
    admitted++;
  }
  state.initialPackSizes[packId] = admitted;
  if (!pack.escort && ordinaryHeavy(archetype) && admitted > 0) {
    (state.profiledPacks ??= {})[packId] = archetype;
  }
}

/**
 * The chunk's discovery caches on their template slots, clear of Ada, exclusion zones and landmark
 * charting ranges.
 */
function placeCaches(
  content: GameContent,
  cell: Vec,
  existing: Set<string>,
  flight: FlightState,
): void {
  const tuning = content.tuning.flight;
  const caches = planChunkCaches(CHUNK_CATALOG, {
    ...flightWorldContext(flight),
    clearance: tuning.shipRadius,
    field: byPosition(ASTEROID_FIELDS, flight.galaxy),
    galaxy: flight.galaxy,
    objectsPerChunk: tuning.objectsPerChunk,
    radius: tuning.rockRadius,
    seed: flight.seed,
    shapes: ASTEROID_SHAPE_LIST,
    shipRadius: tuning.shipRadius,
    size: content.tuning.chunkSize,
    spawnWeights: tuning.spawnWeights,
    x: cell.x,
    y: cell.y,
  });
  for (const cache of caches) {
    // Keep the child namespace so a retained older diamond prevents refill.
    const prefix = `${cache.id}:stardust:`;
    const object: SpaceObject = {
      amount: ECONOMY.discoveryStardust,
      hp: 1,
      id: discoveryStardustId(cache.id, 0),
      kind: "pickup",
      radius: stardustPickupReach(ECONOMY.stardustPickupRadius, ECONOMY.discoveryStardust),
      role: "stardust",
      x: cache.x,
      y: cache.y,
    };
    if (
      !existing.has(object.id) &&
      !flight.objects.some((candidate) => candidate.id.startsWith(prefix)) &&
      !Object.hasOwn(flight.world.notables, cache.id) &&
      !Object.hasOwn(flight.world.notables, object.id) &&
      clearOf(flight, content.tuning.exclusionRadius, flight.player, object) &&
      clearOfExclusionZones(content, object, flight) &&
      clearOfLandmarks(object, flight)
    ) {
      canonicalObject(flight, object);
      flight.objects.push(object);
      existing.add(object.id);
    }
  }
}

/**
 * The platform's hull never turns: Art draws it once, as heading 0, which faces world +x, so
 * its turret mounts and muzzles take heading 0 too.
 */
export const PLATFORM_FACING: Readonly<Vec> = { x: 1, y: 0 };

/**
 * Cartwheel's seeded ore fields whose centres fall in chunk (x, y): their rocks, ordinary
 * asteroids with their size's HP marked with `ORE_FIELD_ROLE` and Art's ore-field crystals, and,
 * when the field rolls one, an ambient platform facing `PLATFORM_FACING`. A field within the
 * ore-field clearance of a station, the hub or a quantum jump arrival is left out.
 */
function placeOreFields(
  content: GameContent,
  grid: WorldGrid,
  cell: Vec,
  existing: Set<string>,
  flight: FlightState,
): void {
  const center = worldCellCenter(grid, cell);
  for (const field of worldOreFieldsNear(grid, flight.galaxy, grid.pitch, center)) {
    const owner = worldCellAt(grid, field);
    if (owner.x !== cell.x || owner.y !== cell.y) {
      continue;
    }
    if (claimedOreFields.get(flight) !== field.id) {
      placeOreField(content, field, existing, flight);
    }
  }
}

const claimedOreFields = new WeakMap<FlightState, string>();

/** Whether an ore field keeps its clearance of stations, the hub and jump arrivals, so it loads. */
function oreFieldClear(field: Vec, flight: FlightState): boolean {
  const reach = ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2;
  const hub = flight.objects.find((object) => object.kind === "destination" && object.id === "hub");
  return !(
    worldStationsNear(flightStationContext(flight), ECONOMY, flight.galaxy, reach, field).length ||
    (hub && worldDistance(flightWorldContext(flight), hub, field) < reach) ||
    (flight.arrivals ?? []).some(
      (arrival) => worldDistance(flightWorldContext(flight), arrival, field) < reach,
    )
  );
}

function placeOreField(
  content: GameContent,
  field: OreField,
  existing: Set<string>,
  flight: FlightState,
): void {
  if (!oreFieldClear(field, flight)) {
    return;
  }
  const hp = byPosition(ASTEROID_FIELDS, flight.galaxy).hp;
  field.rocks.forEach((rock, index) => {
    const shape = ASTEROID_SHAPES.get(rock.asteroid)!;
    const object: SpaceObject = {
      ...rock,
      crystals: ASTEROID_ART.crystals.selection.oreField,
      hp: hp[shape.size],
      id: `${field.id}:${index}`,
      kind: "rock",
      radius: shape.radius,
      role: ORE_FIELD_ROLE,
    };
    if (
      !existing.has(object.id) &&
      !Object.hasOwn(flight.world.notables, object.id) &&
      clearOf(flight, content.tuning.exclusionRadius, flight.player, object) &&
      clearOfExclusionZones(content, object, flight) &&
      flight.objects.every(
        (other) =>
          other.kind !== "rock" ||
          worldDistance(flightWorldContext(flight), other, object) > other.radius + object.radius,
      )
    ) {
      canonicalObject(flight, object);
      flight.objects.push(object);
      existing.add(object.id);
    }
  });
  // Each time the field loads, an unseeded draw gives it a platform; the mining patrol's field
  // and Captain Claim's never roll one.
  const id = `platform:${field.id}`;
  if (
    flight.cartwheelMiningPatrol?.plan.fieldId === field.id ||
    platformFreeFields.get(flight)?.has(field.id) ||
    existing.has(id) ||
    Object.hasOwn(flight.world.notables, id)
  ) {
    return;
  }
  const draw = encounterRandom(flight)();
  if (draw < ORE_FIELDS.platformChance) {
    // Below the chance the draw is uniform again, so the same draw picks the weapon variant.
    const platform = spawnEnemy(
      content,
      flight,
      "platform",
      id,
      field.platformSite,
      null,
      0,
      null,
      undefined,
      drawPlatformWeapon(() => draw / ORE_FIELDS.platformChance),
    );
    platform.enemy!.facing = { ...PLATFORM_FACING };
    platform.persistent = false;
    flight.objects.push(platform);
    existing.add(id);
  }
}

const platformFreeFields = new WeakMap<FlightState, Set<string>>();

/** Keep the reserved field out of normal static-rock admission during the named encounter. */
export function holdCartwheelClaimField(flight: FlightState, id: string): void {
  claimedOreFields.set(flight, id);
  let free = platformFreeFields.get(flight);
  if (!free) {
    free = new Set();
    platformFreeFields.set(flight, free);
  }
  free.add(id);
}

/** Publish the same static field through its usual generator if its chunk is already loaded. */
export function openCartwheelClaimField(
  content: GameContent,
  flight: FlightState,
  claim: { readonly fieldId: string; readonly fieldSite: Vec },
): void {
  claimedOreFields.delete(flight);
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, content.tuning.chunkSize);
  if (!generatedChunks(flight).has(worldCellKey(grid, worldCellAt(grid, claim.fieldSite)))) {
    return;
  }
  const field = worldOreFieldsNear(world, flight.galaxy, 1, claim.fieldSite).find(
    ({ id }) => id === claim.fieldId,
  );
  if (field) {
    placeOreField(content, field, new Set(flight.objects.map(({ id }) => id)), flight);
  }
}

function combat(flight: FlightState) {
  return (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
}

/**
 * The nearest free seeded site near Ada, a wreck placed with its frigate; a candidate that draws
 * None is returned too, so the caller resets the site counter without recording a site.
 */
export function placeExplorationSite(
  content: GameContent,
  flight: FlightState,
  options: {
    admitted: Readonly<Record<string, unknown>>;
    protectedSites: readonly Vec[];
    inRegion: (point: Vec) => boolean;
    opportunityEligibility: ProceduralPoiOpportunityEligibility;
    canPostLead: (site: ProceduralPoi) => boolean;
  },
): ProceduralPoi | undefined {
  const world = flightWorldContext(flight);
  if (world.worldSide === undefined) {
    return undefined;
  }
  const stationContext = flightStationContext(flight);
  const sites = proceduralPoisNear(
    {
      ...world,
      isProtected: (point, clearance) =>
        !options.inRegion(point) ||
        options.protectedSites.some(
          (site) => worldDistance(world, point, site) < clearance + content.tuning.exclusionRadius,
        ) ||
        !requiredFootprintClear(content, flight, { center: point, radius: clearance }) ||
        worldStationsNear(
          stationContext,
          ECONOMY,
          flight.galaxy,
          clearance + ECONOMY.station.exclusionRadius,
          point,
        ).length > 0 ||
        stationPopulationObjects(flight).some((object) => {
          const radius = exclusionZoneRadius(content, object);
          return radius !== null && worldDistance(world, object, point) < radius + clearance;
        }) ||
        landmarkSites(flight.galaxy).some(
          (site) => worldDistance(world, site, point) < LANDMARK_TUNING.spacing,
        ),
      opportunityEligibility: options.opportunityEligibility,
    },
    flight.galaxy,
    flight.seed,
    TARGET_MARKER_RANGE,
    flight.player,
  );
  for (const site of sites) {
    if (
      Object.hasOwn(options.admitted, site.id) ||
      (site.opportunity.kind === "job" && !options.canPostLead(site))
    ) {
      continue;
    }
    if (site.opportunity.kind === "salvage") {
      const id = `${site.id}:salvage`;
      // Planned chunks keep enemy groups out of the wreck's neighbourhood and rocks off its hull.
      const wreck = spawnEnemy(content, flight, "frigate", id, { x: site.x, y: site.y });
      if (
        !clearOfExclusionZones(content, wreck, flight) ||
        !stationFormationClear(questGuardPlacementContext(content, flight), [wreck])
      ) {
        continue;
      }
      wreck.enemy!.disabled = true;
      flight.objects.push(wreck);
      worldSyncFlightRegion(world, content, flight);
    }
    return site;
  }
  return undefined;
}

/** Place Hammer off the completed trade circuit, beyond its pursuit and perception reach. */
export function placeSunflowerCapitalBoss(
  content: GameContent,
  flight: FlightState,
  route: readonly [Vec, Vec, Vec],
): Vec | null {
  const [growers, workshop, salvagers] = route;
  const world = flightWorldContext(flight);
  const leg = worldDelta(world, workshop, salvagers);
  const midpoint = { x: workshop.x + leg.x / 2, y: workshop.y + leg.y / 2 };
  const hull = spawnEnemy(content, flight, "capital", SUNFLOWER_CAPITAL_BOSS.id, midpoint);
  const definition = enemyEquipmentDefinition(flight.galaxy, hull.enemy!);
  const distance = definition.perception + definition.pursuit.homeRadius + hull.radius;
  const heading = Math.atan2(leg.y, leg.x) + Math.PI / 2;
  const legs = [
    [FLIGHT_START, growers],
    [growers, workshop],
    [workshop, salvagers],
  ] as const;
  const nearby = stationPopulationObjects(flight);
  for (const reach of [distance * 1.25, TARGET_MARKER_RANGE]) {
    for (let index = 0; index < 8; index++) {
      const angle = heading + (index * Math.PI) / 4;
      const point = {
        x: midpoint.x + Math.cos(angle) * reach,
        y: midpoint.y + Math.sin(angle) * reach,
      };
      if (
        legs.some(
          ([from, to]) =>
            segmentDistance(worldPoint(world, from, point), from, worldPoint(world, from, to)) <
            distance,
        ) ||
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + hull.radius,
          point,
        ).length > 0
      ) {
        continue;
      }
      const towardRoute = worldDelta(world, point, midpoint);
      const offset = hull.radius + content.tuning.talkRange;
      const site = {
        x: point.x + (towardRoute.x * offset) / reach,
        y: point.y + (towardRoute.y * offset) / reach,
      };
      canonicalPosition(flight, site);
      const cache = sunflowerBossCache(content, site);
      const actor = spawnEnemy(content, flight, "capital", SUNFLOWER_CAPITAL_BOSS.id, point);
      canonicalObject(flight, actor);
      if (
        nearby.some(
          (other) =>
            capital(other) && worldDistance(world, actor, other) < enemySpacing(actor, other),
        ) ||
        !clearOfExclusionZones(content, actor, flight) ||
        !clearOfExclusionZones(content, cache, flight) ||
        nearby.some((other) => other.hp > 0 && !clearOf(flight, other.radius, other, cache)) ||
        !stationFormationClear(questGuardPlacementContext(content, flight), [actor])
      ) {
        continue;
      }
      actor.persistent = true;
      flight.objects.push(actor);
      worldSyncFlightRegion(world, content, flight);
      return site;
    }
  }
  return null;
}

/** Admit the optional Crossbow in clear current-world space, keeping the Eye route untouched. */
export function placeNeedleCadence(
  content: GameContent,
  flight: FlightState,
  selectSite: (placement: NeedleCadencePlacement) => Vec | null,
): Vec | null {
  const world = flightWorldContext(flight);
  const actor = spawnEnemy(content, flight, "capital", NEEDLE_CADENCE.id, flight.player);
  actor.persistent = true;
  const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
  const placement = questGuardPlacementContext(content, flight);
  const hullReach = questGuardFormationReach(placement, [actor]);
  const site = selectSite({
    canPlace: (point) => {
      Object.assign(actor, point);
      actor.enemy!.home = { ...point };
      actor.enemy!.position = { ...point };
      canonicalObject(flight, actor);
      return (
        clearOfExclusionZones(content, actor, flight) &&
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + hullReach,
          actor,
        ).length === 0 &&
        !stationPopulationObjects(flight).some(
          (other) =>
            capital(other) && worldDistance(world, other, actor) < enemySpacing(actor, other),
        ) &&
        stationFormationClear(placement, [actor])
      );
    },
    hullReach,
    perception: definition.perception,
    pursuitRadius: definition.pursuit.homeRadius,
  });
  if (!site) {
    return null;
  }
  flight.objects.push(actor);
  worldSyncFlightRegion(world, content, flight);
  return { x: actor.x, y: actor.y };
}

const andromedaRelaySites = new WeakMap<FlightState, readonly SpaceObject[]>();

export function reserveAndromedaRelaySite(flight: FlightState, point: Vec): void {
  if (!andromedaRelaySites.has(flight)) {
    andromedaRelaySites.set(flight, [
      { ...point, hp: 1, id: ANDROMEDA_REDACT.relayId, kind: "destination", radius: 30 },
    ]);
  }
}

/** Find a clear pair outside Pip's routes without publishing them or clearing scenery. */
export function planRedactEncounter(
  placement: StationPlacementContext,
  otherStops: readonly string[],
): { readonly site: Vec; readonly relay: Vec } | null {
  const { content, flight } = placement;
  const world = flightWorldContext(flight);
  const population = stationPopulationObjects(flight);
  const beacon = population.find(({ id }) => id === ANDROMEDA_PLACES.beacon);
  const pip = population.find(({ id }) => id === ANDROMEDA_PLACES.pip);
  if (!beacon || !pip) {
    return null;
  }
  const actor = spawnEnemy(content, flight, "capital", ANDROMEDA_REDACT.id, beacon);
  actor.persistent = true;
  const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
  const reach = questGuardFormationReach(placement, [actor]);
  const clearance = reach + definition.perception + definition.pursuit.homeRadius;
  const directionToPip = worldDelta(world, beacon, pip);
  const heading = Math.atan2(directionToPip.y, directionToPip.x);
  const routes = [pip, FLIGHT_START, ...population.filter(({ id }) => otherStops.includes(id))];
  for (const span of [clearance * 1.25, clearance * 1.65]) {
    for (let spoke = 0; spoke < 8; spoke++) {
      const angle = heading + Math.PI / 2 + (spoke * Math.PI) / 4;
      const offset = { x: Math.cos(angle), y: Math.sin(angle) };
      const at = (distance: number) => ({
        x: beacon.x + offset.x * distance,
        y: beacon.y + offset.y * distance,
      });
      const site = at(span);
      const relay = at(span + content.tuning.storySpacing);
      canonicalPosition(flight, site);
      canonicalPosition(flight, relay);
      Object.assign(actor, site);
      if (
        routes.some(
          (to) =>
            segmentDistance(
              worldPoint(world, beacon, site),
              beacon,
              worldPoint(world, beacon, to),
            ) <= clearance,
        ) ||
        !clearOfExclusionZones(content, actor, flight) ||
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + reach,
          site,
        ).length > 0 ||
        settlementsNear(ECONOMY, content.tuning.exclusionRadius + reach, site).length > 0 ||
        population.some(
          (other) =>
            capital(other) && worldDistance(world, other, site) < enemySpacing(actor, other),
        ) ||
        !stationFormationClear(placement, [actor]) ||
        !destinationClear(content, flight, relay) ||
        settlementsNear(ECONOMY, content.tuning.storySpacing, relay).length > 0 ||
        !requiredFootprintClear(content, flight, {
          center: relay,
          radius: content.tuning.exclusionRadius,
        }) ||
        population.some(
          (other) => other.hp > 0 && !clearOf(flight, content.tuning.exclusionRadius, relay, other),
        )
      ) {
        continue;
      }
      return { relay, site };
    }
  }
  return null;
}

export function admitRedactEncounter(
  content: GameContent,
  flight: FlightState,
  site: Vec,
  relay: Vec,
): void {
  const actor = spawnEnemy(content, flight, "capital", ANDROMEDA_REDACT.id, site);
  actor.persistent = true;
  reserveAndromedaRelaySite(flight, relay);
  flight.objects.push(actor);
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
}

/** Select an untouched canonical field and admit one carrier outside its rock layout. */
export function placeCartwheelClaim(
  content: GameContent,
  flight: FlightState,
  hub: Vec,
): { readonly fieldId: string; readonly fieldSite: Vec; readonly site: Vec } | null {
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, content.tuning.chunkSize);
  const actor = spawnEnemy(content, flight, "capital", CARTWHEEL_CLAIM.id, hub);
  actor.persistent = true;
  const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
  const placement = questGuardPlacementContext(content, flight);
  const reach = questGuardFormationReach(placement, [actor]);
  const fieldOffset = ORE_FIELDS.diameter / 2 + ORE_FIELDS.guardGap + reach;
  const occupants = stationPopulationObjects(flight);
  const field = selectCartwheelClaimField({
    ...flightStationContext(flight),
    ...placement,
    canPlace: (candidate) => {
      const owner = worldCellAt(grid, candidate);
      const previouslyApproached = Array.from(
        worldCellsNear(grid, grid.pitch * 2, worldCellCenter(grid, owner)),
      ).some((cell) => visitedChunk(flight.visited, worldCellKey(grid, cell)));
      if (generatedChunks(flight).has(worldCellKey(grid, owner)) || previouslyApproached) {
        return false;
      }
      const offset = worldDelta(world, hub, candidate);
      const heading = Math.atan2(offset.y, offset.x);
      for (let spoke = 0; spoke < 8; spoke++) {
        const angle = heading + (spoke * Math.PI) / 4;
        Object.assign(actor, {
          x: candidate.x + Math.cos(angle) * fieldOffset,
          y: candidate.y + Math.sin(angle) * fieldOffset,
        });
        canonicalPosition(flight, actor);
        if (
          clearOfExclusionZones(content, actor, flight) &&
          worldStationsNear(
            flightStationContext(flight),
            ECONOMY,
            flight.galaxy,
            ECONOMY.station.exclusionRadius + reach,
            actor,
          ).length === 0 &&
          !occupants.some(
            (other) =>
              capital(other) && worldDistance(world, other, actor) < enemySpacing(actor, other),
          ) &&
          stationFormationClear(placement, [actor])
        ) {
          return true;
        }
      }
      return false;
    },
    combatClearance: fieldOffset + reach + definition.perception + definition.pursuit.homeRadius,
    flightStart: FLIGHT_START,
    hub,
  });
  if (!field) {
    return null;
  }
  const site = { x: actor.x, y: actor.y };
  actor.enemy!.home = { ...site };
  actor.enemy!.position = { ...site };
  holdCartwheelClaimField(flight, field.id);
  flight.objects.push(actor);
  worldSyncFlightRegion(world, content, flight);
  return { fieldId: field.id, fieldSite: { x: field.x, y: field.y }, site };
}

/** The repair cache is a single ordinary Ore pickup with a durable encounter identity. */
export function sunflowerBossCache(content: GameContent, site: Vec): SpaceObject {
  return {
    ...site,
    hp: 1,
    id: SUNFLOWER_CAPITAL_BOSS.cacheId,
    kind: "pickup",
    persistent: true,
    radius: content.tuning.flight.pieceRadius,
    role: "cargo",
  };
}

/** A new enemy with its galaxy's archetype changes, hit points and hardpoints. */
function spawnEnemy(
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

function enemyRadiusForFlight(flight: FlightState, enemy: EnemyState, radius: number): number {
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

/** Detached templates resolve the same canonical levels and identities without consuming shared draws. */
function questFrigateFormation(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  point: Vec,
  supportCount = FRIGATE_ESCORT_COUNT,
) {
  const leader = spawnEnemy(content, flight, "frigate", id, { x: point.x, y: point.y });
  leader.routeId = siteId;
  leader.persistent = true;
  const followers = createFrigateEscorts(
    {
      galaxy: flight.galaxy,
      id: (index) => requiredFrigateEscortId(id, index),
      packId: escortPackId(id),
      persistent: true,
      shipRadius: content.tuning.flight.shipRadius,
    },
    leader,
  ).slice(0, supportCount);
  return { followers, leader };
}

/** Read-only local selection for a newly authored formation, independent of Ada and random streams. */
export function questFrigateHome(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  supportCount = FRIGATE_ESCORT_COUNT,
): Vec | null {
  const context = questGuardPlacementContext(content, flight);
  const site = questGuardHomePorts(context).resolveSite(flight, siteId);
  if (!site) {
    return null;
  }
  const { followers, leader } = questFrigateFormation(
    content,
    flight,
    id,
    siteId,
    site,
    supportCount,
  );
  return questGuardHomePorts({
    ...context,
    flight: { ...flight, objects: [...flight.objects, ...followers] },
  }).recoveryHome(flightWorldContext(flight), site, leader);
}

/** An explicit local quest formation is appended atomically, without clearing any scenery. */
export function spawnQuestFrigateAt(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  point: Vec,
  supportCount = FRIGATE_ESCORT_COUNT,
): SpaceObject | null {
  if (!Number.isInteger(supportCount) || supportCount < 0 || supportCount > FRIGATE_ESCORT_COUNT) {
    return null;
  }
  const represented = stationPopulationObjects(flight);
  const existing = represented.find((object) => object.id === id);
  if (existing) {
    return existing.enemy?.archetype === "frigate" && existing.routeId === siteId ? existing : null;
  }
  if (Object.hasOwn(flight.world.notables, id)) {
    return null;
  }
  const context = questGuardPlacementContext(content, flight);
  const ports = questGuardHomePorts(context);
  const site = ports.resolveSite(flight, siteId);
  if (!site) {
    return null;
  }
  const { followers, leader } = questFrigateFormation(
    content,
    flight,
    id,
    siteId,
    point,
    supportCount,
  );
  const packId = escortPackId(id);
  if (
    followers.some(
      (actor) =>
        represented.some((other) => other.id === actor.id) ||
        Object.hasOwn(flight.world.notables, actor.id),
    )
  ) {
    return null;
  }
  const planFlight = { ...flight, objects: [...flight.objects, ...followers] };
  const plannedPorts = questGuardHomePorts({ ...context, flight: planFlight });
  if (!plannedPorts.validHome(flightWorldContext(flight), site, leader, point)) {
    return null;
  }
  const actors = [leader, ...followers];
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const world = hostileStationContext(flight);
  if (
    !worldFitsEncounter(
      world,
      policy,
      worldSpawnerStage(world, policy, point),
      ROUTE_POSITION[flight.galaxy],
      represented,
      point,
      {
        archetype: "frigate",
        count: 1,
        ...(supportCount
          ? { escorts: { archetype: "fighter" as const, count: supportCount } }
          : {}),
      },
      questGuardFormationReach(context, actors),
    ) ||
    !stationFormationClear(context, actors)
  ) {
    return null;
  }
  actors.forEach((actor) => canonicalObject(flight, actor));
  flight.objects.push(...actors);
  combat(flight).initialPackSizes[packId] = followers.length;
  return leader;
}

export interface RequiredFrigatePlan {
  readonly siteId: string;
  readonly leader: SpaceObject;
  readonly support: readonly SpaceObject[];
}

/** Required leaders are never optional; only their support uses the remaining local budget. */
export function planRequiredFrigate(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  maxSupport = FRIGATE_ESCORT_COUNT,
): RequiredFrigatePlan | null {
  for (let count = maxSupport; count >= 0; count--) {
    const home = questFrigateHome(content, flight, id, siteId, count);
    if (!home) {
      continue;
    }
    const projection = structuredClone(flight);
    const leader = spawnQuestFrigateAt(content, projection, id, siteId, home, count);
    if (leader) {
      return {
        leader,
        siteId,
        support: stationPopulationObjects(projection).filter(
          (actor) => actor.enemy?.escortOf === leader.id,
        ),
      };
    }
  }
  return null;
}

export type RequiredRoutePlanningResult =
  | { readonly status: "blocked"; readonly siteId: string }
  | {
      readonly status: "planned";
      readonly plans: readonly RequiredFrigatePlan[];
      readonly sites: readonly SpaceObject[];
    };

/** Reserve every required leader before allocating support; planning changes no knowledge or world state. */
export function planRequiredRouteReservations(
  content: GameContent,
  flight: FlightState,
  sites: readonly SpaceObject[],
): RequiredRoutePlanningResult {
  const projection = structuredClone(flight);
  for (const site of sites) {
    if (!projection.objects.some((actor) => actor.id === site.id)) {
      projection.objects.push(structuredClone(site));
    }
  }
  const plans: RequiredFrigatePlan[] = [];
  for (const site of sites) {
    const plan = planRequiredFrigate(content, projection, `route:${site.id}`, site.id, 0);
    if (!plan) {
      return { siteId: site.id, status: "blocked" };
    }
    projection.objects.push(plan.leader);
    plans.push(plan);
  }
  for (const [index, reserved] of plans.entries()) {
    const withoutLeader = {
      ...projection,
      objects: projection.objects.filter((actor) => actor.id !== reserved.leader.id),
    };
    const plan = planRequiredFrigate(content, withoutLeader, reserved.leader.id, reserved.siteId);
    if (plan) {
      plans[index] = plan;
      projection.objects = [...withoutLeader.objects, plan.leader, ...plan.support];
    }
  }
  return { plans, sites: structuredClone(sites), status: "planned" };
}

/** Existing destination placement runs before optional chunks, on a detached planning flight. */
export function planRequiredWorld(
  content: GameContent,
  flight: FlightState,
  siteIds: readonly string[],
  rememberedSites: Readonly<Record<string, Vec>> = {},
): RequiredRoutePlanningResult {
  const projection = structuredClone(flight);
  planningRequiredWorld.add(projection);
  try {
    const sites = siteIds.map((id) => {
      const point = rememberedSites[id];
      return point
        ? ensureDestinationAt(content, id, point, projection)
        : ensureDestination(content, id, projection);
    });
    return planRequiredRouteReservations(content, projection, sites);
  } finally {
    planningRequiredWorld.delete(projection);
  }
}

export type RequiredRouteActivation =
  | { readonly status: "created" | "existing"; readonly guard: SpaceObject }
  | { readonly status: "resolved" | "blocked" | "unplanned" };

/** Existing authored eligibility activates exact reserved actors, with no reward or discovery mutation. */
export function activateRequiredRoute(
  content: GameContent,
  siteId: string,
  flight: FlightState,
): RequiredRouteActivation {
  const evidence = routeGuardEvidence(flight, siteId);
  if (evidence.status === "admitted") {
    return { guard: evidence.guard, status: "existing" };
  }
  if (evidence.status === "resolved") {
    return { status: "resolved" };
  }
  if (evidence.admissionRecorded) {
    return { status: "unplanned" };
  }
  const reservations = pendingRequiredRoutes(flight);
  const group = reservations.filter(({ site }) => site.id === siteId);
  const leader = group.find(
    ({ guard }) => guard.routeId === siteId && guard.enemy?.archetype === "frigate",
  );
  if (!leader) {
    return { status: "unplanned" };
  }
  const support = group.filter(({ guard }) => guard.enemy?.escortOf === leader.guard.id);
  if (group.length !== support.length + 1 || support.length > FRIGATE_ESCORT_COUNT) {
    return { status: "blocked" };
  }
  const actual = stationPopulationObjects(flight);
  const site = actual.find((object) => object.id === siteId);
  if (
    (Object.hasOwn(flight.world.notables, siteId) && flight.world.notables[siteId] === null) ||
    (site &&
      (site.kind !== leader.site.kind ||
        worldDistance(flightWorldContext(flight), site, leader.site) !== 0))
  ) {
    return { status: "blocked" };
  }
  const actors = [leader, ...support].map(({ guard }) => guard);
  if (
    actors.some(
      (actor) =>
        actual.some((other) => other.id === actor.id) ||
        Object.hasOwn(flight.world.notables, actor.id),
    )
  ) {
    return { status: "blocked" };
  }
  const otherReservations = reservations.filter(({ site }) => site.id !== siteId);
  const population = requiredWorldPopulation(flight, otherReservations);
  const projection = {
    ...flight,
    objects: [...population, ...reservations.map(({ site }) => site)],
  };
  const context = questGuardPlacementContext(content, projection);
  const policy = SPAWNER_POLICIES[flight.galaxy];
  if (
    !stationFormationClear(context, actors) ||
    !worldFitsEncounter(
      hostileStationContext(flight),
      policy,
      worldSpawnerStage(flightWorldContext(flight), policy, leader.guard),
      ROUTE_POSITION[flight.galaxy],
      population,
      leader.guard,
      {
        archetype: "frigate",
        count: 1,
        ...(support.length
          ? { escorts: { archetype: "fighter" as const, count: support.length } }
          : {}),
      },
      questGuardFormationReach(context, actors),
    )
  ) {
    return { status: "blocked" };
  }
  const transferred = takeRequiredPlan(flight, siteId);
  if (!transferred) {
    return { status: "unplanned" };
  }
  if (!site) {
    const destination = transferred.site;
    canonicalObject(flight, destination);
    flight.objects.push(destination);
  }
  actors.forEach((actor) => canonicalObject(flight, actor));
  flight.objects.push(...actors);
  const state = combat(flight);
  state.routeEncounters.push(siteId);
  state.initialPackSizes[escortPackId(leader.guard.id)] = support.length;
  return { guard: actors.find((actor) => actor.id === leader.guard.id)!, status: "created" };
}

/** Caller-supplied station plans have no implicit site, defender count, reward or replenishment. */
export function spawnPlannedHostileStation(
  content: GameContent,
  flight: FlightState,
  plan: PlannedHostileStation,
): StationMaterialization {
  const reservations = pendingRequiredRoutes(flight);
  const population = requiredPopulation(flight);
  const placement = {
    ...flight,
    objects: [
      ...population,
      ...reservations.map(({ site }) => site),
      ...phantomFutureFlagshipGeometry(content, flight),
    ],
  };
  return materializeHostileStation(
    {
      canPlace: (actors) =>
        stationFormationClear(
          {
            arrivals: arrivalPoints(flight),
            content,
            drawnOf: (object) => drawnOf(flight, object),
            flight: placement,
            frameOf: (object) => frameOf(flight, object),
          },
          actors,
        ),
      content,
      create: (kind, actor, packId) => {
        const object = spawnEnemy(content, flight, kind, actor.id, actor.point, packId);
        canonicalObject(flight, object);
        return object;
      },
      flight,
      population,
    },
    plan,
  );
}

function activateFrigateEscorts(
  content: GameContent,
  flight: FlightState,
  leader: SpaceObject,
): void {
  if (leader.enemy?.archetype !== "frigate") {
    return;
  }
  for (let index = 0; index < FRIGATE_ESCORT_COUNT; index++) {
    const retained = flight.world.notables[requiredFrigateEscortId(leader.id, index)];
    if (retained) {
      worldActivateFlightRegion(flightWorldContext(flight), content, retained, flight);
    }
  }
}

function installFrigateEscorts(
  content: GameContent,
  flight: FlightState,
  leader: SpaceObject,
): void {
  if (leader.enemy?.archetype !== "frigate") {
    return;
  }
  const packId = escortPackId(leader.enemy.packId ?? leader.id);
  const followers = createFrigateEscorts(
    {
      galaxy: flight.galaxy,
      id: (index) => requiredFrigateEscortId(leader.id, index),
      packId,
      persistent: true,
      shipRadius: content.tuning.flight.shipRadius,
    },
    leader,
  );
  for (const follower of followers) {
    clearLayoutObjects(
      (other) => other.kind === "destination" || clearOf(flight, follower.radius, follower, other),
      flight,
    );
    canonicalObject(flight, follower);
    flight.objects.push(follower);
  }
  const sizes = combat(flight).initialPackSizes;
  sizes[packId] = (sizes[packId] ?? 0) + followers.length;
}

/** A required chapter encounter uses canonical enemy state and persists beyond the active region. */
export function spawnChapterEnemy(
  content: GameContent,
  archetype: EnemyArchetype,
  id: string,
  point: Vec,
  flight: FlightState,
  options: {
    /** A placement that must fit without clearing any existing world objects. */
    admit?: (actor: SpaceObject) => boolean;
    packId?: string;
    escortOf?: string;
    home?: Vec;
    routeId?: string;
  } = {},
): SpaceObject | null {
  if (Object.hasOwn(flight.world.notables, id)) {
    const retained = flight.world.notables[id];
    if (!retained) {
      return null;
    }
    worldActivateFlightRegion(flightWorldContext(flight), content, retained, flight);
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, point, flight);
  const existing = flight.objects.find((object) => object.id === id);
  if (existing) {
    activateFrigateEscorts(content, flight, existing);
    return existing.kind === "enemy" ? existing : null;
  }
  const object = spawnEnemy(
    content,
    flight,
    archetype,
    id,
    point,
    options.packId ?? null,
    0,
    options.escortOf ?? null,
  );
  object.persistent = true;
  if (options.routeId !== undefined) {
    object.routeId = options.routeId;
  }
  if (options.home) {
    object.enemy!.home = { ...options.home };
  }
  if (options.admit) {
    if (!options.admit(object)) {
      return null;
    }
  } else {
    clearLayoutObjects(
      (other) => other.kind === "destination" || clearOf(flight, object.radius, object, other),
      flight,
    );
  }
  canonicalObject(flight, object);
  flight.objects.push(object);
  if (options.packId) {
    const sizes = combat(flight).initialPackSizes;
    sizes[options.packId] = (sizes[options.packId] ?? 0) + 1;
  }
  installFrigateEscorts(content, flight, object);
  return object;
}

/** Ships too heavy to drift with a current, and the fixed platform. */
const DRIFT_PROOF: readonly EnemyActorKind[] = ["frigate", "capital", "platform", "hostileStation"];

/** Flight starts and Travel arrivals, which encounters keep clear of. */
function arrivalPoints(flight: FlightState): Vec[] {
  return [FLIGHT_START, ...(flight.arrivals ?? [])];
}
const FLIGHT_START: Vec = { x: 0, y: 0 };

/** Layout clearance changes the roster without recording a combat casualty. */
function clearLayoutObjects(keep: (object: SpaceObject) => boolean, flight: FlightState): void {
  flight.objects = flight.objects.filter((object) => {
    if (keep(object) || persistentObject(object)) {
      return true;
    }
    recordUnloadedPackMember(object, flight);
    return false;
  });
  worldPrunePackState(flightWorldContext(flight), flight);
}

function routePlacementRandom(seed: number, id: string): () => number {
  return randomStream(seed, `route-placement:${id}`);
}

/** Move only capitals inside the gap of an earlier kept capital; paged-in capitals come last. */
function settleResumedCapitals(content: GameContent, flight: FlightState): void {
  const kept: SpaceObject[] = [];
  const displaced: SpaceObject[] = [];
  for (const object of flight.objects.filter(capital)) {
    const crowded = kept.some(
      (other) =>
        worldDistance(flightWorldContext(flight), object, other) < enemySpacing(object, other),
    );
    (crowded ? displaced : kept).push(object);
  }
  // Kept capitals are fixed obstacles, so each displaced capital fails reservation and searches.
  if (displaced.length) {
    placeGuards(routePlacementRandom, content, displaced, flight);
  }
}

function relocateRouteGuards(content: GameContent, flight: FlightState): void {
  placeGuards(
    routePlacementRandom,
    content,
    flight.objects.filter(
      (object) =>
        object.kind === "enemy" &&
        persistentObject(object) &&
        object.hp > 0 &&
        (!object.enemy || (!enemyDefeated(object.enemy) && !object.enemy.salvaged)),
    ),
    flight,
  );
}

export { relocateRouteGuards as settleRouteEncounters };

/** Exact route-frigate identity also covers surviving followers without copying route IDs. */
function localGuardMember(flight: FlightState, guard: SpaceObject): boolean {
  const leader = guard.enemy?.escortOf
    ? (flight.objects.find((object) => object.id === guard.enemy!.escortOf) ??
      flight.world.notables[guard.enemy.escortOf])
    : guard;
  return leader?.enemy?.archetype === "frigate" && leader.routeId !== undefined;
}

function clearLocalGuardSummons(admitEnemy: FlightInput["admitEnemy"], flight: FlightState): void {
  if (!flight.summonedGuards) {
    return;
  }
  flight.summonedGuards = flight.summonedGuards.filter((id) => {
    const guard = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
    return (
      guard == null || (!localGuardMember(flight, guard) && admitEnemy?.(flight, guard) !== false)
    );
  });
  if (!flight.summonedGuards.length) {
    delete flight.summonedGuards;
  }
}

/** Navigation accepts canonical geometry validity but never selects or applies a home. */
function guardPatrolFrame(
  content: GameContent,
  flight: FlightState,
  guard: SpaceObject,
): StationGuardAnchor | undefined {
  if (guard.enemy?.archetype !== "frigate" || guard.routeId === undefined) {
    return undefined;
  }
  const context = questGuardPlacementContext(content, flight);
  const ports = questGuardHomePorts(context);
  const site = ports.resolveSite(flight, guard.routeId);
  const world = flightWorldContext(flight);
  if (!site || !ports.validHome(world, site, guard, guard.enemy.home)) {
    return undefined;
  }
  const anchor = questGuardAnchor(context, guard);
  return anchor ? { ...anchor, center: worldPoint(world, guard, anchor.center) } : undefined;
}

/** World units within which a ship already counts as touching a peer or exclusion zone. */
const CONTACT_SLACK = 0.5;

/**
 * A powered enemy's velocity for one movement substep (gameplay/ships.md "Keep moving"): a peer
 * or protected-area contact never stops it. It slides along the contact at least at `floor` speed, two ships head
 * on turn the same way round it and pass, wedged between peers it leaves along their mean contact
 * direction, and at a Phantom blockade's reach it turns along the limit.
 */
function keepClear(
  content: GameContent,
  flight: FlightState,
  blockade: boolean,
  floor: number,
  velocity: Vec,
  drift: Vec,
  dt: number,
  object: SpaceObject,
): Vec {
  const enemy = object.enemy!;
  // A ship pressing its request into a contact would otherwise slide ever slower.
  const speed = Math.max(Math.hypot(velocity.x, velocity.y), floor);
  if (!speed) {
    return velocity;
  }
  const world = flightWorldContext(flight);
  /** `velocity` without its component into `normal` at `speed`, else along it on `side`. */
  const slide = (side: number, normal: Vec, current: Vec): Vec => {
    const into = current.x * normal.x + current.y * normal.y;
    if (into >= 0 && (current.x || current.y)) {
      return current;
    }
    const along = { x: current.x - into * normal.x, y: current.y - into * normal.y };
    const size = Math.hypot(along.x, along.y);
    const course =
      size > speed / 2
        ? { x: along.x / size, y: along.y / size }
        : { x: -normal.y * side, y: normal.x * side };
    // Canonicalize zero on axis-aligned slides so JSON saves preserve the velocity.
    return { x: course.x * speed + 0, y: course.y * speed + 0 };
  };
  let next = velocity;
  const ahead = { x: object.x + (next.x + drift.x) * dt, y: object.y + (next.y + drift.y) * dt };
  /** Within `reach` of `other` after this step, or touching it already. */
  const touches = (other: SpaceObject, reach: number): boolean =>
    worldDistance(world, other, ahead) < reach ||
    worldDistance(world, other, object) <= reach + CONTACT_SLACK;
  // Peers and exclusion zones it would enter or already touches all count as contacts, so a
  // slide off one never runs into another.
  const normals = flight.objects.flatMap((other) => {
    if (other === object) {
      return [];
    }
    const zone = exclusionZoneRadius(content, other);
    const contact =
      zone !== null
        ? touches(other, zone + object.radius)
        : other.kind === "enemy" &&
          other.hp > 0 &&
          !other.enemy?.salvaged &&
          touches(other, enemySpacing(object, other));
    if (!contact) {
      return [];
    }
    const away = worldDelta(world, other, object);
    const size = Math.hypot(away.x, away.y);
    return size ? [{ x: away.x / size, y: away.y / size }] : [];
  });
  if (normals.length === 1) {
    // Head on, both ships turn the same way round the contact, so they pass rather than pair.
    next = slide(1, normals[0]!, next);
  } else if (normals.length > 1) {
    // Wedged between peers, it leaves along the mean of the contact normals.
    const out = normals.reduce((sum, normal) => ({ x: sum.x + normal.x, y: sum.y + normal.y }), {
      x: 0,
      y: 0,
    });
    const size = Math.hypot(out.x, out.y);
    next = size
      ? { x: (out.x / size) * speed, y: (out.y / size) * speed }
      : slide(1, normals[0]!, next);
  }
  if (blockade && !enemy.fleeing) {
    const offset = worldDelta(world, enemy.home, {
      x: object.x + (next.x + drift.x) * dt,
      y: object.y + (next.y + drift.y) * dt,
    });
    const reach = Math.hypot(offset.x, offset.y);
    if (reach >= PHANTOM_TUNING.blockadeReach && reach > 0) {
      next = slide(circlingSide(enemy), { x: -offset.x / reach, y: -offset.y / reach }, next);
    }
  }
  return next;
}

/**
 * When Ada comes within Talk range of a destination its guard still blocks (gameplay/rules.md
 * "Space encounters and feedback"), the guard is cued: a dormant retained guard loads. Quest
 * frigates and their surviving followers remain local to the exact site. Other blocking
 * encounters are summoned toward where Ada was cued, with the play-view handoff, until the
 * summons is released (releaseRemoteSummons). The cue event and stable marker identity are
 * unchanged.
 */
function cueGuards(
  content: GameContent,
  admitEnemy: FlightInput["admitEnemy"],
  flight: FlightState,
  events: FlightEvent[],
): void {
  const cued = flight.objects.filter(
    (object) =>
      object.kind === "destination" &&
      !flight.guardCues?.includes(object.id) &&
      worldDistance(flightWorldContext(flight), object, flight.player) <=
        content.tuning.talkRange &&
      routeBlocked(object.id, flight),
  );
  for (const destination of cued) {
    const id = destination.id;
    if (
      admitEnemy &&
      !stationPopulationObjects(flight).some(
        (guard) =>
          guard.routeId === id &&
          liveEnemy(guard) &&
          !guard.enemy?.disabled &&
          admitEnemy(flight, guard),
      )
    ) {
      continue;
    }
    (flight.guardCues ??= []).push(id);
    worldActivateRouteEncounter(flightWorldContext(flight), content, id, flight);
    const leaders = flight.objects.filter(
      (guard) => guard.routeId === id && admitEnemy?.(flight, guard) !== false,
    );
    leaders.forEach((leader) => activateFrigateEscorts(content, flight, leader));
    const ids = new Set(leaders.map((leader) => leader.id));
    for (const guard of flight.objects) {
      if (
        guard.kind === "enemy" &&
        !localGuardMember(flight, guard) &&
        (guard.routeId === destination.id ||
          (guard.enemy?.escortOf != null && ids.has(guard.enemy.escortOf))) &&
        guard.hp > 0 &&
        !guard.enemy?.disabled &&
        !flight.summonedGuards?.includes(guard.id) &&
        admitEnemy?.(flight, guard) !== false
      ) {
        (flight.summonedGuards ??= []).push(guard.id);
        (flight.guardSummons ??= {})[id] = flight.time;
        if (guard.enemy) {
          // It knows where Ada was cued, and tracks her only within its perception.
          guard.enemy.lastSeen = { ...flight.player };
          guard.enemy.lastSeenAge = 0;
        }
      }
    }
    events.push({ id: destination.id, type: "guardCue" });
  }
}

/**
 * Whether a point's centre is inside the current play view: `viewportWidth` wide at the 720x360
 * base's aspect around Ada, by the shortest wrapped image.
 */
function insidePlayView(viewportWidth: number, flight: FlightState, point: Vec): boolean {
  const view = { height: (viewportWidth * SCREEN.height) / SCREEN.width, width: viewportWidth };
  const image = worldPoint(flightWorldContext(flight), flight.player, point);
  return onScreen(view, flight.player, { radius: 0, x: image.x, y: image.y });
}

function phantomBlockade(galaxy: GalaxyNumber, object: SpaceObject): boolean {
  return galaxy === 6 && PHANTOM_DESTINATIONS.some((id) => id === object.routeId);
}

/** Whether a guard belongs to the cue of destination `cue`: its route guard or an escort of one. */
function cueMember(flight: FlightState, cue: string, guard: SpaceObject): boolean {
  if (guard.routeId === cue) {
    return true;
  }
  const leaderId = guard.enemy?.escortOf;
  const leader = leaderId
    ? (flight.objects.find((object) => object.id === leaderId) ?? flight.world.notables[leaderId])
    : undefined;
  return leader?.routeId === cue;
}

/**
 * A remote summons is released SUMMONS_RELEASE_SECONDS after its cue, or once Ada is
 * SUMMONS_RELEASE_DISTANCE from the cue point: each guard still summoned latches its return to
 * its site home, with no home rebase, and streams as usual again. The released cue re-arms once
 * Ada is out of Talk range, so her next approach cues it again.
 */
function releaseRemoteSummons(content: GameContent, flight: FlightState): void {
  const summons = flight.guardSummons;
  if (!summons) {
    return;
  }
  const world = flightWorldContext(flight);
  for (const [cue, at] of Object.entries(summons)) {
    const destination = flight.objects.find(
      (object) => object.kind === "destination" && object.id === cue,
    );
    const distance = destination ? worldDistance(world, destination, flight.player) : Infinity;
    if (at !== null) {
      if (flight.time - at < SUMMONS_RELEASE_SECONDS && distance < SUMMONS_RELEASE_DISTANCE) {
        continue;
      }
      summons[cue] = null;
      const summoned = (flight.summonedGuards ?? []).filter((id) => {
        const guard = flight.objects.find((object) => object.id === id);
        if (!guard?.enemy || !cueMember(flight, cue, guard)) {
          return true;
        }
        guard.enemy.engaged = false;
        guard.enemy.returning = true;
        guard.enemy.returnSeconds = 0;
        guard.enemy.pursuitSeconds = 0;
        return false;
      });
      if (summoned.length) {
        flight.summonedGuards = summoned;
      } else {
        delete flight.summonedGuards;
      }
    }
    if (distance > content.tuning.talkRange) {
      delete summons[cue];
      const cues = (flight.guardCues ?? []).filter((id) => id !== cue);
      if (cues.length) {
        flight.guardCues = cues;
      } else {
        delete flight.guardCues;
      }
    }
  }
  if (!Object.keys(summons).length) {
    delete flight.guardSummons;
  }
}

/**
 * A summoned guard holds fire until it is inside the current play view (insidePlayView), then
 * fights as usual; disabled, destroyed or gone, it is released too.
 */
function releaseSummonedGuards(viewportWidth: number, flight: FlightState): void {
  if (!flight.summonedGuards) {
    return;
  }
  flight.summonedGuards = flight.summonedGuards.filter((id) => {
    const guard = flight.objects.find((object) => object.id === id);
    if (!guard || guard.hp <= 0 || guard.enemy?.disabled) {
      return false;
    }
    if (!insidePlayView(viewportWidth, flight, guard)) {
      return true;
    }
    const context = flightWorldContext(flight);
    if (guard.enemy) {
      const { homeRadius } = enemyEquipmentDefinition(flight.galaxy, guard.enemy).pursuit;
      // Preserve the summons handoff before the separate in-fight blockade tether applies.
      const radius = homeRadius;
      // A remote summons starts its local fight here instead of immediately leashing back.
      if (
        worldDistance(context, guard.enemy.home, guard) >= radius ||
        worldDistance(context, guard.enemy.home, flight.player) > radius
      ) {
        guard.enemy.home = { x: guard.x, y: guard.y };
      }
    }
    return false;
  });
  if (!flight.summonedGuards.length) {
    delete flight.summonedGuards;
  }
}

const routeGuardPackContext = { combat, spawnEnemy };

const huntingPackContext = { combat, spawnEnemy };

export function placeHuntingPack(
  content: GameContent,
  packId: string,
  centre: Vec,
  count: number,
  flight: FlightState,
): void {
  placeFlightHuntingPack(huntingPackContext, content, packId, centre, count, flight);
}

export function ensureHuntingPacks(content: GameContent, flight: FlightState): void {
  ensureFlightHuntingPacks(huntingPackContext, content, flight);
}

function requiredSiteSpan(content: GameContent, reach: number): number {
  return Math.max(
    content.tuning.chunkSize * 2,
    content.tuning.flight.arrivalCalm +
      content.tuning.exclusionRadius +
      reach * 2 +
      ENEMY_AVOIDANCE.clearance,
  );
}

function routeArchetype(galaxy: GalaxyNumber, id: string): EnemyArchetype {
  return id === "holodisk" ? HOLODISKS.guard.leader : galaxy === 1 ? "frigate" : "capital";
}

export function ensureRouteEncounter(
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject | null {
  if (readRequiredRolePlan(flight, id)) {
    return null;
  }
  const existing = flight.objects.find(
    (object) => object.kind === "enemy" && object.routeId === id,
  );
  if (existing) {
    return existing;
  }
  if (
    isHeld(id, flight) ||
    Object.hasOwn(flight.world.notables, `route:${id}`) ||
    combat(flight).routeEncounters.includes(id)
  ) {
    return null;
  }
  const destination = flight.objects.find(
    (object) => object.kind === "destination" && object.id === id,
  );
  if (!destination) {
    return null;
  }
  const holodisk = id === "holodisk";
  const archetype = routeArchetype(flight.galaxy, id);
  if (archetype === "frigate" && flight.galaxy === 1 && !holodisk) {
    if (flight.requiredPlans) {
      const activated = activateRequiredRoute(content, id, flight);
      return activated.status === "created" || activated.status === "existing"
        ? activated.guard
        : null;
    }
    const guardId = `route:${id}`;
    const plan = planRequiredFrigate(content, flight, guardId, id);
    const guard = plan
      ? spawnQuestFrigateAt(content, flight, guardId, id, plan.leader, plan.support.length)
      : null;
    if (guard) {
      combat(flight).routeEncounters.push(id);
    }
    return guard;
  }
  worldActivateFlightRegion(flightWorldContext(flight), content, destination, flight);
  const radius = enemyCatalog[archetype].sizeRatio * content.tuning.flight.shipRadius;
  const heading = direction(worldDelta(flightWorldContext(flight), destination, flight.player));
  const approach = length(heading) ? heading : { x: 0, y: 1 };
  // Keep the initial hidden capital outside the strict placement boundary after rounding.
  const placementMargin =
    flight.galaxy === 3 && archetype === "capital" && planningRequiredWorld.has(flight) ? 0.01 : 0;
  const offset = content.tuning.exclusionRadius + radius + 120 + placementMargin;
  const point = { x: destination.x + approach.x * offset, y: destination.y + approach.y * offset };
  const object = spawnEnemy(content, flight, archetype, `route:${id}`, point);
  object.routeId = id;
  // Clear the guard footprint and leave the protected destination untouched.
  clearLayoutObjects(
    (other) =>
      other.kind === "destination" ||
      worldDistance(flightWorldContext(flight), other, point) > other.radius + radius + 20,
    flight,
  );
  canonicalObject(flight, object);
  flight.objects.push(object);
  if (holodisk) {
    guardPack(routeGuardPackContext, content, point, flight);
  }
  relocateRouteGuards(content, flight);
  installFrigateEscorts(content, flight, object);
  if (holodisk && object.enemy) {
    const ports = questGuardHomePorts(questGuardPlacementContext(content, flight));
    const home = ports.recoveryHome(flightWorldContext(flight), destination, object);
    if (home) {
      object.enemy.home = { x: home.x, y: home.y };
    }
  }
  combat(flight).routeEncounters.push(id);
  return object;
}

function requiredDestinationSpan(
  content: GameContent,
  id: string,
  baseSpan: number,
  flight: FlightState,
): number {
  const leaderReach = planningRequiredWorld.has(flight)
    ? questGuardFormationReach(questGuardPlacementContext(content, flight), [
        spawnEnemy(
          content,
          flight,
          routeArchetype(flight.galaxy, id),
          `route:${id}`,
          flight.player,
        ),
      ])
    : 0;
  // A new planned site's inward guard edge also stays outside the existing launch calm area.
  return planningRequiredWorld.has(flight) ? requiredSiteSpan(content, leaderReach) : baseSpan;
}

function clearDestinationLayout(
  content: GameContent,
  flight: FlightState,
  object: SpaceObject,
): void {
  clearLayoutObjects(
    (o) => o.kind === "destination" || clearOf(flight, content.tuning.exclusionRadius, object, o),
    flight,
  );
}

const destinationPlacement = {
  activateRequiredRoute,
  canonicalObject,
  clearDestinationLayout,
  generate,
  planningRequiredWorld,
  relocateRouteGuards,
  requiredDestinationSpan,
};

export function ensureDestination(
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject {
  return ensureFlightDestination(destinationPlacement, content, id, flight);
}

/** A seeded chapter site uses the same destination creation and protected-area clearance as exploration. */
export function ensureDestinationAt(
  content: GameContent,
  id: string,
  point: Vec,
  flight: FlightState,
): SpaceObject {
  return ensureFlightDestinationAt(destinationPlacement, content, id, point, flight);
}

/** Reposition an undiscovered encounter only while its old location is outside the generated near field. */
export function placeDestinationAhead(
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject {
  return placeFlightDestinationAhead(destinationPlacement, content, id, flight);
}

/** Optional world generation starts only after the caller has installed required reservations. */
export function populateFlight(
  content: GameContent,
  progress: Pick<GalaxyProgress, "known" | "requiredSites">,
  flight: FlightState,
): void {
  generate(content, flight.player, flight.galaxy === 2 && progress.known.includes("hub"), flight);
  for (const id of progress.known) {
    const point = progress.requiredSites?.[id];
    if (point) {
      ensureDestinationAt(content, id, point, flight);
    } else {
      ensureDestination(content, id, flight);
    }
  }
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
}

/** Initialize the authored chapter before optional generation without changing placement policy. */
export function populateRequiredChapterFlight(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  initialize: () => void,
): void {
  initializingRequiredChapter.add(flight);
  try {
    initialize();
  } finally {
    initializingRequiredChapter.delete(flight);
  }
  populateFlight(content, progress, flight);
}

/** Test the final site and rigid formation in a detached chart before committing that move. */
function placeWhirlpoolFormation(
  content: GameContent,
  projection: FlightState,
  site: SpaceObject,
  actors: readonly SpaceObject[],
  fixed = false,
): { site: SpaceObject; actors: readonly SpaceObject[] } | null {
  const world = flightWorldContext(projection);
  const reach = questGuardFormationReach(questGuardPlacementContext(content, projection), actors);
  const span = requiredSiteSpan(content, reach);
  const heading = direction(length(projection.facing) ? projection.facing : { x: 0, y: -1 });
  const fromLaunch = worldDelta(world, projection.player, site);
  // A site the whole search keeps beyond the launch span stays put and may move any way.
  const beyond = Math.hypot(fromLaunch.x, fromLaunch.y) - DESTINATION_SEARCH_REACH >= span;
  const distance = beyond
    ? 0
    : Math.max(0, span - fromLaunch.x * heading.x - fromLaunch.y * heading.y);
  const preferred = { x: site.x + heading.x * distance, y: site.y + heading.y * distance };
  const moving = new Set([site.id, ...actors.map(({ id }) => id)]);
  const occupants = [
    ...stationPopulationObjects(projection),
    ...Object.values(projection.requiredPlans ?? {}).flatMap((plan) => [
      plan.site,
      ...requiredPlanActors(plan),
    ]),
  ].filter(({ id }) => !moving.has(id));
  const placement = {
    ...projection,
    objects: occupants,
    world: { ...projection.world, notables: {} },
  };
  for (const point of fixed ? [site] : destinationCandidates(preferred)) {
    const retry = worldDelta(world, preferred, point);
    if (
      !fixed &&
      ((!beyond && retry.x * heading.x + retry.y * heading.y < 0) ||
        !destinationClear(content, placement, point) ||
        !storyPlaceSpaced(projection, site.id, point))
    ) {
      continue;
    }
    const delta = worldDelta(world, site, point);
    const shiftedSite = { ...site, ...point };
    canonicalObject(projection, shiftedSite);
    const shifted = actors.map((actor) => {
      const next = structuredClone(actor);
      for (const part of [next, next.enemy!.position, next.enemy!.home]) {
        part.x += delta.x;
        part.y += delta.y;
      }
      canonicalObject(projection, next);
      return next;
    });
    if (
      !stationFormationClear(
        questGuardPlacementContext(content, { ...placement, objects: [...occupants, shiftedSite] }),
        shifted,
      ) ||
      shifted.some(
        (actor) =>
          capital(actor) &&
          occupants.some(
            (other) =>
              capital(other) && worldDistance(world, actor, other) < enemySpacing(actor, other),
          ),
      )
    ) {
      continue;
    }
    return { actors: shifted, site: shiftedSite };
  }
  return null;
}

const sounderFormation = {
  ...routeGuardPackContext,
  actorFootprint,
  flightStart: FLIGHT_START,
  placeWhirlpoolFormation,
};

export function restoreWhirlpoolSounder(
  content: GameContent,
  actors: readonly SpaceObject[],
  flight: FlightState,
): void {
  restoreSounder(combat, content, actors, flight);
}

/** Reserve the existing G3 route roles on a detached world before optional population. */
export function planRequiredWhirlpoolRoutes(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  siteIds: readonly string[],
): void {
  const projection = structuredClone(flight);
  planningRequiredWorld.add(projection);
  try {
    const sites = siteIds
      .filter((id) => id !== "holodisk" && !readRequiredRolePlan(flight, id))
      .map((id) => {
        const point = progress.requiredSites?.[id];
        return point
          ? ensureDestinationAt(content, id, point, projection)
          : ensureDestination(content, id, projection);
      });
    for (const site of sites) {
      ensureRouteEncounter(content, site.id, projection);
    }
    const population = stationPopulationObjects(projection);
    const plans: RequiredRoleEncounterPlan[] = [];
    for (const site of sites) {
      const leader = population.find((actor) => actor.id === `route:${site.id}`)!;
      const actors = [leader];
      const placed = progress.requiredSites?.[site.id]
        ? { actors, site }
        : placeWhirlpoolFormation(content, projection, site, actors);
      if (!placed) {
        throw new RangeError(`No clear formation for required Whirlpool site ${site.id}`);
      }
      Object.assign(site, placed.site);
      for (const [index, actor] of actors.entries()) {
        Object.assign(actor, placed.actors[index]);
      }
      plans.push({
        actors,
        role: "whirlpool-capital",
        site,
      });
    }
    if (siteIds.includes("holodisk") && !readRequiredRolePlan(flight, "holodisk")) {
      const saved = progress.requiredSites?.holodisk;
      const site = saved
        ? ensureDestinationAt(content, "holodisk", saved, projection)
        : ensureDestination(content, "holodisk", projection);
      const sounder = planSounderFormation(
        sounderFormation,
        content,
        projection,
        site,
        saved !== undefined,
      );
      if (sounder) {
        plans.push(sounder);
      }
    }
    for (const plan of plans) {
      storeRequiredRolePlan(progress, flight, plan);
    }
  } finally {
    planningRequiredWorld.delete(projection);
  }
}

/** Future held buoy sites reserve geometry without adding actors, markers or population. */
function cartwheelSiteGeometry(flight: FlightState): readonly SpaceObject[] {
  if (flight.galaxy !== 2) {
    return [];
  }
  const hub =
    readRequiredRolePlan(flight, CARTWHEEL_STORY_SHIPS.station)?.site ??
    stationPopulationObjects(flight).find(
      (object) => object.kind === "destination" && object.id === CARTWHEEL_STORY_SHIPS.station,
    );
  if (!hub) {
    return [];
  }
  return cartwheelRequiredSites(flightWorldContext(flight), hub, ["miner", "visitors"]).map(
    (site) => ({ ...hub, ...site }),
  );
}

/** Cartwheel reserves its sole authored capital; held regulars are geometry-only sites. */
export function planRequiredCartwheelRoute(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  if (flight.galaxy !== 2 || readRequiredRolePlan(flight, CARTWHEEL_STORY_SHIPS.station)) {
    return;
  }
  const id = CARTWHEEL_STORY_SHIPS.station;
  const projection = structuredClone(flight);
  planningRequiredWorld.add(projection);
  try {
    const point = progress.requiredSites?.[id];
    const site = point
      ? ensureDestinationAt(content, id, point, projection)
      : ensureDestination(content, id, projection);
    if (
      progress.questComplete ||
      progress.known.includes(id) ||
      flight.combat?.routeEncounters.includes(id) ||
      Object.hasOwn(flight.world.notables, `route:${id}`)
    ) {
      ensureDestinationAt(content, id, site, flight);
      return;
    }
    const leader = ensureRouteEncounter(content, id, projection);
    if (!leader) {
      throw new Error("Required Cartwheel capital was not constructed");
    }
    storeRequiredRolePlan(progress, flight, { actors: [leader], role: "cartwheel-capital", site });
  } finally {
    planningRequiredWorld.delete(projection);
  }
}

/** Uses the same prevalidated full-state transfer as the other authored role plans. */
export function activateRequiredCartwheelRoute(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): boolean {
  return flight.galaxy === 2 && id === CARTWHEEL_STORY_SHIPS.station
    ? activateRequiredWhirlpoolRoute(content, progress, flight, id)
    : true;
}

/** Authored model eligibility transfers reserved full states once after geometry validation. */
export function activateRequiredWhirlpoolRoute(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): boolean {
  const plan = readRequiredRolePlan(flight, id);
  if (!plan) {
    return true;
  }
  const otherPlans = Object.values(flight.requiredPlans ?? {}).filter((entry) => entry !== plan);
  const projection = {
    ...flight,
    objects: [
      ...stationPopulationObjects(flight),
      plan.site,
      ...otherPlans.flatMap((entry) => [entry.site, ...requiredPlanActors(entry)]),
    ],
  };
  if (!stationFormationClear(questGuardPlacementContext(content, projection), plan.actors)) {
    return false;
  }
  const transferred = takeRequiredRolePlan(progress, flight, id);
  if (!transferred) {
    return false;
  }
  if (transferred.role === "whirlpool-sounder") {
    reserveWhirlpoolDiskSite(flight, transferred.site);
    restoreWhirlpoolSounder(content, transferred.actors, flight);
    return true;
  }
  for (const actor of [transferred.site, ...transferred.actors]) {
    canonicalObject(flight, actor);
    flight.objects.push(actor);
  }
  const state = combat(flight);
  state.routeEncounters.push(id);
  for (const actor of transferred.actors) {
    const pack = actor.enemy?.packId;
    if (pack) {
      state.initialPackSizes[pack] = (state.initialPackSizes[pack] ?? 0) + 1;
    }
  }
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  return true;
}

export function populateRequiredFlight(
  content: GameContent,
  progress: GalaxyProgress,
  siteIds: readonly string[],
  flight: FlightState,
): RequiredRoutePlanningResult {
  const result = planRequiredWorld(content, flight, siteIds, progress.requiredSites);
  if (result.status !== "planned") {
    return result;
  }
  for (const plan of result.plans) {
    const site = result.sites.find((candidate) => candidate.id === plan.siteId)!;
    storeRequiredPlan(progress, flight, { leader: plan.leader, site, support: [...plan.support] });
  }
  populateFlight(content, progress, flight);
  return result;
}

export function createFlight(
  content: GameContent,
  galaxy: GalaxyNumber,
  seed: number,
  progress: Pick<GalaxyProgress, "known">,
  loadout?: Loadout,
  encounterSeed?: number,
): FlightState {
  const flight = createUnpopulatedFlight(content, galaxy, seed, loadout, encounterSeed);
  populateFlight(content, progress, flight);
  return flight;
}

export function teleport(content: GameContent, target: string | Vec, flight: FlightState): boolean {
  if (flight.dangerFor > 0) {
    return false;
  }
  const point =
    typeof target === "string"
      ? flight.objects.find(
          (o) => (o.kind === "destination" || o.kind === "station") && o.id === target,
        )
      : target;
  if (!point) {
    return false;
  }
  beginFlightStep(flight);
  const arrival = { x: point.x, y: point.y };
  // Destinations and stations keep their calm arrival zones. A map waypoint can be the
  // centre of a pending encounter, so it gets arrival grace without changing the site's roster.
  if (typeof target === "string") {
    if (!arrivalPoints(flight).some((point) => point.x === arrival.x && point.y === arrival.y)) {
      flight.arrivals = [...(flight.arrivals ?? []), { ...arrival }];
    }
    clearLayoutObjects(
      (other) =>
        other.kind !== "enemy" ||
        worldDistance(flightWorldContext(flight), other, arrival) >=
          content.tuning.flight.arrivalCalm + other.radius,
      flight,
    );
  }
  generate(content, arrival, false, flight);
  flight.player = arrival;
  flight.velocity = { x: 0, y: 0 };
  flight.freshChunk = null;
  beginArrivalGrace(content, flight);
  const key = flightChunkKey(content, flight, arrival);
  markVisited(flight.visited, key);
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  return true;
}

/** Removes `amount` HP from Ada's shield unless she is protected (adaProtected). */
function damage(amount: number, flight: FlightState): void {
  if (adaProtected(flight)) {
    return;
  }
  flight.shield = Math.max(0, flight.shield - amount);
  flight.sinceDamage = 0;
}
/**
 * Whether an enemy presses Ada: engaged, neither returning nor fleeing, within its perception,
 * with targetable saying Ada is not protected (adaProtected).
 */
function presses(targetable: boolean, flight: FlightState, object: SpaceObject): boolean {
  const state = object.enemy;
  return (
    targetable &&
    state !== undefined &&
    state.engaged &&
    !state.returning &&
    !state.fleeing &&
    !state.disabled &&
    worldDistance(flightWorldContext(flight), object, flight.player) <=
      enemyEquipmentDefinition(flight.galaxy, state).perception
  );
}

/** Whether drones are near: a live enemy presses Ada, as the danger it sets measures. */
export function dronesNear(flight: FlightState): boolean {
  const targetable = !adaProtected(flight);
  return flight.objects.some(
    (object) => object.kind === "enemy" && object.hp > 0 && presses(targetable, flight, object),
  );
}

/**
 * Each enemy checks line of sight to Ada at 10 Hz, by its own age, and holds the last result
 * between checks in its saved state; nothing sees her beyond its perception, which needs no check.
 */
function enemySees(flight: FlightState, perception: number, object: SpaceObject): boolean {
  const world = flightWorldContext(flight);
  const state = object.enemy!;
  if (worldDistance(world, object, flight.player) > perception) {
    delete state.lineOfSight;
    return false;
  }
  const held = state.lineOfSight;
  if (held && held.age <= state.age && state.age - held.age < SIGHT_CHECK_SECONDS - 1e-9) {
    return held.clear;
  }
  const clear = !sceneryBlocksFlightSegment(sceneryResolution, world, flight, {
    clearance: 0,
    from: object,
    to: worldPoint(world, object, flight.player),
  });
  state.lineOfSight = { age: state.age, clear };
  return clear;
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
function offscreenStepDue(flight: FlightState, sliceDt: number, id: string): boolean {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  }
  const offset = ((hash >>> 0) % 1000) / 1000;
  const tick = (time: number) => Math.floor(time / OFFSCREEN_STEP_SECONDS + offset);
  return tick(flight.time) !== tick(flight.time - sliceDt);
}

function enemies(
  viewport: {
    readonly safeArea?: FlightInput["safeArea"];
    readonly viewportHeight: number;
    readonly viewportWidth: number;
  },
  content: GameContent,
  sliceDt: number,
  playerDisplacement: Vec,
  admitEnemy: FlightInput["admitEnemy"],
  flight: FlightState,
  events: FlightEvent[],
  shotDelays: Map<string, number>,
): ReadonlySet<SpaceObject> | undefined {
  // Once the flagship is salvaged Phantom's drones stand down: they patrol home and never fire.
  const standDown = flight.galaxy === 6 && flight.phantom?.phase === "salvaged";
  if (standDown) {
    flight.shots = flight.shots.filter((shot) => !shot.enemy);
    if (flight.pendingPellets) {
      flight.pendingPellets = flight.pendingPellets.filter(({ shot }) => !shot.enemy);
    }
    flight.mines = [];
    for (const object of flight.objects) {
      if (object.enemy) {
        object.enemy.engaged = false;
      }
    }
  }
  const aimVelocity = averageAimVelocity(sliceDt, flight);
  // The visible game area around Ada, inside the device-safe insets, whose edge caps each
  // preferred range.
  const gameArea = viewExtent(viewport, viewport.safeArea);
  // Powered-down hulks and exploration wrecks stay clear of combat steering and fire.
  const objects = flight.objects.filter(
    (object) =>
      object.kind === "enemy" &&
      object.hp > 0 &&
      !object.enemy?.salvaged &&
      !isExplorationWreck(flight, object),
  );
  let withheld: Set<SpaceObject> | undefined;
  for (const object of objects) {
    // Legacy saved ships gain canonical state without resetting their damage or identity.
    if (!object.enemy) {
      object.enemy = createEnemy(
        enemyCatalog.fighter,
        { archetype: "fighter", id: object.id, packId: null, phase: 0 },
        object,
      );
      object.enemy.hp = object.hp;
      // Its saved damage is not a fresh hit.
      object.enemy.tactic.integrity = enemyIntegrity(object.enemy);
    }
    if (admitEnemy?.(flight, object) === false) {
      (withheld ??= new Set()).add(object);
      // A previously engaged actor must also forget its last target or it can keep investigating.
      object.enemy.engaged = false;
      object.enemy.lastSeen = null;
    }
    // Hit circles follow the catalog, so saves from earlier sizes adopt the current ones.
    object.radius = enemyRadiusForFlight(
      flight,
      object.enemy,
      content.tuning.flight.shipRadius * ENEMY_SIZE_RATIOS[object.enemy.archetype],
    );
  }
  const loadedPeers = objects.flatMap((object) => (object.enemy ? [object.enemy] : []));
  const loadedPackMembers: Record<string, number> = Object.create(null);
  for (const peer of loadedPeers) {
    if (peer.hp > 0 && peer.packId !== null) {
      loadedPackMembers[peer.packId] = (loadedPackMembers[peer.packId] ?? 0) + 1;
    }
  }
  Object.freeze(loadedPackMembers);
  const peers = loadedPeers.filter((peer) => peer.hp > 0 && !peer.disabled);
  const visibility = new Map(
    objects.map(
      (object) =>
        [
          object.id,
          enemySees(
            flight,
            enemyEquipmentDefinition(flight.galaxy, object.enemy!).perception,
            object,
          ),
        ] as const,
    ),
  );
  const eligible = new Set(
    objects
      .filter((object) => {
        const definition = enemyEquipmentDefinition(flight.galaxy, object.enemy!);
        return (
          !withheld?.has(object) &&
          definition.aggression === "sight" &&
          visibility.get(object.id) &&
          !adaProtected(flight)
        );
      })
      .map((object) => object.id),
  );
  const admissions = worldRegionalEngagementAdmissions(
    hostileStationContext(flight),
    SPAWNER_POLICIES[flight.galaxy],
    requiredPopulation(flight),
    eligible,
    flight.player,
  );
  const activeSong = activePhantomSong(flight.phantom?.allies ?? []);
  let industrialAsteroids: ReturnType<typeof retaliatorAsteroidQuery> | undefined;
  const dormantPackMembers = worldRetainedPackMembers(flightWorldContext(flight), content, flight);
  const spotters: SpaceObject[] = [];
  // Navigation steers only around live rocks and debris, gathered once for every ship's query.
  const scenery = flight.objects.filter(
    (object) => object.hp > 0 && (object.kind === "rock" || object.kind === "debris"),
  );
  for (const object of objects) {
    const far =
      worldDistance(flightWorldContext(flight), object, flight.player) > OFFSCREEN_STEP_DISTANCE &&
      !object.enemy?.engaged &&
      earlyEncounterKind(flight.galaxy, object.id) === undefined &&
      object.enemy?.escortOf === null &&
      !phantomBlockade(flight.galaxy, object);
    if (far && !offscreenStepDue(flight, sliceDt, object.id)) {
      continue;
    }
    const dt = far ? OFFSCREEN_STEP_SECONDS : sliceDt;
    const state = object.enemy!;
    const wasEngaged = state.engaged;
    const base = enemyEquipmentDefinition(flight.galaxy, state);
    const blockade = phantomBlockade(flight.galaxy, object);
    const song = phantomSongSpeed(activeSong, object);
    const definition =
      song === 1
        ? base
        : { ...base, physics: { ...base.physics, maxSpeed: base.physics.maxSpeed * song } };
    const combatAllowed = !standDown && !withheld?.has(object);
    const targetable = combatAllowed && !adaProtected(flight);
    const summoned = combatAllowed && flight.summonedGuards?.includes(object.id) === true;
    const visible = visibility.get(object.id)!;
    const before = { x: object.x, y: object.y };
    const escortLeader =
      object.role === FRIGATE_ESCORT_ROLE
        ? flight.objects.find(
            (other) => other.id === state.escortOf && other.hp > 0 && !other.enemy?.disabled,
          )
        : undefined;
    // A summoned guard beyond its perception flies to where it last knew Ada to be.
    const approach = escortLeader
      ? frigateEscortStation(ROUTE_POSITION[flight.galaxy], escortLeader, state.phase)
      : summoned &&
          worldDistance(flightWorldContext(flight), object, flight.player) > definition.perception
        ? (state.lastSeen ?? flight.player)
        : flight.player;
    const industrialVariant = retaliatorVariant(state);
    const minerOffset =
      industrialVariant && MINING_HULLS.includes(industrialVariant)
        ? spacingRadius(ROUTE_POSITION[flight.galaxy], state) + ENEMY_KEEP_MOVING.edgeGap
        : null;
    const navigationQuery = worldNavigationQuery(
      {
        ...flightWorldContext(flight),
        drawnOf: (entry) => drawnOf(flight, entry),
        frameOf: (entry) => frameOf(flight, entry),
        // A miner checks its traced rock at the edge gap instead of the avoidance berths.
        ...(minerOffset !== null && state.miner?.rock
          ? { traced: { clearance: ENEMY_KEEP_MOVING.edgeGap / 2, id: state.miner.rock } }
          : {}),
      },
      scenery,
      definition,
      ROUTE_POSITION[flight.galaxy],
      { ...state, position: before, radius: object.radius },
    );
    const stationGuardAnchor = guardPatrolFrame(content, flight, object);
    const industrialBody = industrialVariant
      ? enemyPhysicalBody(ROUTE_POSITION[flight.galaxy], state)
      : null;
    const industrialInput =
      industrialVariant && definition.navigation && industrialBody
        ? { physicalReach: partsReach(worldParts(industrialBody)) }
        : undefined;
    const minerFacts =
      minerOffset !== null && definition.navigation
        ? minerInput(
            sceneryResolution,
            content,
            flight,
            () =>
              (industrialAsteroids ??= retaliatorAsteroidQuery(
                flightWorldContext(flight),
                content.tuning.chunkSize,
                flight.objects,
              )),
            minerOffset,
            object,
          )
        : undefined;
    // Small craft drift with a current; frigates, capitals and platforms are too heavy.
    const drift = DRIFT_PROOF.includes(state.archetype)
      ? { x: 0, y: 0 }
      : worldFlowAt(flightWorldContext(flight), flight.galaxy, object);
    const kind = earlyEncounterKind(flight.galaxy, object.id);
    if (kind === "hammer" && !state.earlyEncounter) {
      state.earlyEncounter = { kind, phase: "ready" };
    }
    if (
      kind === "crossbow" &&
      !state.earlyEncounter &&
      (state.engaged || admissions.has(object.id))
    ) {
      state.earlyEncounter = { elapsed: 0, kind };
    }
    const early = state.earlyEncounter;
    const lanceAvailable =
      early?.kind === "hammer" &&
      !state.disabled &&
      definition.hardpoints.some(
        (part) =>
          part.id === EARLY_LANCE_MOUNT &&
          part.kind === "weapon" &&
          part.fire.weapon === "chargedLance",
      ) &&
      state.hardpoints.some((part) => part.id === EARLY_LANCE_MOUNT);
    if (early?.kind === "hammer" && early.phase === "ready" && !lanceAvailable) {
      state.earlyEncounter = { kind: "hammer", phase: "complete" };
    }
    const manta = escortLeader?.id === WHIRLPOOL_CAPITAL_BOSS.id ? escortLeader : undefined;
    if (
      manta?.enemy &&
      !manta.enemy.earlyEncounter &&
      (manta.enemy.engaged || admissions.has(manta.id))
    ) {
      const escortPlan = planMantaEscorts(sceneryResolution, FLIGHT_START, flight, manta);
      if (escortPlan) {
        manta.enemy.earlyEncounter = { ...escortPlan, kind: "manta" };
      }
    }
    const mantaState = manta?.enemy?.earlyEncounter;
    const escort =
      manta && state.id === requiredFrigateEscortId(manta.id, 0)
        ? 0
        : manta && state.id === requiredFrigateEscortId(manta.id, 1)
          ? 1
          : undefined;
    const command =
      escort !== undefined && mantaState?.kind === "manta"
        ? mantaEscortCommand(mantaState, { escort, leader: manta! })
        : undefined;
    let firstTellDue = false;
    let lanceFailed = false;
    const allowAttack =
      kind === "crossbow"
        ? (attack: EnemyAttackOpportunity) =>
            crossbowAttack(
              { content, flight, viewportWidth: viewport.viewportWidth },
              object,
              attack,
            )
        : early?.kind === "hammer" && early.phase !== "complete"
          ? (attack: EnemyAttackOpportunity) => {
              const allowed =
                !firstTellDue &&
                hammerAllowsMount({ lanceAvailable, phase: early.phase }, attack.hardpointId);
              if (allowed && lanceAvailable && attack.hardpointId === EARLY_LANCE_MOUNT) {
                if (!length(attack.aim)) {
                  lanceFailed = true;
                  return false;
                }
                firstTellDue = true;
              }
              return allowed;
            }
          : escort !== undefined && mantaState?.kind === "manta"
            ? (attack: EnemyAttackOpportunity) =>
                mantaEscortMayFire(mantaState.elapsed + attack.delay, escort)
            : undefined;
    const intent = stepEnemy(
      definition,
      {
        ...flightWorldContext(flight),
        adaWidth: content.tuning.flight.shipRadius * 2,
        ...(allowAttack ? { allowAttack } : {}),
        dormantPackMembers,
        dt,
        enemyDrift: drift,
        engagementAdmitted: admissions.has(object.id),
        ...(command ? { escortTarget: command.target } : {}),
        initialPackSizes: combat(flight).initialPackSizes,
        lead: ENEMY_AIM.lead[ROUTE_POSITION[flight.galaxy]],
        loadedPackMembers,
        ...(minerFacts ? { miner: minerFacts } : {}),
        ...(navigationQuery ? { navigationQuery } : {}),
        packSpacing: SPAWNER_POLICIES[flight.galaxy].memberSpacing,
        peers,
        player: flight.player,
        playerDisplacement,
        playerVelocity: aimVelocity,
        ...(blockade ? { pursuitHomeRadius: PHANTOM_TUNING.blockadeReach } : {}),
        routePosition: ROUTE_POSITION[flight.galaxy],
        ...(industrialInput ? { retaliatorNavigation: industrialInput } : {}),
        ...(stationGuardAnchor ? { stationGuardAnchor } : {}),
        summoned,
        ...(summoned
          ? {
              summonTarget: guardApproach(
                flightWorldContext(flight),
                flight.objects.flatMap((other) => {
                  const radius = exclusionZoneRadius(content, other);
                  return radius === null ? [] : [{ radius, x: other.x, y: other.y }];
                }),
                approach,
                object,
              ),
            }
          : {}),
        targetable,
        view: gameArea,
        visibility: visible ? "visible" : "occluded",
      },
      { ...state, position: { x: object.x, y: object.y } },
    );
    const launchVelocity = { ...intent.velocity };
    object.enemy = intent.state;
    if (!wasEngaged && intent.state.engaged && !summoned && visible) {
      spotters.push(object);
    }
    if (lanceFailed) {
      object.enemy.earlyEncounter = { kind: "hammer", phase: "complete" };
    }
    if (intent.effects.defeated) {
      queueHostileStationReward(flight, events, object, content);
      destroyEnemy(object, flight);
      events.push({ id: object.id, type: "enemyDestroyed" });
      continue;
    }
    let velocity = intent.velocity;
    // Only a ship under power slides along a peer or a limit; one coasting keeps to its physics.
    const powered =
      definition.navigation !== null && !intent.effects.disabled && !intent.effects.movementStopped;
    // Enemies bounce off scenery by the same rule as Ada; exclusion zones and peers still block.
    const { sceneryRecoil, sceneryRestitution } = content.tuning.flight;
    const onContact = (normal: Vec, surface: Vec): void => {
      velocity = bounce(sceneryRestitution, sceneryRecoil, normal, surface, velocity);
      object.enemy!.velocity = { ...velocity };
    };
    const steps = Math.max(
      1,
      Math.ceil((Math.hypot(velocity.x + drift.x, velocity.y + drift.y) * dt) / 4),
    );
    for (let i = 0; i < steps; i++) {
      if (powered) {
        velocity = keepClear(
          content,
          flight,
          Boolean(blockade),
          definition.physics.maxSpeed * intent.effects.thrust * ENEMY_KEEP_MOVING.minimumShare,
          velocity,
          drift,
          dt / steps,
          object,
        );
      }
      object.enemy.velocity = { ...velocity };
      /** A live peer blocks `point`, unless the move takes the ships apart. */
      const peerBlocks = (point: Vec): boolean =>
        flight.objects.some(
          (other) =>
            other !== object &&
            exclusionZoneRadius(content, other) === null &&
            other.kind === "enemy" &&
            other.hp > 0 &&
            !other.enemy?.salvaged &&
            worldDistance(flightWorldContext(flight), other, point) < enemySpacing(object, other) &&
            worldDistance(flightWorldContext(flight), other, point) <=
              worldDistance(flightWorldContext(flight), other, object),
        );
      // A powered ship sliding along a contact moves on both axes at once, since one axis of a
      // slide alone closes on the peer.
      const sliding =
        powered &&
        !peerBlocks({
          x: object.x + ((velocity.x + drift.x) * dt) / steps,
          y: object.y + ((velocity.y + drift.y) * dt) / steps,
        });
      for (const axis of ["x", "y"] as const) {
        const point = { x: object.x, y: object.y };
        point[axis] += ((velocity[axis] + drift[axis]) * dt) / steps;
        if (blockade && !object.enemy.fleeing) {
          const offset = worldDelta(flightWorldContext(flight), object.enemy.home, point);
          const reach = length(offset);
          if (reach > PHANTOM_TUNING.blockadeReach) {
            point.x = object.enemy.home.x + (offset.x / reach) * PHANTOM_TUNING.blockadeReach;
            point.y = object.enemy.home.y + (offset.y / reach) * PHANTOM_TUNING.blockadeReach;
          }
        }
        const blocked =
          needleChannelContains({ radius: object.radius }, flight, point) ||
          flight.objects.some((other) => {
            const zone = exclusionZoneRadius(content, other);
            const reach = worldDistance(flightWorldContext(flight), other, point);
            // A ship already inside a zone's edge, pushed there by scenery, may still move out.
            return (
              other !== object &&
              zone !== null &&
              reach < zone + object.radius &&
              reach <= worldDistance(flightWorldContext(flight), other, object)
            );
          }) ||
          (!sliding && peerBlocks(point));
        if (!blocked) {
          object[axis] = point[axis];
        } else {
          object.enemy.velocity[axis] = 0;
        }
      }
      const point = { x: object.x, y: object.y };
      const hull = enemyHull(object.enemy, ROUTE_POSITION[flight.galaxy]);
      resolveScenery(
        sceneryResolution,
        flight,
        (obstacle, position, frame, drawn) =>
          hull
            ? worldSceneryBodyContact(
                flightWorldContext(flight),
                obstacle,
                position,
                hull,
                frame,
                0,
                drawn,
              )
            : worldSceneryContact(
                flightWorldContext(flight),
                obstacle,
                position,
                object.radius,
                frame,
                drawn,
              ),
        onContact,
        point,
      );
      object.x = point.x;
      object.y = point.y;
    }
    canonicalPosition(flight, object);
    object.enemy.position = { x: object.x, y: object.y };
    // A closing hull impact damages both ships at most once per SHIP_IMPACT_SECONDS.
    if (
      bounceShips(content, flight, object) &&
      flight.time - (flight.lastShipImpact ?? -Infinity) >= SHIP_IMPACT_SECONDS - 1e-9
    ) {
      flight.lastShipImpact = flight.time;
      damage(SHIP_IMPACT_DAMAGE, flight);
      hit(content, SHIP_IMPACT_DAMAGE, null, object, flight, events);
      if (object.hp <= 0 || object.enemy.surrendered) {
        continue;
      }
    }
    const rings = new Map<number, Vec[]>();
    // A Multi-Laser volley's bolts share their delay and muzzle, and draw as one fan.
    const volley = (fire: (typeof intent.fire)[number]) =>
      `${fire.delay}:${fire.origin.x}:${fire.origin.y}`;
    const fans = new Map<string, number>();
    for (const fire of intent.fire) {
      if (fire.weapon === "multiLaser" && fire.projectile === "bolt") {
        fans.set(volley(fire), (fans.get(volley(fire)) ?? 0) + 1);
      }
    }
    for (const fire of intent.fire) {
      const amount = content.tuning.flight.playerShotDamage * fire.damageRatio;
      const shared = enemyOnly(fire.weapon) ? null : weaponAt(fire.weapon, fire.level);
      if (fire.projectile === "beam") {
        const beam = chargeEnemyBeam(
          amount,
          enemyWeaponReach(fire.weapon) ?? 0,
          before,
          fire,
          object.id,
          flight,
        );
        if (
          beam &&
          beam.kind === "lance" &&
          beam.hardpointId === EARLY_LANCE_MOUNT &&
          (firstTellDue || early?.kind === "crossbow")
        ) {
          rememberEarlyLance(object, beam, "started");
        }
        continue;
      }
      if (fire.projectile === "mine") {
        layMine(amount, fire, object.id, flight);
        continue;
      }
      if (fire.weapon === "ringBurst") {
        rings.set(fire.delay, [...(rings.get(fire.delay) ?? []), fire.origin]);
      }
      const id = `shot:${flight.nextId++}`;
      // A shared weapon keeps its range, fade and blast whoever fires it.
      const lifetime = content.tuning.flight.enemyProjectileLifetime;
      const launch = planEnemyProjectile(
        {
          baseLifetime: lifetime,
          definition: shared,
          inheritedVelocity: launchVelocity,
        },
        fire,
      );
      const shot: Shot = {
        ...fire.origin,
        ...launch,
        damage: amount,
        effectFamily: impactFamily(fire.weapon),
        enemy: true,
        ...(fire.weapon === "ringBurst" ? { enemyWeapon: "ringBurst" as const } : {}),
        ...(fire.weapon === "multiLaser" && (fans.get(volley(fire)) ?? 0) > 1
          ? { fan: { count: fans.get(volley(fire))!, origin: { ...fire.origin } } }
          : {}),
        hitIds: [],
        id,
        piercing: false,
        projectile: fire.projectile,
      };
      if (fire.weapon === "scattershot" && fire.delay >= dt) {
        (flight.pendingPellets ??= []).push({ delay: fire.delay, shot });
      } else {
        shotDelays.set(id, fire.delay);
        flight.shots.push(shot);
      }
    }
    for (const [delay, origins] of rings) {
      recordRingEmission(
        delay,
        before,
        origins,
        content.tuning.flight.shipRadius * definition.sizeRatio,
        flight,
      );
    }
  }
  alertPacks(flight, objects, spotters, withheld);
  return withheld;
}

/**
 * When one pack member spots Ada, every live member of its encounter within the pack alert
 * radius of it wakes with it, heading for where the spotter saw her.
 */
function alertPacks(
  flight: FlightState,
  objects: readonly SpaceObject[],
  spotters: readonly SpaceObject[],
  withheld: ReadonlySet<SpaceObject> | undefined,
): void {
  const world = flightWorldContext(flight);
  for (const spotter of spotters) {
    const pack = spotter.enemy?.packId;
    if (!pack || !spotter.enemy?.lastSeen) {
      continue;
    }
    for (const member of objects) {
      const state = member.enemy;
      if (
        member === spotter ||
        !state ||
        member.hp <= 0 ||
        state.engaged ||
        state.disabled ||
        state.returning ||
        state.fleeing ||
        state.packId === null ||
        encounterOf(state.packId) !== encounterOf(pack) ||
        withheld?.has(member) ||
        enemyEquipmentDefinition(flight.galaxy, state).aggression !== "sight" ||
        worldDistance(world, member, spotter) > PACK_ALERT_RADIUS
      ) {
        continue;
      }
      state.engaged = true;
      state.lastSeen = { ...spotter.enemy.lastSeen };
      state.lastSeenAge = 0;
      state.pursuitSeconds = 0;
    }
  }
}

const shots = createProjectileStep({ blast, damage, scenery: sceneryResolution, strike });

const offeredEarlyEncounterCue = new WeakSet<FlightState>();

function earlyLeader(flight: FlightState): SpaceObject | undefined {
  const id =
    flight.galaxy === 1
      ? SUNFLOWER_CAPITAL_BOSS.id
      : flight.galaxy === 3
        ? WHIRLPOOL_CAPITAL_BOSS.id
        : flight.galaxy === 4
          ? NEEDLE_CADENCE.id
          : undefined;
  return id ? flight.objects.find((object) => object.id === id) : undefined;
}

export function activeCrossbowSector(flight: FlightState) {
  const owner = flight.galaxy === 4 ? earlyLeader(flight) : undefined;
  const state = owner?.enemy?.earlyEncounter;
  return owner && state?.kind === "crossbow" && !owner.enemy?.disabled
    ? crossbowFrame(flight, owner, state.elapsed)
    : undefined;
}

/** How far along a line from `origin` the first live obstacle stops it, within `range`. */
function obstacleStop(
  origin: Vec,
  direction: Vec,
  range: number,
  flight: FlightState,
  halfWidth: number = BEAM.halfWidth,
): number {
  let stop = range;
  for (const object of flight.objects) {
    if (SCENERY.includes(object.kind) && object.hp > 0 && !rockPassing(object)) {
      const entry = sceneryEntry(
        flight,
        origin,
        direction,
        stop,
        frameOf(flight, object),
        drawnOf(flight, object),
        object,
        halfWidth,
      );
      stop = entry === null ? stop : Math.min(stop, entry);
    }
  }
  return stop;
}

const enemyBeamContact = { crossbowFrame, damage, obstacleStop, touchesAda };

export function stepFlight(
  content: GameContent,
  dt: number,
  input: FlightInput,
  flight: FlightState,
  freshTravel?: FreshTravel,
): FlightEvent[] {
  beginFlightStep(flight);
  reducedMotions.set(flight, input.reducedMotion ?? false);
  const events: FlightEvent[] = [];
  if (!Number.isFinite(dt) || dt <= 0 || flight.shield <= 0) {
    return events;
  }
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  // Settle capitals that the region sync just paged in from dormant chunks.
  settleResumedCapitals(content, flight);
  const admitEnemy: FlightInput["admitEnemy"] =
    flight.galaxy === 2 && (input.cartwheelHubKnown || flight.cartwheelMiningPatrol)
      ? (state, actor) =>
          cartwheelPatrolAdmits(state, actor) && input.admitEnemy?.(state, actor) !== false
      : input.admitEnemy;
  clearLocalGuardSummons(admitEnemy, flight);
  const ship = shipTuning(ECONOMY, content, flight.levels);
  const oreBefore = flight.shieldOreSpent ?? 0;
  let remaining = dt;
  while (remaining > 1e-9 && flight.shield > 0) {
    const slice = Math.min(remaining, SIMULATION_STEP_SECONDS);
    remaining -= slice;
    flight.time += slice;
    flight.sinceDamage += slice;
    generate(content, flight.player, input.cartwheelHubKnown === true, flight);
    // A rock over a point of interest collides with nothing this slice (gameplay/rules.md).
    updateRockPassage(
      flightSpawnRules(flight).gap,
      content.tuning.chunkSize * 2,
      input.pointsOfInterest ?? [],
      flight,
    );
    moveDebris(debrisMotion, content, slice, events, flight);
    const playerBeforeMove = movePilot(
      pilotScenery,
      content,
      slice,
      input,
      events,
      flight,
      freshTravel,
    );
    worldSyncFlightRegion(flightWorldContext(flight), content, flight);
    if (warnCartwheelPatrol(flight)) {
      events.push({ type: "cartwheelPatrolWarning" });
    }
    const aiming = length(input.aim) > 0.01;
    if (aiming) {
      flight.facing = turnToward(slice, ship.physics.aimTurnSeconds, input.aim, flight.facing);
      settleAda(sceneryResolution, content, flight);
    }
    ageFlashes(slice, flight);
    flight.fireCooldown = Math.max(0, flight.fireCooldown - slice);
    if (!aiming && input.turn) {
      const facing = flight.facing;
      flight.facing = turnToward(
        slice,
        towing(flight, ship.physics).turnSeconds,
        { x: -facing.y * input.turn, y: facing.x * input.turn },
        facing,
      );
      settleAda(sceneryResolution, content, flight);
    }
    if ((input.fire ?? aiming) && flight.fireCooldown <= 0) {
      firePlayerWeapon(
        weaponReleaseContact,
        content,
        input.viewportWidth ?? SCREEN.width,
        flight.facing,
        flight,
        events,
      );
    }
    const shotDelays = new Map<string, number>();
    const viewportWidth = input.viewportWidth ?? SCREEN.width;
    const withheld = enemies(
      {
        ...(input.safeArea ? { safeArea: input.safeArea } : {}),
        viewportHeight: input.viewportHeight ?? SCREEN.height,
        viewportWidth,
      },
      content,
      slice,
      worldDelta(flightWorldContext(flight), playerBeforeMove, flight.player),
      admitEnemy,
      flight,
      events,
      shotDelays,
    );
    clearNeedleEnemies(flight);
    const earlyOwner = earlyLeader(flight);
    const earlyCue = earlyOwner?.enemy?.earlyEncounter;
    if (
      earlyOwner &&
      earlyCue &&
      earlyOwner.hp > 0 &&
      !earlyOwner.enemy?.disabled &&
      !offeredEarlyEncounterCue.has(flight) &&
      earlyEncounterCueDue(earlyCue)
    ) {
      offeredEarlyEncounterCue.add(flight);
      events.push({ encounter: earlyCue.kind, id: earlyOwner.id, type: "earlyEncounterCue" });
    }
    restoreEarlyLance(flight, earlyOwner);
    if (flight.phantom?.phase !== "salvaged") {
      stepEnemyBeams(enemyBeamContact, content, slice, viewportWidth, flight);
      stepRingEmissions(slice, flight);
    }
    const earlyTiming = earlyOwner?.enemy?.earlyEncounter;
    if (earlyOwner?.enemy && (earlyTiming?.kind === "manta" || earlyTiming?.kind === "crossbow")) {
      earlyOwner.enemy.earlyEncounter = { ...earlyTiming, elapsed: earlyTiming.elapsed + slice };
    }
    if (flight.phantom?.allies.length) {
      const allyMotion = {
        accelerationSeconds: leveledValue(
          PHANTOM_TUNING.allyAccelerationSeconds,
          Math.floor(flight.levels.engine),
        ),
        maxSpeed: ship.physics.maxSpeed,
      };
      for (const intent of stepPhantomAllies(allyMotion, slice, flight, flight.phantom.allies)) {
        const aim = direction(worldDelta(flightWorldContext(flight), intent.from, intent.target));
        releaseFriendlyVolley(
          strike,
          undefined,
          impactFamily(intent.weapon),
          content,
          weaponAt(intent.weapon, intent.level),
          intent.from,
          aim,
          viewportWidth,
          flight,
          events,
        );
      }
    }
    releasePendingPellets(strike, content, slice, flight, events, shotDelays);
    shots(content, slice, flight, events, shotDelays);
    stepMines(damage, slice, flight);
    stepWrecks(content, slice, input.reducedMotion ?? false, flight);
    for (const object of flight.objects) {
      if (object.kind === "hazard" && touchesAda(flight, object, object.radius)) {
        object.cooldown = Math.max(0, (object.cooldown ?? 0) - slice);
        if (!object.cooldown) {
          damage(content.tuning.hazardDamage, flight);
          object.cooldown = content.tuning.flight.damageInterval;
        }
      }
      if (object.kind !== "pickup" || object.hp <= 0) {
        continue;
      }
      stepPickup(content, ship, slice, flight, events, object);
    }
    for (const object of flight.objects) {
      if (object.hp <= 0) {
        worldRecordObjectRemoval(flightWorldContext(flight), content, object, flight);
      }
    }
    flight.objects = flight.objects.filter((o) => o.hp > 0);
    // A hit can wake an enemy after its AI step. Keep damage, but do not admit reserve combat.
    if (withheld) {
      for (const object of withheld) {
        if (object.enemy?.engaged) {
          object.enemy.engaged = false;
        }
      }
    }
    flight.dangerFor = inDanger(content, viewportWidth, flight) ? flight.dangerFor + slice : 0;
    rechargeShield(ship, slice, flight);
    if (flight.shield <= 0) {
      events.push({ type: "depleted" });
    }
  }
  if (flight.topology) {
    canonicalPosition(flight, flight.player);
    for (const object of flight.objects) {
      canonicalObject(flight, object);
    }
    for (const mine of flight.mines) {
      canonicalPosition(flight, mine);
    }
  }
  const orePaid = (flight.shieldOreSpent ?? 0) - oreBefore;
  if (orePaid > 0) {
    events.push({ amount: orePaid, total: flight.shieldOreSpent!, type: "shieldOreSpent" });
  }
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  releaseRemoteSummons(content, flight);
  releaseSummonedGuards(input.viewportWidth ?? SCREEN.width, flight);
  cueGuards(content, admitEnemy, flight, events);
  for (const object of flight.objects) {
    if (
      object.kind === "destination" &&
      // The hidden relay's discovery is committed when the encounter resolves.
      object.id !== ANDROMEDA_REDACT.relayId &&
      !routeBlocked(object.id, flight) &&
      worldDistance(flightWorldContext(flight), object, flight.player) <= content.tuning.talkRange
    ) {
      events.push({ id: object.id, type: "discovered" });
    }
    if (
      object.kind === "station" &&
      worldDistance(flightWorldContext(flight), object, flight.player) <=
        ECONOMY.station.discoveryRadius
    ) {
      events.push({ id: object.id, type: "stationDiscovered" });
    }
  }
  return events;
}
