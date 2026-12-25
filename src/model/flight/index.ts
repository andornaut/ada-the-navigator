import { isPositive } from "@andornaut/game-kit/runtime/json";

import {
  ANDROMEDA_REDACT,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import { type EnemyArchetype, STORY_FRIGATE_ESCORT_COUNT } from "../../data/enemyCatalog.ts";
import { PHANTOM_TUNING } from "../../data/phantom.ts";
import { SUMMONS_RELEASE_DISTANCE, SUMMONS_RELEASE_SECONDS } from "../../data/ranges.ts";
import { SCREEN } from "../../data/screen.ts";
import { SIMULATION_STEP_SECONDS } from "../../data/simulation.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { BEAM, weaponAt } from "../../data/weaponCatalog.ts";
import { viewExtent } from "../ai/index.ts";
import { cartwheelPatrolAdmits, warnCartwheelPatrol } from "../cartwheel/patrol/index.ts";
import { currentSpeedScale } from "../currents.ts";
import { earlyEncounterCueDue } from "../earlyEncounterRuntime.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { disengageHull } from "../enemyHullRecovery.ts";
import { onScreen } from "../viewport.ts";

export { rollEncounter } from "../encounterRoll.ts";

import {
  beginFlightStep,
  liveEnemy,
  worldActivateFlightRegion,
  worldActivateRouteEncounter,
  worldRecordObjectRemoval,
  worldSyncFlightRegion,
} from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import {
  materializeHostileStation,
  type PlannedHostileStation,
  type StationMaterialization,
} from "../hostileStations/placement/index.ts";
import { stepPhantomAllies } from "../phantom/allies/index.ts";
import { phantomFutureFlagshipGeometry } from "../phantom/reservations/index.ts";
import type { Pieces } from "../pieces.ts";
import { storeRequiredPlan } from "../requiredEncounterPlans.ts";
import { updateRockPassage } from "../rockPassage.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import { impactFamily } from "../weaponImpacts.ts";
import {
  canonicalPosition,
  flightWorldContext,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import { touchesAda } from "./adaContactQueries.ts";
import { sceneryEntry } from "./beams/beamContact.ts";
import { restoreEarlyLance, stepEnemyBeams } from "./beams/enemyBeams.ts";
import { fireBeam } from "./beams/playerBeam.ts";
import { crossbowCycle, crossbowFrame, crossbowPath } from "./crossbow.ts";
import { inBattle, inDanger } from "./danger.ts";
import { moveDebris } from "./debrisMotion.ts";
import { stepWrecks, wreckId } from "./destruction.ts";
import { enemyRelease, flightAudio, setAudibleView, takeFlightAudio } from "./flightAudio.ts";
import { engineThrust, movementSpeedFraction, shipSpeedFraction, towing } from "./handling.ts";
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
  startAwaitedGrace,
} from "./lifecycle.ts";
import { stepMines } from "./mines.ts";
import { stepPickup } from "./pickups.ts";
import { flightChunkKey, type FreshTravel, movePilot, stopPilot } from "./pilotMovement.ts";
import { stepRingEmissions } from "./ringEmissions.ts";
import { capital, enemySpacing, placeGuards } from "./routeGuardPlacement.ts";
import { routeBlocked, type RouteGuardPlanResult, routeGuardPlanResult } from "./routeGuards.ts";
import {
  ADA_CONTACT_REACH,
  adaContact,
  adaSceneryContact,
  bumpAda,
  settleAda,
} from "./shipContact.ts";
import { firePlayerWeapon, releaseFriendlyVolley, releasePendingPellets } from "./weaponRelease.ts";
import { reserveWhirlpoolDiskSite } from "./whirlpoolSounder.ts";

export { activateRouteEncounter, syncFlightRegion } from "../geography.ts";
export { type FlightAudio, takeFlightAudio } from "./flightAudio.ts";

import { FIRST_STORY_PLACES } from "../../data/firstStoryPlace.ts";
import { magnitude } from "../../lib/index.ts";
import { clearNeedleEnemies } from "../needle/contact/index.ts";
import { rechargeShield } from "../shieldRecharge.ts";
import { direction, turnToward } from "../shipPhysics.ts";
import { flightStationContext, worldStationById } from "../stations/index.ts";
import type {
  FlightEvent,
  FlightInput,
  FlightState,
  GalaxyProgress,
  SpaceObject,
} from "../types.ts";
import { leveledValue, shipTuning } from "../upgrades.ts";
import { markVisited } from "../visited.ts";
import { enemies } from "./enemyStep.ts";
import { firstStorySites } from "./firstStoryPlace.ts";
import {
  arrivalPoints,
  combat,
  damage,
  drawnOf,
  frameOf,
  pendingRequiredRoutes,
  projectileScenery,
  reducedMotions,
  requiredPopulation,
  SCENERY,
  sceneryResolution,
  shots,
  strike,
} from "./flightShared.ts";
import {
  canonicalObject,
  clearLayoutObjects,
  clearOf,
  flightSpawnRules,
  initializingRequiredChapter,
  offeredEncounterRandoms,
  pinnedEncounterRandoms,
  placeStation,
  spawnEnemy,
  spawnMemos,
} from "./placement.ts";
import {
  ensureDestination,
  ensureDestinationAt,
  installFrigateEscorts,
  planRequiredWorld,
  relocateRouteGuards,
  type RequiredRoutePlanningResult,
  routePlacementRandom,
} from "./requiredRoutes.ts";
import { meetFirstView, shipNearView } from "./viewEntry.ts";
import { generate, generateChunks, generatePieces } from "./worldGeneration.ts";
export {
  admitRedactEncounter,
  holdCartwheelClaimField,
  openCartwheelClaimField,
  placeCartwheelClaim,
  placeExplorationSite,
  placeNeedleCadence,
  placeSunflowerCapitalBoss,
  planRedactEncounter,
  reserveAndromedaRelaySite,
  sunflowerBossCache,
} from "./encounterPlacement.ts";
export {
  bounceShips,
  OFFSCREEN_STEP_DISTANCE,
  OFFSCREEN_STEP_SECONDS,
  questGuardPlacementContext,
} from "./flightShared.ts";
export { oreFieldClear } from "./placement.ts";
export {
  activateRequiredRolePlan,
  activateRequiredRoute,
  ensureDestination,
  ensureDestinationAt,
  ensureRememberedDestination,
  ensureRouteEncounter,
  placeDestinationAhead,
  planRequiredCartwheelRoute,
  planRequiredFrigate,
  planRequiredRouteReservations,
  planRequiredWhirlpoolRoutes,
  planRequiredWorld,
  questFrigateHome,
  type RequiredFrigatePlan,
  requiredGuardSupport,
  type RequiredRouteActivation,
  type RequiredRoutePlanningResult,
  restoreWhirlpoolSounder,
  spawnQuestFrigateAt,
  whirlpoolRoutePieces,
} from "./requiredRoutes.ts";
export { PLATFORM_FACING, platformEscortIds, sitePlatformId } from "./worldGeneration.ts";

export { wreckId };
export type { EnemyBeam } from "../enemyBeamState.ts";
export { explorationWreckId, explorationWreckSite } from "../explorationWrecks.ts";
export { pickupTouched } from "./adaContactQueries.ts";
export { activeEnemyBeams } from "./beams/enemyBeams.ts";
export { dockFlight, inDockRange, undockFlight } from "./berth.ts";
export { recoverExplorationWreck, salvage, salvageTarget } from "./destruction.ts";
export { drawFirstStorySite } from "./firstStoryPlace.ts";
export {
  arrivalGraceActive,
  beginArrivalGrace,
  createUnpopulatedFlight,
  type Loadout,
} from "./lifecycle.ts";
export { carryPickup } from "./pickups.ts";
export { activeRingEmissions, type RingEmission } from "./ringEmissions.ts";
export { BUMP_DAMAGE } from "./shipContact.ts";
export { meetFirstView } from "./viewEntry.ts";
export { routeBlocked, type RouteGuardPlanResult, routeGuardPlanResult };
export {
  clearWhirlpoolDiskSite,
  retireLegacyWhirlpoolDiskGuard,
  whirlpoolSounderActor,
  whirlpoolSounderIdle,
  whirlpoolSounderPursues,
} from "./whirlpoolSounder.ts";
export { reserveWhirlpoolDiskSite };
export { engineThrust, inBattle, inDanger, movementSpeedFraction, shipSpeedFraction, towing };
export {
  activeBeamFlashes,
  activeBlastFlashes,
  activeProjectileImpacts,
  activeProvocationPulses,
  activeWeaponImpacts,
  type BeamFlash,
  BLAST_FLASH_SECONDS,
  type BlastFlash,
  drawnBeamFlash,
  type ProjectileImpact,
  type ProvocationPulse,
} from "./impactFeedback.ts";

const debrisMotion = { ...projectileScenery, bumpAda };

const weaponReleaseContact = {
  fireBeam: fireBeam.bind(undefined, { hit, scenery: sceneryResolution }),
  strike,
};
const pilotScenery = {
  contactOf: adaContact,
  contactReach: ADA_CONTACT_REACH,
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
  for (const retained of Object.values(flight.world.notables)) {
    if (retained?.enemy?.escortOf === leader.id) {
      worldActivateFlightRegion(flightWorldContext(flight), content, retained, flight);
    }
  }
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
  installFrigateEscorts(content, flight, STORY_FRIGATE_ESCORT_COUNT, object);
  return object;
}

/** The capitals already settled since they loaded: one that flies near another later stays put. */
const settledCapitals = new WeakSet<SpaceObject>();

/**
 * Whether a capital that has just loaded may move to keep its gap: an ambient one that Ada can
 * neither see nor fight. A required guard or named boss keeps its home.
 */
function movableCapital(flight: FlightState, object: SpaceObject): boolean {
  const enemy = object.enemy!;
  return (
    !settledCapitals.has(object) &&
    object.persistent !== true &&
    object.routeId === undefined &&
    !enemy.engaged &&
    !enemy.returning &&
    enemy.lastSeen === null &&
    !flight.summonedGuards?.includes(object.id) &&
    !shipNearView(flight, object)
  );
}

/** Moves each capital that has just loaded inside the gap of another, if it may move. */
function settleLoadedCapitals(content: GameContent, flight: FlightState): void {
  const capitals = flight.objects.filter(capital);
  const loaded = capitals.filter((object) => movableCapital(flight, object));
  const kept = capitals.filter((object) => !loaded.includes(object));
  const displaced: SpaceObject[] = [];
  for (const object of loaded) {
    const crowded = kept.some(
      (other) =>
        worldDistance(flightWorldContext(flight), object, other) < enemySpacing(object, other),
    );
    (crowded ? displaced : kept).push(object);
  }
  for (const object of capitals) {
    settledCapitals.add(object);
  }
  // Kept capitals are fixed obstacles, so each displaced capital fails reservation and searches.
  if (displaced.length) {
    placeGuards(routePlacementRandom, content, displaced, flight);
  }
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

/** Optional world generation starts only after the caller has installed required reservations. */
export function populateFlight(
  content: GameContent,
  progress: Pick<GalaxyProgress, "known" | "requiredSites">,
  flight: FlightState,
): void {
  generate(content, flight.player, flight.galaxy === 2 && progress.known.includes("hub"), flight);
  placeKnownDestinations(content, progress, flight);
}

/** `populateFlight` in pieces. */
export function* populateFlightPieces(
  content: GameContent,
  progress: Pick<GalaxyProgress, "known" | "requiredSites">,
  flight: FlightState,
): Pieces {
  yield* generatePieces(
    content,
    flight.player,
    flight.galaxy === 2 && progress.known.includes("hub"),
    flight,
  );
  yield;
  placeKnownDestinations(content, progress, flight);
}

function placeKnownDestinations(
  content: GameContent,
  progress: Pick<GalaxyProgress, "known" | "requiredSites">,
  flight: FlightState,
): void {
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

/** `populateRequiredChapterFlight` in pieces. */
export function* populateRequiredChapterPieces(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  initialize: Pieces,
): Pieces {
  initializingRequiredChapter.add(flight);
  try {
    yield* initialize;
  } finally {
    initializingRequiredChapter.delete(flight);
  }
  yield;
  yield* populateFlightPieces(content, progress, flight);
}

export function populateRequiredFlight(
  content: GameContent,
  progress: GalaxyProgress,
  siteIds: readonly string[],
  flight: FlightState,
): RequiredRoutePlanningResult {
  const result = reserveRequiredFlight(content, progress, siteIds, flight);
  if (result.status === "planned") {
    populateFlight(content, progress, flight);
  }
  return result;
}

/** `populateRequiredFlight` in pieces. */
export function* populateRequiredFlightPieces(
  content: GameContent,
  progress: GalaxyProgress,
  siteIds: readonly string[],
  flight: FlightState,
): Pieces<RequiredRoutePlanningResult> {
  const result = reserveRequiredFlight(content, progress, siteIds, flight);
  if (result.status === "planned") {
    yield;
    yield* populateFlightPieces(content, progress, flight);
  }
  return result;
}

function reserveRequiredFlight(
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
  return result;
}

/** First story places a blocked launch tries before it fails. */
const REPLAN_DRAWS = 8;

/**
 * Plans undiscovered sites again without their remembered positions, for a launch those
 * positions block. Only a plan that succeeds replaces them, all together; a blocked one changes
 * nothing. Sites outside `siteIds`, and the `held` one, keep their positions.
 */
export function replanRequiredFlight(
  content: GameContent,
  progress: GalaxyProgress,
  siteIds: readonly string[],
  flight: FlightState,
  held?: string,
): RequiredRoutePlanningResult {
  const kept = Object.fromEntries(
    Object.entries(progress.requiredSites ?? {}).filter(
      ([id]) => id === held || !siteIds.includes(id),
    ),
  );
  const first = FIRST_STORY_PLACES[flight.galaxy];
  const draws =
    first !== undefined && siteIds.includes(first) && first !== held
      ? firstStorySites(content, flight)
      : [null];
  let result: RequiredRoutePlanningResult = { siteId: siteIds[0]!, status: "blocked" };
  let tries = REPLAN_DRAWS;
  for (const point of draws) {
    if (point === undefined) {
      continue;
    }
    const replanned: GalaxyProgress = {
      ...progress,
      requiredSites: { ...kept, ...(point ? { [first!]: point } : {}) },
    };
    result = populateRequiredFlight(content, replanned, siteIds, flight);
    if (result.status === "planned") {
      progress.requiredSites = replanned.requiredSites!;
      break;
    }
    if (--tries === 0) {
      break;
    }
  }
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
  for (const object of flight.objects) {
    disengageHull(content, flight, object, true);
  }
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
  stopPilot(flight);
  flight.freshChunk = null;
  beginArrivalGrace(content, flight);
  const key = flightChunkKey(content, flight, arrival);
  markVisited(flight.visited, key);
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  meetFirstView(content, flight);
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
  flight: FlightState,
  origin: Vec,
  direction: Vec,
  range: number,
  halfWidth: number = BEAM.halfWidth,
): number {
  let stop = range;
  for (const object of flight.objects) {
    if (SCENERY.includes(object.kind) && object.hp > 0) {
      const entry = sceneryEntry(
        flight,
        origin,
        direction,
        stop,
        frameOf(flight, object),
        drawnOf(flight, object),
        halfWidth,
        object,
      );
      stop = entry === null ? stop : Math.min(stop, entry);
    }
  }
  return stop;
}

const enemyBeamContact = { crossbowFrame, crossbowPath, damage, obstacleStop, touchesAda };

/**
 * Fires Ada's weapon as often in a long slice as in short ones: its cooldown runs down in steps of
 * SIMULATION_STEP_SECONDS, and a shot from a later one starts that much later.
 */
function stepPlayerWeapon(
  content: GameContent,
  slice: number,
  firing: boolean,
  viewportWidth: number,
  flight: FlightState,
  events: FlightEvent[],
  shotDelays: Map<string, number>,
): void {
  const steps = Math.max(1, Math.round(slice / SIMULATION_STEP_SECONDS));
  const step = slice / steps;
  for (let index = 0; index < steps; index++) {
    flight.fireCooldown = Math.max(0, flight.fireCooldown - step);
    if (!firing || flight.fireCooldown > 0) {
      continue;
    }
    const delay = index * step;
    const held = new Set(flight.shots);
    const waiting = new Set(flight.pendingPellets);
    firePlayerWeapon(weaponReleaseContact, content, viewportWidth, flight.facing, flight, events);
    if (delay > 0) {
      for (const shot of flight.shots) {
        if (!held.has(shot)) {
          shotDelays.set(shot.id, delay);
        }
      }
      for (const pellet of flight.pendingPellets ?? []) {
        if (!waiting.has(pellet)) {
          pellet.delay += delay;
        }
      }
    }
  }
}

export function stepFlight(
  content: GameContent,
  dt: number,
  input: FlightInput,
  flight: FlightState,
  freshTravel?: FreshTravel,
): FlightEvent[] {
  beginFlightStep(flight);
  takeFlightAudio(flight);
  reducedMotions.set(flight, input.reducedMotion ?? false);
  const events: FlightEvent[] = [];
  if (!isPositive(dt) || flight.shield <= 0) {
    return events;
  }
  startAwaitedGrace(content, input.move, flight);
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  settleLoadedCapitals(content, flight);
  const admitEnemy: FlightInput["admitEnemy"] =
    flight.galaxy === 2 && (input.cartwheelHubKnown || flight.cartwheelMiningPatrol)
      ? (state, actor) =>
          cartwheelPatrolAdmits(state, actor) && input.admitEnemy?.(state, actor) !== false
      : input.admitEnemy;
  clearLocalGuardSummons(admitEnemy, flight);
  const ship = shipTuning(ECONOMY, content, flight.levels);
  const criticalShield = ship.shieldMax * 0.1;
  const currentScale = currentSpeedScale(ship.physics.maxSpeed);
  const viewportWidth = input.viewportWidth ?? SCREEN.width;
  const viewport = {
    ...(input.safeArea ? { safeArea: input.safeArea } : {}),
    viewportHeight: input.viewportHeight ?? SCREEN.height,
    viewportWidth,
  };
  setAudibleView(viewExtent(viewport, input.safeArea), flight);
  const oreBefore = flight.shieldOreSpent ?? 0;
  let remaining = dt;
  while (remaining > 1e-9 && flight.shield > 0) {
    const slice = input.wholeStep ? remaining : Math.min(remaining, SIMULATION_STEP_SECONDS);
    remaining -= slice;
    const shieldAtStart = flight.shield;
    flight.time += slice;
    flight.sinceDamage += slice;
    generate(content, flight.player, input.cartwheelHubKnown === true, flight, input);
    // A rock over a point of interest collides with nothing inside its footprint this slice
    // (gameplay/rules.md).
    updateRockPassage(
      flightSpawnRules(flight).gap,
      content.tuning.chunkSize * 2,
      input.pointsOfInterest ?? [],
      flight,
    );
    moveDebris(debrisMotion, content, slice, events, flight, input, currentScale);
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
    const aiming = magnitude(input.aim) > 0.01;
    if (aiming) {
      flight.facing = turnToward(slice, ship.physics.aimTurnSeconds, input.aim, flight.facing);
      settleAda(sceneryResolution, content, flight);
    }
    ageFlashes(slice, flight);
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
    const playerTravel = worldDelta(flightWorldContext(flight), playerBeforeMove, flight.player);
    const shotDelays = new Map<string, number>();
    stepPlayerWeapon(
      content,
      slice,
      input.fire ?? aiming,
      viewportWidth,
      flight,
      events,
      shotDelays,
    );
    const withheld = enemies(
      viewport,
      content,
      slice,
      playerTravel,
      admitEnemy,
      input.pursueUnseen,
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
      if (flight.enemyBeams?.length) {
        stepEnemyBeams(enemyBeamContact, content, flight, slice, viewportWidth, (id) => {
          const source = flight.objects.find((object) => object.id === id);
          if (source && liveEnemy(source) && !withheld?.has(source)) {
            enemyRelease(viewExtent(viewport, input.safeArea), flight, source);
          }
        });
      }
      stepRingEmissions(slice, flight);
    }
    const earlyTiming = earlyOwner?.enemy?.earlyEncounter;
    if (earlyOwner?.enemy && earlyTiming?.kind === "manta") {
      earlyOwner.enemy.earlyEncounter = { ...earlyTiming, elapsed: earlyTiming.elapsed + slice };
    } else if (earlyOwner?.enemy && earlyTiming?.kind === "crossbow") {
      earlyOwner.enemy.earlyEncounter = crossbowCycle(flight, earlyOwner, slice);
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
    shots(content, slice, flight, events, shotDelays, playerTravel);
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
    const shieldBeforeRecharge = flight.shield;
    // The slice advances the timer before combat. Only admitted damage resets it to zero.
    if (
      flight.sinceDamage === 0 &&
      shieldBeforeRecharge > 0 &&
      shieldBeforeRecharge <= criticalShield
    ) {
      flight.secondWindPending = true;
    }
    rechargeShield(ship, slice, flight);
    if (shieldAtStart > criticalShield && flight.shield > 0 && flight.shield <= criticalShield) {
      flightAudio(flight).criticalShield = true;
    }
    if (flight.shield <= 0) {
      delete flight.secondWindPending;
      events.push({ type: "depleted" });
    } else if (
      flight.secondWindPending &&
      shieldBeforeRecharge < ship.shieldMax &&
      flight.shield === ship.shieldMax
    ) {
      delete flight.secondWindPending;
      events.push({ type: "shieldRecoveredFromCritical" });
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
