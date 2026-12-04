import { randomStream } from "@andornaut/game-kit/runtime/random";

import { ANDROMEDA_PLACES } from "../../data/andromeda.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import {
  type EnemyArchetype,
  enemyCatalog,
  FRIGATE_ESCORT_COUNT,
} from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { HOLODISKS } from "../../data/holodisks.ts";
import { LANDMARK_TUNING } from "../../data/jobs.ts";
import { PHANTOM_TUNING } from "../../data/phantom.ts";
import { SUMMONS_RELEASE_DISTANCE, SUMMONS_RELEASE_SECONDS } from "../../data/ranges.ts";
import { SCREEN } from "../../data/screen.ts";
import { SIMULATION_STEP_SECONDS } from "../../data/simulation.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import { TARGET_MARKER_RANGE } from "../../data/targetMarkers.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { BEAM, weaponAt } from "../../data/weaponCatalog.ts";
import { enemyDefeated } from "../ai/index.ts";
import { cartwheelPatrolAdmits, warnCartwheelPatrol } from "../cartwheel/patrol/index.ts";
import { onScreen } from "../conversations.ts";
import { earlyEncounterCueDue } from "../earlyEncounterRuntime.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import {
  type ProceduralPoi,
  type ProceduralPoiOpportunityEligibility,
  proceduralPoisNear,
} from "../proceduralPois.ts";
export { rollEncounter } from "../encounterRoll.ts";

import { settlementsNear } from "../andromeda/places/index.ts";
import { selectCartwheelClaimField } from "../cartwheel/claim/index.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { createFrigateEscorts, requiredFrigateEscortId } from "../frigateEscorts.ts";
import {
  beginFlightStep,
  escortPackId,
  liveEnemy,
  persistentObject,
  worldActivateFlightRegion,
  worldActivateRouteEncounter,
  worldRecordObjectRemoval,
  worldSyncFlightRegion,
} from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import {
  hostileStationContext,
  materializeHostileStation,
  type PlannedHostileStation,
  type StationMaterialization,
} from "../hostileStations/placement/index.ts";
import type { NeedleCadencePlacement } from "../needle/routePlan/index.ts";
import { stepPhantomAllies } from "../phantom/allies/index.ts";
import { phantomFutureFlagshipGeometry } from "../phantom/reservations/index.ts";
import { questGuardFormationReach, questGuardHomePorts } from "../questGuardPlacement.ts";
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
import { requiredWorldPopulation } from "../requiredWorldReservations.ts";
import { rockPassing, updateRockPassage } from "../rockPassage.ts";
import { routeGuardEvidence } from "../routeGuardEvidence.ts";
import {
  stationFormationClear,
  type StationPlacementContext,
} from "../stations/formation/index.ts";
import { impactFamily } from "../weaponImpacts.ts";
import {
  canonicalPosition,
  flightWorldContext,
  periodicWorldGrid,
  segmentDistance,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  worldCellsNear,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import { touchesAda } from "./adaContactQueries.ts";
import { sceneryEntry } from "./beamContact.ts";
import { crossbowFrame } from "./crossbow.ts";
import { inBattle, inDanger } from "./danger.ts";
import { moveDebris } from "./debrisMotion.ts";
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
import { stepWrecks, wreckId } from "./destruction.ts";
import { restoreEarlyLance, stepEnemyBeams } from "./enemyBeams.ts";
import { movementSpeedFraction, shipSpeedFraction, towing } from "./handling.ts";
import { hit } from "./hitResolution.ts";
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
import { stepMines } from "./mines.ts";
import { stepPickup } from "./pickups.ts";
import { flightChunkKey, type FreshTravel, movePilot } from "./pilotMovement.ts";
import { fireBeam } from "./playerBeam.ts";
import { stepRingEmissions } from "./ringEmissions.ts";
import { capital, enemySpacing, placeGuards } from "./routeGuardPlacement.ts";
import {
  guardPack,
  routeBlocked,
  type RouteGuardPlanResult,
  routeGuardPlanResult,
} from "./routeGuards.ts";
import { adaContact, adaSceneryContact, bumpAda, settleAda } from "./shipContact.ts";
import { firePlayerWeapon, releaseFriendlyVolley, releasePendingPellets } from "./weaponRelease.ts";
import {
  planSounderFormation,
  reserveWhirlpoolDiskSite,
  restoreWhirlpoolSounder as restoreSounder,
} from "./whirlpoolSounder.ts";

export { activateRouteEncounter, syncFlightRegion } from "../geography.ts";

import { landmarkSites } from "../landmarks.ts";
import { clearNeedleEnemies } from "../needle/contact/index.ts";
import { worldOreFieldsNear } from "../oreFields.ts";
import { rechargeShield } from "../shieldRecharge.ts";
import { direction, turnToward } from "../shipPhysics.ts";
import { worldFitsEncounter, worldSpawnerStage } from "../spawn/encounters/index.ts";
import { flightStationContext, worldStationById, worldStationsNear } from "../stations/index.ts";
import type {
  FlightEvent,
  FlightInput,
  FlightState,
  GalaxyProgress,
  RequiredRoleEncounterPlan,
  SpaceObject,
  Vec,
} from "../types.ts";
import { leveledValue, shipTuning } from "../upgrades.ts";
import { markVisited, visitedChunk } from "../visited.ts";
import { enemies } from "./enemyStep.ts";
import {
  arrivalPoints,
  combat,
  damage,
  drawnOf,
  FLIGHT_START,
  frameOf,
  length,
  pendingRequiredRoutes,
  projectileScenery,
  questGuardPlacementContext,
  reducedMotions,
  requiredPopulation,
  SCENERY,
  sceneryResolution,
  shots,
  strike,
} from "./flightShared.ts";
import {
  actorFootprint,
  andromedaRelaySites,
  canonicalObject,
  claimedOreFields,
  clearLayoutObjects,
  clearOf,
  clearOfExclusionZones,
  flightSpawnRules,
  generatedChunks,
  initializingRequiredChapter,
  offeredEncounterRandoms,
  pinnedEncounterRandoms,
  placeStation,
  planningRequiredWorld,
  requiredFootprintClear,
  spawnEnemy,
  spawnMemos,
} from "./placement.ts";
import { generate, generateChunks, placeOreField, platformFreeFields } from "./worldGeneration.ts";
export {
  bounceShips,
  OFFSCREEN_STEP_DISTANCE,
  OFFSCREEN_STEP_SECONDS,
  questGuardPlacementContext,
} from "./flightShared.ts";
export { PLATFORM_FACING } from "./worldGeneration.ts";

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

const debrisMotion = { ...projectileScenery, bumpAda };

const weaponReleaseContact = {
  fireBeam: fireBeam.bind(undefined, { hit, scenery: sceneryResolution }),
  strike,
};
const pilotScenery = {
  contactOf: adaContact,
  onContact: adaSceneryContact,
  resolution: sceneryResolution,
};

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

/**
 * Generates the ordinary chunks around a point away from Ada, as her own travel would, so planned
 * story geometry can be checked against their terrain before she reaches it. Nothing retained is
 * activated there, and no encounter cell rolls.
 */
export function generateChunksAround(content: GameContent, point: Vec, flight: FlightState): void {
  generateChunks(content, point, flight);
}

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

/** The chunks a flight's spawn memo holds. */
export function flightSpawnMemoSize(flight: FlightState): number {
  return spawnMemos.get(flight)?.size ?? 0;
}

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
