import {
  hasFiniteFields,
  isFiniteNumber,
  isNonEmptyString,
  isNonnegative,
  isNonnegativeSafeInteger,
  isRecord,
} from "@andornaut/game-kit/runtime/json";
import { keysOf } from "@andornaut/game-kit/runtime/records";

import {
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  ANDROMEDA_STATION_TOPICS,
} from "../data/andromeda.ts";
import { CRYSTAL_FLAGS, type CrystalFlag } from "../data/asteroidCatalog.ts";
import { BOSS_MOVE_KINDS } from "../data/bossMoves.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { deliveryDestination } from "../data/destinations.ts";
import { ECONOMY, upgradeLevelCap } from "../data/economy.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { enemyActorAvailable, isEnemyActorKind } from "../data/enemyActors.ts";
import {
  AMBIENT_PACK_PREFIX,
  type HeavyHullProfile,
  isHeavyHullProfile,
  PHANTOM_FLAGSHIP_ID,
  wreckEnemyId,
} from "../data/enemyIdentity.ts";
import { ENEMY_KEEP_MOVING } from "../data/enemyNavigation.ts";
import { isPlatformWeapon, type PlatformWeapon } from "../data/enemySignatures.ts";
import { enemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { HUNTING_PACKS } from "../data/galaxyFeatures.ts";
import { CHART_SALE_REMINDER_SECONDS, STATION_JOB_TYPES } from "../data/jobs.ts";
import { NEEDLE, NEEDLE_CHAIN, NEEDLE_PLACES } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { ALLY_VISITS } from "../data/projectAllies.ts";
import { galaxyProjects } from "../data/projects.ts";
import { REMATCHES } from "../data/rematches.ts";
import { STATION_WELCOMES } from "../data/stationCopy.ts";
import { OVERNIGHT_SLEEP } from "../data/storybook.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { GalaxyNumber, GameContent, Vec, WeaponLevel } from "../data/types.ts";
import { FINAL_UPGRADE_LEVEL } from "../data/upgradeLevels.ts";
import { WEAPON_CATALOG } from "../data/weaponCatalog.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import {
  BOSS_MOVE_PHASES,
  enemyDefeated,
  FIGHTER_MANOEUVRES,
  HEAVY_MANOEUVRES,
  RETALIATOR_MANOEUVRES,
} from "../model/ai/index.ts";
import { settlementById } from "../model/andromeda/places/index.ts";
import { validAndromedaProgress } from "../model/andromeda/state/index.ts";
import {
  validHostileStationEncounters,
  validHostileStationSites,
} from "../model/hostileStations/index.ts";
import {
  ACTIVE_CHUNK_RADIUS,
  type AmmoCounts,
  type AnyRequiredEncounterPlan,
  ASTEROID_SHAPES,
  BEAM_TIMING,
  canReplayEarthChapter,
  capHull,
  chunkCoordinates,
  clampAmmo,
  currentPage,
  dropRetiredExplorationSites,
  type EconomyState,
  encounterOf,
  type FlightState,
  type GalaxyProgress,
  type GameSave,
  type GameState,
  holodisksHeld,
  isCartwheelDockingTalkPage,
  isLandmark,
  layoutContext,
  liveEnemy,
  markerObjectTracked,
  onSale,
  openingScene,
  persistentObject,
  type PersistentWorldState,
  projectFunded,
  readStoryCursor,
  type RequiredEncounterPlan,
  requiredPlanConsistent,
  requiredPlanObjects,
  type RequiredRoleEncounterPlan,
  requiredRolePlanConsistent,
  resolutionScene,
  resolveStoryScene,
  SAVE_VERSION,
  type SaveRestore,
  shipTuning,
  type SpaceObject,
  stationShopRows,
  stationStock,
  storyBossOver,
  storyLeadPlaces,
  UPGRADE_WEAPONS,
  type UpgradeLevels,
  validActivity,
  validAllyVisit,
  validCartwheelApproach,
  validExplorationSites,
  validExplorationState,
  validExploredRecord,
  validFriendProgress,
  validGalaxyGeography,
  validMarkerActors,
  validMetAllies,
  validMinedOre,
  validStoryCraft,
  validTargetKnowledge,
  validVisitedPages,
  worldOreFieldsNear,
} from "../model/index.ts";
import { readNeedleChapterProgress, validNeedleFlight } from "../model/needle/state/index.ts";
import { pendingPhantomEncounterUnshared } from "../model/phantom/pending/index.ts";
import {
  dropRetiredChatter,
  validAllyWing,
  validPhantomFlight,
  validPhantomProgress,
} from "../model/phantom/state/index.ts";
import {
  STATION_RESTOCK_SECONDS,
  STATION_SHOP,
  type StationOffer,
  type StationRestockState,
} from "../model/stations/commerce/index.ts";
import { HUB_STATION, namesSavedStation } from "../model/stations/index.ts";
import {
  CURRENT_FLIGHT_TOPOLOGY,
  flightWorldContext,
  type LayoutContext,
  periodicWorldGrid,
  validFlightTopology,
  worldCellKey,
} from "../model/world/index.ts";
import { achievementState } from "./achievementState.ts";
import { dropRetiredWorldContent } from "./retiredWorldContent.ts";

function validEarthAnswers(content: GameContent, galaxy: GalaxyNumber, value: unknown): boolean {
  if (value === undefined) {
    return true;
  }
  if (!isRecord(value) || !content.chapters[galaxy]) {
    return false;
  }
  return Reflect.ownKeys(value).every((key) => {
    if (key !== "opening" && key !== "resolution") {
      return false;
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    const scene =
      key === "opening" ? openingScene(content, galaxy) : resolutionScene(content, galaxy);
    const branch: unknown = descriptor?.value;
    return (
      descriptor?.enumerable === true &&
      typeof branch === "string" &&
      scene.pages.find(({ id }) => id === key)?.choices?.some(({ next }) => next === branch)
    );
  });
}

function guidedCalf(value: unknown): boolean {
  return (
    isRecord(value) &&
    vector(value) &&
    vector(value.velocity) &&
    typeof value.following === "boolean"
  );
}
function vector(value: unknown): value is Vec {
  return (
    hasFiniteFields(["x", "y"], value) &&
    Math.abs(value.x) <= Number.MAX_SAFE_INTEGER / 2 &&
    Math.abs(value.y) <= Number.MAX_SAFE_INTEGER / 2
  );
}
function pendingEnemyBeam(value: unknown): boolean {
  if (
    !isRecord(value) ||
    (value.kind !== "phaser" && value.kind !== "lance") ||
    !isFiniteNumber(value.age) ||
    value.age >= BEAM_TIMING[value.kind].fires ||
    !isFiniteNumber(value.damage) ||
    value.damage <= 0 ||
    !isFiniteNumber(value.range) ||
    value.range < 0 ||
    (value.kind === "phaser" && value.range === 0) ||
    !vector(value.direction) ||
    !vector(value.end) ||
    !vector(value.muzzle) ||
    !vector(value.offset) ||
    (typeof value.hardpointId !== "string" &&
      !(value.kind === "phaser" && value.hardpointId === null)) ||
    typeof value.ownerId !== "string" ||
    !isFiniteNumber(value.volley) ||
    !Number.isSafeInteger(value.volley) ||
    value.volley < 0 ||
    typeof value.stopped !== "boolean" ||
    value.fired !== false ||
    value.drawn !== null ||
    value.impact !== undefined
  ) {
    return false;
  }
  const direction = value.direction as Vec;
  return Math.abs(Math.hypot(direction.x, direction.y) - 1) < 1e-9;
}

/** A saved FlightTrack, with no key its kind does not carry. */
function validTrack(value: unknown): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const id = isNonEmptyString(value.id);
  const keys = Object.keys(value);
  switch (value.kind) {
    case "story":
      return keys.length === 1;
    case "quest":
      return (
        id &&
        (value.station === undefined || typeof value.station === "string") &&
        keys.every((key) => key === "kind" || key === "id" || key === "station")
      );
    case "point":
      return (
        id &&
        (value.waypoint === undefined || value.waypoint === true) &&
        keys.every((key) => key === "kind" || key === "id" || key === "waypoint")
      );
    default:
      return false;
  }
}

function strings(value: unknown): boolean {
  return Array.isArray(value) && Array.from(value).every((v) => typeof v === "string");
}
const destinationIds: Record<number, readonly string[]> = {
  1: ["growers", "workshop", "salvagers"],
  2: ["hub", "miner", "visitors"],
  3: ["whale", "family", "holodisk"],
  4: NEEDLE_PLACES,
  5: [ANDROMEDA_PLACES.beacon, ANDROMEDA_PLACES.pip, ...ANDROMEDA_LOST_SHIPS],
  6: PHANTOM_DESTINATIONS,
};
function validCartwheelPatrol(value: unknown, time: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.plan) || !Array.isArray(value.actors)) {
    return false;
  }
  const { actors, plan, warnedAt } = value;
  const { allocationId, anchor, approach, bypass, coverIds, fieldId, homes } = plan;
  return (
    typeof allocationId === "string" &&
    allocationId.startsWith("pack:") &&
    actors.length >= 1 &&
    actors.length <= 4 &&
    actors.every((id, index) => id === `${allocationId}:${index}`) &&
    typeof fieldId === "string" &&
    fieldId.startsWith("ore:") &&
    Array.isArray(coverIds) &&
    coverIds.length >= 2 &&
    new Set(coverIds).size === coverIds.length &&
    coverIds.every((id) => typeof id === "string" && id.startsWith("moving:")) &&
    Array.isArray(homes) &&
    homes.length === actors.length &&
    homes.every(vector) &&
    vector(anchor) &&
    [approach, bypass].every(
      (path) => Array.isArray(path) && path.length === 2 && path.every(vector),
    ) &&
    (warnedAt === undefined ||
      (isFiniteNumber(warnedAt) && warnedAt >= 0 && isFiniteNumber(time) && warnedAt <= time))
  );
}

function enemyState(galaxy: GalaxyNumber, value: unknown): boolean {
  if (
    !isRecord(value) ||
    !isEnemyActorKind(value.archetype) ||
    !enemyActorAvailable(galaxy, value.archetype) ||
    typeof value.id !== "string" ||
    (value.hullProfile !== undefined &&
      !isHeavyHullProfile({ archetype: value.archetype, id: value.id }, value.hullProfile)) ||
    (value.weaponLevel !== undefined &&
      value.weaponLevel !== 1 &&
      value.weaponLevel !== 2 &&
      value.weaponLevel !== 3) ||
    (value.platformWeapon !== undefined &&
      !(value.archetype === "platform" && isPlatformWeapon(value.platformWeapon))) ||
    !(value.secondCooldown === undefined || isNonnegative(value.secondCooldown)) ||
    !(value.wavesReleased === undefined || isNonnegativeSafeInteger(value.wavesReleased)) ||
    (value.provocationCued !== undefined &&
      !(value.archetype === "retaliator" && value.provocationCued === true)) ||
    !(value.packId === null || typeof value.packId === "string") ||
    !["disabled", "engaged", "fleeing", "returning", "salvaged"].every(
      (key) => typeof value[key] === "boolean",
    ) ||
    !["home", "position", "velocity"].every((key) => vector(value[key])) ||
    !(value.lastSeen === null || vector(value.lastSeen)) ||
    !["age", "hp", "lastSeenAge", "primaryCooldown", "pursuitSeconds"].every((key) =>
      isNonnegative(value[key]),
    ) ||
    !(value.returnSeconds === undefined || isNonnegative(value.returnSeconds)) ||
    !(
      value.lineOfSight === undefined ||
      (isRecord(value.lineOfSight) &&
        Object.keys(value.lineOfSight).length === 2 &&
        isNonnegative(value.lineOfSight.age) &&
        (value.lineOfSight.age as number) <= (value.age as number) &&
        typeof value.lineOfSight.clear === "boolean")
    ) ||
    !(value.retreat === undefined || retreatState(value.age as number, value.retreat)) ||
    !(value.firePhasesInitialized === undefined || value.firePhasesInitialized === true) ||
    (value.surrendered !== undefined &&
      !(
        value.surrendered === true &&
        galaxy === 6 &&
        value.id === PHANTOM_FLAGSHIP_ID &&
        value.archetype === "capital" &&
        value.disabled === true &&
        (value.hp as number) > 0
      )) ||
    !(value.patrolFlip === undefined || patrolFlip(value.age as number, value.patrolFlip)) ||
    !(value.circleFlip === undefined || patrolFlip(value.age as number, value.circleFlip)) ||
    !(value.manoeuvre === undefined || manoeuvreState(value.age as number, value.manoeuvre)) ||
    !(value.move === undefined || bossMoveState(value.move)) ||
    !(value.inView === undefined || value.inView === true) ||
    !(value.inCombat === undefined || typeof value.inCombat === "boolean") ||
    // A held obstacle course is a turn of at most half a circle either way.
    !(
      value.avoidTurn === undefined ||
      (typeof value.avoidTurn === "number" && Math.abs(value.avoidTurn) <= Math.PI)
    ) ||
    !(
      value.foughtAt === undefined ||
      (isNonnegative(value.foughtAt) && (value.foughtAt as number) <= (value.age as number))
    ) ||
    !(
      value.hitAt === undefined ||
      (isNonnegative(value.hitAt) && (value.hitAt as number) <= (value.age as number))
    ) ||
    !(value.hullRecoversAt === undefined || isNonnegative(value.hullRecoversAt)) ||
    !(value.miner === undefined || minerState(value.age as number, value.miner)) ||
    !isFiniteNumber(value.phase) ||
    !vector(value.facing) ||
    !nullableVector(value.heading) ||
    !nullableVector(value.aim) ||
    !(value.escortOf === null || typeof value.escortOf === "string") ||
    !tacticState(value.tactic) ||
    !Array.isArray(value.hardpoints)
  ) {
    return false;
  }
  const definition = enemyActorDefinition(
    galaxy,
    value.archetype,
    value.id as string,
    (value.weaponLevel ?? enemyWeaponLevel(galaxy)) as WeaponLevel,
    value.hullProfile as HeavyHullProfile | undefined,
    value.platformWeapon as PlatformWeapon | undefined,
  );
  const hardpoints: unknown[] = value.hardpoints;
  const ids = new Set(hardpoints.map((part) => (isRecord(part) ? part.id : undefined)));
  // A boss saved before it lost a gun keeps the mount's state, which nothing fires or hits.
  const ordinary = enemyActorDefinition(galaxy, value.archetype, "");
  const known = new Set([...definition.hardpoints, ...ordinary.hardpoints].map((part) => part.id));
  return (
    ids.size === hardpoints.length &&
    definition.hardpoints.every((part) => ids.has(part.id)) &&
    [...ids].every((id) => typeof id === "string" && known.has(id)) &&
    hardpoints.every(
      (part) =>
        isRecord(part) &&
        isNonnegative(part.hp) &&
        isNonnegative(part.cooldown) &&
        (part.burst === undefined ||
          (Number.isInteger(part.burst) && (part.burst as number) >= 0)) &&
        nullableVector(part.aim),
    )
  );
}
/**
 * A flipped patrol or circling side, or a held detour side: its side and the age it was set at, no
 * later than the ship's age.
 */
function patrolFlip(age: number, value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.side === 1 || value.side === -1) &&
    isNonnegative(value.at) &&
    (value.at as number) <= age
  );
}
/** A boss's own move: its kind, phase, clock and what is left to fly. */
function bossMoveState(value: unknown): boolean {
  return (
    isRecord(value) &&
    BOSS_MOVE_KINDS.some((kind) => kind === value.kind) &&
    BOSS_MOVE_PHASES.some((phase) => phase === value.phase) &&
    isNonnegativeSafeInteger(value.draws) &&
    isNonnegative(value.left) &&
    isNonnegative(value.spent) &&
    (value.run === undefined || isNonnegative(value.run)) &&
    (value.second === undefined || value.second === true) &&
    (value.side === undefined || value.side === 1 || value.side === -1) &&
    (value.line === undefined || vector(value.line)) &&
    // A line move under way holds its line.
    (value.phase !== "go" ||
      (value.kind !== "charge" && value.kind !== "mineLine") ||
      value.line !== undefined)
  );
}
/** The manoeuvre a fighting ship flies: its kind, how many it has drawn, and its ages. */
function manoeuvreState(age: number, value: unknown): boolean {
  return (
    isRecord(value) &&
    [...HEAVY_MANOEUVRES, ...FIGHTER_MANOEUVRES, ...RETALIATOR_MANOEUVRES].some(
      (kind) => kind === value.kind,
    ) &&
    isNonnegativeSafeInteger(value.draws) &&
    (value.draws as number) > 0 &&
    isNonnegative(value.at) &&
    (value.at as number) <= age &&
    isNonnegative(value.until) &&
    (value.until as number) >= (value.at as number)
  );
}
/** A miner's tracing: its rock or none, its arrival time, pick count and up to its recent picks. */
function minerState(age: number, value: unknown): boolean {
  return (
    isRecord(value) &&
    (value.rock === null || typeof value.rock === "string") &&
    isNonnegative(value.arrived) &&
    (value.arrived as number) <= age &&
    Number.isInteger(value.count) &&
    isNonnegative(value.count) &&
    strings(value.picks) &&
    (value.picks as string[]).length <= ENEMY_KEEP_MOVING.recentPicks
  );
}
function retreatState(age: number, value: unknown): boolean {
  return (
    isRecord(value) &&
    ["morale", "hitAndRun"].includes(String(value.kind)) &&
    vector(value.origin) &&
    vector(value.away) &&
    Math.abs(Math.hypot(value.away.x, value.away.y) - 1) < 1e-6 &&
    isFiniteNumber(value.startedAt) &&
    value.startedAt >= 0 &&
    value.startedAt <= age &&
    (value.endedAt === undefined ||
      (isFiniteNumber(value.endedAt) && value.endedAt >= value.startedAt && value.endedAt <= age))
  );
}
function tacticState(value: unknown): boolean {
  return (
    isRecord(value) &&
    ["attack", "retreat", "pass", "loop"].includes(String(value.phase)) &&
    ["integrity", "seconds", "volleys"].every((key) => isNonnegative(value[key]))
  );
}
/** An unset orientation is null. */
function nullableVector(value: unknown): boolean {
  return value === null || vector(value);
}
function validProfiledPacks(
  flight: Pick<FlightState, "topology">,
  content: GameContent,
  sizes: Record<string, unknown>,
  value: unknown,
): boolean {
  if (!isRecord(value)) {
    return false;
  }
  const grid = periodicWorldGrid(flightWorldContext(flight), content.tuning.chunkSize);
  return Object.entries(value).every(([id, kind]) => {
    if (
      (kind !== "frigate" && kind !== "capital") ||
      !Object.hasOwn(sizes, id) ||
      !(typeof sizes[id] === "number" && sizes[id] > 0)
    ) {
      return false;
    }
    // A rolled pack's id names its encounter cell and roll (placeAmbientGroup in
    // src/model/flight/worldGeneration.ts); a chunk-keyed pack id stays valid.
    if (/^pack:-?\d+,-?\d+#\d+$/.test(id)) {
      return true;
    }
    const cell = id.startsWith("pack:") ? chunkCoordinates(id.slice("pack:".length)) : null;
    return cell !== null && id === `pack:${worldCellKey(grid, cell)}`;
  });
}

function combatState(
  flight: Pick<FlightState, "topology">,
  content: GameContent,
  routes: readonly string[],
  value: unknown,
): value is NonNullable<FlightState["combat"]> {
  return (
    isRecord(value) &&
    isRecord(value.initialPackSizes) &&
    Object.entries(value.initialPackSizes).every(
      ([id, size]) =>
        id.length > 0 &&
        !["__proto__", "prototype", "constructor"].includes(id) &&
        isNonnegativeSafeInteger(size),
    ) &&
    (value.ambientFireAt === undefined ||
      (isRecord(value.ambientFireAt) &&
        Object.entries(value.ambientFireAt).every(
          ([id, at]) => id.startsWith(AMBIENT_PACK_PREFIX) && (at === null || isNonnegative(at)),
        ))) &&
    (value.profiledPacks === undefined ||
      validProfiledPacks(flight, content, value.initialPackSizes, value.profiledPacks)) &&
    (value.unloadedPackMembers === undefined ||
      (isRecord(value.unloadedPackMembers) &&
        Object.entries(value.unloadedPackMembers).every(
          ([id, count]) =>
            id.length > 0 &&
            !["__proto__", "prototype", "constructor"].includes(id) &&
            isNonnegativeSafeInteger(count),
        ))) &&
    strings(value.routeEncounters) &&
    (value.routeEncounters as string[]).every((id) => routes.includes(id)) &&
    (value.huntingPacks === undefined ||
      (strings(value.huntingPacks) &&
        (value.huntingPacks as string[]).every((id) => HUNTING_PACKS.destinations.includes(id))))
  );
}
function wreckState(galaxy: GalaxyNumber, id: string, value: unknown): boolean {
  return (
    isRecord(value) &&
    isEnemyActorKind(value.archetype) &&
    enemyActorAvailable(galaxy, value.archetype) &&
    (value.hullProfile === undefined ||
      isHeavyHullProfile(
        { archetype: value.archetype, id: wreckEnemyId(id) },
        value.hullProfile,
      )) &&
    isNonnegative(value.age) &&
    vector(value.facing) &&
    (value.aim === undefined || vector(value.aim)) &&
    (value.mounts === undefined ||
      (Array.isArray(value.mounts) &&
        value.mounts.every(
          (mount) =>
            isRecord(mount) &&
            typeof mount.id === "string" &&
            typeof mount.intact === "boolean" &&
            vector(mount.aim),
        ))) &&
    (value.released === undefined || typeof value.released === "boolean") &&
    (value.blasted === undefined || typeof value.blasted === "boolean")
  );
}
const OBJECT_KINDS = [
  "rock",
  "enemy",
  "hazard",
  "pickup",
  "destination",
  "debris",
  "station",
  "wreck",
];
function spaceObject(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  routes: readonly string[],
  value: unknown,
): value is SpaceObject {
  return (
    isRecord(value) &&
    vector(value) &&
    isNonEmptyString(value.id) &&
    !["__proto__", "prototype", "constructor"].includes(value.id) &&
    OBJECT_KINDS.includes(String(value.kind)) &&
    (value.kind !== "station" ||
      (value.id !== HUB_STATION && namesSavedStation(layout, ECONOMY, galaxy, value.id))) &&
    (value.kind === "wreck"
      ? wreckState(galaxy, value.id, value.wreck)
      : value.wreck === undefined) &&
    (value.release === undefined ||
      (value.kind === "pickup" &&
        isRecord(value.release) &&
        isNonnegative(value.release.at) &&
        (value.release.from === undefined || vector(value.release.from)))) &&
    (value.amount === undefined ||
      (value.kind === "pickup" && isNonnegativeSafeInteger(value.amount))) &&
    (value.routeId === undefined ||
      (typeof value.routeId === "string" && routes.includes(value.routeId))) &&
    (value.velocity === undefined || vector(value.velocity)) &&
    (value.settle === undefined ||
      (value.kind === "rock" &&
        vector(value.velocity) &&
        isFiniteNumber(value.settle) &&
        (value.settle as number) > 0)) &&
    (value.asteroid === undefined ||
      ((value.kind === "rock" || value.kind === "debris") &&
        typeof value.asteroid === "string" &&
        ASTEROID_SHAPES.has(value.asteroid))) &&
    (value.crystals === undefined ||
      (typeof value.asteroid === "string" &&
        CRYSTAL_FLAGS.includes(value.crystals as CrystalFlag))) &&
    (value.orbit === undefined ||
      (value.kind === "rock" &&
        isRecord(value.orbit) &&
        vector(value.orbit) &&
        isNonnegative(value.orbit.radius) &&
        isFiniteNumber(value.orbit.rate) &&
        isFiniteNumber(value.orbit.phase))) &&
    [value.spinStart, value.stillFrame].every(
      (frame) =>
        frame === undefined ||
        (typeof value.asteroid === "string" &&
          Number.isInteger(frame) &&
          isNonnegative(frame) &&
          (frame as number) < (ASTEROID_SHAPES.get(value.asteroid)?.frames.length ?? 0)),
    ) &&
    (value.river === undefined ||
      (value.kind === "debris" &&
        isRecord(value.river) &&
        typeof value.river.current === "string" &&
        isFiniteNumber(value.river.arc) &&
        (value.river.distance === undefined ||
          (isFiniteNumber(value.river.distance) && value.river.distance >= 0)) &&
        (value.river.maxHp === undefined ||
          (isNonnegativeSafeInteger(value.river.maxHp) && value.river.maxHp > 0)))) &&
    (value.enemy === undefined ||
      (value.kind === "enemy" &&
        enemyState(galaxy, value.enemy) &&
        isRecord(value.enemy) &&
        (value.routeId === undefined || value.enemy.hullProfile === undefined) &&
        value.enemy.id === value.id)) &&
    isNonnegative(value.radius) &&
    isFiniteNumber(value.hp) &&
    (value.role === undefined || typeof value.role === "string") &&
    (value.persistent === undefined || typeof value.persistent === "boolean") &&
    (value.cooldown === undefined || isNonnegative(value.cooldown)) &&
    (value.behavior === undefined ||
      ["pursue", "shoot", "guard"].includes(String(value.behavior))) &&
    (value.upgrade === undefined || (value.upgrade === true && value.kind === "pickup")) &&
    (value.ammoPack === undefined || (value.ammoPack === true && value.kind === "pickup"))
  );
}
function optionalBossActor(galaxy: 1 | 2 | 4 | 5, value: unknown): value is SpaceObject {
  const ids = {
    1: SUNFLOWER_CAPITAL_BOSS.id,
    2: CARTWHEEL_CLAIM.id,
    4: NEEDLE_CADENCE.id,
    5: ANDROMEDA_REDACT.id,
  };
  const id = ids[galaxy];
  return (
    spaceObject({}, galaxy, [], value) &&
    value.id === id &&
    value.kind === "enemy" &&
    value.persistent === true &&
    value.hp > 0 &&
    value.enemy?.archetype === "capital" &&
    value.enemy.packId === null &&
    value.enemy.escortOf === null &&
    !enemyDefeated(value.enemy)
  );
}

/** An away boss and its surviving escorts, which an older save leaves out. */
function awayBoss(galaxy: 1 | 2 | 4 | 5, boss: Record<string, unknown>): boolean {
  const { actor, escorts = [] } = boss;
  return (
    optionalBossActor(galaxy, actor) &&
    actor.enemy?.salvaged === false &&
    Array.isArray(escorts) &&
    escorts.every(
      (ship) =>
        spaceObject({}, galaxy, [], ship) && ship.enemy?.escortOf === actor.id && liveEnemy(ship),
    ) &&
    new Set(escorts.map(({ id }) => id)).size === escorts.length
  );
}

function validBossProgress(galaxy: GalaxyNumber, progress: Record<string, unknown>): boolean {
  const boss = progress.capitalBoss;
  if (boss === undefined) {
    return true;
  }
  if ((galaxy !== 1 && galaxy !== 4) || !isRecord(boss) || !vector(boss.site)) {
    return false;
  }
  if (
    galaxy === 4
      ? readNeedleChapterProgress(progress.needle)?.eyeLit !== NEEDLE.eyeGates
      : progress.stage !== (progress.questComplete === true ? 4 : 3)
  ) {
    return false;
  }
  if (boss.firstHardpointLost !== undefined && (galaxy !== 4 || boss.firstHardpointLost !== true)) {
    return false;
  }
  const milestone = Number(boss.firstHardpointLost === true);
  const escorts = Number(boss.escorts !== undefined);
  switch (boss.phase) {
    case "active":
      return Object.keys(boss).length === 2 + milestone;
    case "away":
      return Object.keys(boss).length === 3 + milestone + escorts && awayBoss(galaxy, boss);
    case "resolved":
      return (
        milestone === 0 &&
        (boss.outcome === "defeated" || boss.outcome === "salvaged") &&
        (galaxy === 1
          ? Object.keys(boss).length === 4 && typeof boss.cacheClaimed === "boolean"
          : Object.keys(boss).length === 3 && boss.cacheClaimed === undefined)
      );
    default:
      return false;
  }
}

function bossFlightConsistent(
  galaxy: 1 | 4,
  boss: GalaxyProgress["capitalBoss"],
  flight: FlightState,
): boolean {
  const id = galaxy === 4 ? NEEDLE_CADENCE.id : SUNFLOWER_CAPITAL_BOSS.id;
  const actor = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  const cacheId = SUNFLOWER_CAPITAL_BOSS.cacheId;
  const cache =
    galaxy === 1
      ? (flight.objects.find((object) => object.id === cacheId) ?? flight.world.notables[cacheId])
      : undefined;
  if (flight.galaxy !== galaxy) {
    return actor === undefined && cache === undefined;
  }
  if (boss?.phase === "active") {
    return (
      cache === undefined && optionalBossActor(galaxy, actor) && actor.enemy?.salvaged === false
    );
  }
  if (boss?.phase === "resolved") {
    const actorValid =
      actor == null ||
      (boss.outcome === "salvaged" &&
        optionalBossActor(galaxy, actor) &&
        actor.enemy?.salvaged === true);
    return (
      actorValid &&
      (galaxy === 4 ||
        (boss.cacheClaimed
          ? cache == null
          : cache?.kind === "pickup" &&
            cache.role === "cargo" &&
            cache.persistent === true &&
            cache.hp > 0 &&
            (cache.amount === undefined || cache.amount === SUNFLOWER_CAPITAL_BOSS.cacheOre)))
    );
  }
  return !boss && actor === undefined && cache === undefined;
}

function validClaimProgress(galaxy: GalaxyNumber, progress: Record<string, unknown>): boolean {
  const claim = progress.claim;
  if (claim === undefined) {
    return true;
  }
  if (
    galaxy !== 2 ||
    Number(progress.stage) < 3 ||
    !Array.isArray(progress.known) ||
    !progress.known.includes(CARTWHEEL_STORY_SHIPS.station) ||
    !isRecord(claim) ||
    !vector(claim.site) ||
    !vector(claim.fieldSite) ||
    (claim.firstHardpointLost !== undefined && claim.firstHardpointLost !== true)
  ) {
    return false;
  }
  const point = claim.fieldSite as Vec;
  const layout = layoutContext(
    validGalaxyGeography(progress.geography) ? progress.geography : undefined,
  );
  if (
    !worldOreFieldsNear(layout, 2, 1, point).some(
      (field) => field.id === claim.fieldId && field.x === point.x && field.y === point.y,
    )
  ) {
    return false;
  }
  const entries = Object.keys(claim).length - Number(claim.firstHardpointLost === true);
  switch (claim.phase) {
    case "active":
      return entries === 4;
    case "away":
      return entries === 5 + Number(claim.escorts !== undefined) && awayBoss(2, claim);
    case "resolved":
      return entries === 5 && (claim.outcome === "defeated" || claim.outcome === "salvaged");
    default:
      return false;
  }
}

function claimFlightConsistent(claim: GalaxyProgress["claim"], flight: FlightState): boolean {
  const { id } = CARTWHEEL_CLAIM;
  const actor = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  if (flight.galaxy !== 2) {
    return actor === undefined;
  }
  if (claim?.phase === "active") {
    return (
      optionalBossActor(2, actor) &&
      actor.enemy?.salvaged === false &&
      !flight.objects.some((object) => object.id.startsWith(`${claim.fieldId}:`))
    );
  }
  if (claim?.phase === "resolved") {
    return (
      actor == null ||
      (claim.outcome === "salvaged" &&
        optionalBossActor(2, actor) &&
        actor.enemy?.salvaged === true)
    );
  }
  return !claim && actor === undefined;
}

/** Whether the quest has come to Broad Wing: at the second lost ship, or finished. */
function redactMet({ andromeda, questComplete, stage }: Record<string, unknown>): boolean {
  return stage === 6
    ? questComplete === true
    : (stage === 4 || stage === 5) &&
        questComplete === false &&
        isRecord(andromeda) &&
        Number(andromeda.lostShipsHelped) >= 1;
}

function validRedactProgress(galaxy: GalaxyNumber, progress: Record<string, unknown>): boolean {
  const boss = progress.redact;
  const known = Array.isArray(progress.known)
    ? progress.known.filter((id) => id === ANDROMEDA_REDACT.relayId).length
    : 0;
  if (boss === undefined) {
    return known === 0;
  }
  if (
    galaxy !== 5 ||
    !redactMet(progress) ||
    !isRecord(boss) ||
    !vector(boss.relay) ||
    !vector(boss.site) ||
    (boss.firstHardpointLost !== undefined && boss.firstHardpointLost !== true)
  ) {
    return false;
  }
  const entries = Object.keys(boss).length - Number(boss.firstHardpointLost === true);
  switch (boss.phase) {
    case "active":
      return entries === 3 && known === 0;
    case "away":
      return entries === 4 + Number(boss.escorts !== undefined) && known === 0 && awayBoss(5, boss);
    case "resolved":
      return (
        entries === 4 && known === 1 && (boss.outcome === "defeated" || boss.outcome === "salvaged")
      );
    default:
      return false;
  }
}

function redactFlightConsistent(boss: GalaxyProgress["redact"], flight: FlightState): boolean {
  const { id, relayId } = ANDROMEDA_REDACT;
  const actor = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  const relay = flight.objects.find((object) => object.id === relayId);
  if (flight.galaxy !== 5) {
    return actor === undefined && relay === undefined;
  }
  if (boss?.phase === "active") {
    return !relay && optionalBossActor(5, actor) && actor.enemy?.salvaged === false;
  }
  if (boss?.phase === "resolved") {
    return (
      relay?.kind === "destination" &&
      relay.x === boss.relay.x &&
      relay.y === boss.relay.y &&
      (actor == null ||
        (boss.outcome === "salvaged" &&
          optionalBossActor(5, actor) &&
          actor.enemy?.salvaged === true))
    );
  }
  return !boss && actor === undefined && relay === undefined;
}

function sounderActor(value: SpaceObject): boolean {
  const enemy = value.enemy;
  const { id } = WHIRLPOOL_CAPITAL_BOSS;
  return (
    value.kind === "enemy" &&
    value.persistent === true &&
    enemy !== undefined &&
    (value.id === id
      ? value.routeId === "holodisk" &&
        enemy.archetype === "capital" &&
        enemy.packId === null &&
        enemy.escortOf === null
      : value.routeId === undefined && value.id.startsWith(`${id}:`))
  );
}

function validSounderProgress(galaxy: GalaxyNumber, progress: Record<string, unknown>): boolean {
  const boss = progress.sounder;
  if (boss === undefined) {
    return true;
  }
  if (galaxy !== 3 || !isRecord(boss) || progress.questComplete !== true || progress.stage !== 5) {
    return false;
  }
  if (boss.phase === "resolved") {
    return (
      Object.keys(boss).length === 2 &&
      (boss.outcome === "defeated" || boss.outcome === "disabled" || boss.outcome === "released") &&
      isRecord(progress.requiredSites) &&
      vector(progress.requiredSites.holodisk)
    );
  }
  if (progress.holodisk === true) {
    return false;
  }
  if (boss.phase === "away") {
    return (
      Object.keys(boss).length === 2 &&
      Array.isArray(boss.actors) &&
      boss.actors.length <= 7 &&
      boss.actors.every(
        (actor) =>
          spaceObject({}, 3, ["holodisk"], actor) && sounderActor(actor) && liveEnemy(actor),
      ) &&
      new Set(boss.actors.map((actor) => actor.id)).size === boss.actors.length &&
      boss.actors.some((actor) => actor.id === WHIRLPOOL_CAPITAL_BOSS.id) &&
      isRecord(progress.requiredSites) &&
      vector(progress.requiredSites.holodisk)
    );
  }
  return (
    Object.keys(boss).length === 1 &&
    (boss.phase === "hidden" || boss.phase === "revealed" || boss.phase === "active")
  );
}

function sounderFlightConsistent(progress: GalaxyProgress, flight: FlightState): boolean {
  if (flight.galaxy !== 3) {
    return true;
  }
  const boss = progress.sounder;
  const { id } = WHIRLPOOL_CAPITAL_BOSS;
  const actor = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  const disk = flight.objects.some(
    (object) => object.kind === "destination" && object.id === "holodisk",
  );
  if (boss?.phase === "active") {
    return (
      // The next flight step places an absent boss again.
      !actor ||
      (!disk &&
        sounderActor(actor) &&
        liveEnemy(actor) &&
        progress.requiredSites?.holodisk !== undefined)
    );
  }
  if (boss?.phase === "resolved") {
    return (
      (!actor ||
        (boss.outcome === "disabled" && sounderActor(actor) && actor.enemy?.disabled === true)) &&
      (!progress.holodisk || !disk)
    );
  }
  return !actor && boss?.phase !== "away" && (!boss || !disk);
}

/**
 * The flight as its story knows it: without a rematch's boss, which may fly under the story boss's
 * id once that fight is over, and without the null entry its defeat leaves. A held rematch outlasts a
 * reset of Phantom.
 */
function storyFlight(progress: GameState["progress"], flight: FlightState): FlightState {
  const { galaxy } = flight;
  const id = REMATCHES[galaxy]?.id;
  if (id === undefined || !storyBossOver(galaxy, progress[galaxy])) {
    return flight;
  }
  const { [id]: retained, ...notables } = flight.world.notables;
  const boss = flight.objects.find((object) => object.id === id) ?? retained;
  return boss === null ||
    (boss?.enemy?.archetype === "capital" &&
      boss.routeId === undefined &&
      boss.enemy.packId === null &&
      boss.enemy.escortOf === null &&
      !boss.enemy.disabled &&
      boss.hp > 0)
    ? {
        ...flight,
        objects: flight.objects.filter((object) => object !== boss),
        world: { ...flight.world, notables },
      }
    : flight;
}

function persistentWorld(
  galaxy: GalaxyNumber,
  routes: readonly string[],
  flight: Pick<FlightState, "encounterSeed" | "layoutSeed" | "markerActors" | "seed" | "whole">,
  active: readonly SpaceObject[],
  value: unknown,
): value is PersistentWorldState {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    !isRecord(value.notables) ||
    Object.keys(value).some((key) => !["version", "notables"].includes(key))
  ) {
    return false;
  }
  const ids = new Set(active.map((object) => object.id));
  if (ids.size !== active.length) {
    return false;
  }
  for (const [id, object] of Object.entries(value.notables)) {
    if (!id || ["__proto__", "prototype", "constructor"].includes(id) || ids.has(id)) {
      return false;
    }
    ids.add(id);
    if (object === null) {
      continue;
    }
    if (
      !spaceObject(flight, galaxy, routes, object) ||
      object.id !== id ||
      (!persistentObject(object) && !(markerObjectTracked(flight, object) && liveEnemy(object))) ||
      object.hp <= 0 ||
      object.kind === "destination" ||
      object.id.startsWith("whale-debris:") ||
      (object.kind === "enemy" && object.enemy && enemyDefeated(object.enemy))
    ) {
      return false;
    }
  }
  return true;
}
function unloadedPackState(
  active: readonly SpaceObject[],
  world: PersistentWorldState,
  combat: NonNullable<FlightState["combat"]>,
): boolean {
  const unloaded = combat.unloadedPackMembers ?? {};
  const represented = new Map<string, number>();
  for (const object of [...active, ...Object.values(world.notables)]) {
    if (
      !object ||
      object.kind !== "enemy" ||
      object.hp <= 0 ||
      !object.enemy?.packId ||
      enemyDefeated(object.enemy)
    ) {
      continue;
    }
    represented.set(object.enemy.packId, (represented.get(object.enemy.packId) ?? 0) + 1);
  }
  return (
    [...represented].every(
      ([id, count]) =>
        Object.hasOwn(combat.initialPackSizes, id) &&
        count + (unloaded[id] ?? 0) <= combat.initialPackSizes[id]!,
    ) &&
    // A role's unloaded survivors need a represented member somewhere in their encounter.
    Object.entries(unloaded).every(
      ([id, count]) =>
        Number.isSafeInteger(count) &&
        count > 0 &&
        Object.hasOwn(combat.initialPackSizes, id) &&
        [...represented.keys()].some((pack) => encounterOf(pack) === encounterOf(id)),
    )
  );
}

function weaponOwnership(value: unknown, selected: unknown): boolean {
  return (
    strings(value) &&
    Array.isArray(value) &&
    Array.from(value).every((weapon) => UPGRADE_WEAPONS.some((id) => id === weapon)) &&
    new Set(value).size === value.length &&
    (selected === "laser" || value.includes(selected))
  );
}

/** An installed level is a whole number from the base through its supported maximum. */
function boundedLevel(value: unknown, max: number): boolean {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= max;
}
/** Every upgrade weapon's shots left, each a whole number, none negative. */
function ammoCounts(value: unknown): value is AmmoCounts {
  return (
    isRecord(value) &&
    Object.keys(value).length === UPGRADE_WEAPONS.length &&
    UPGRADE_WEAPONS.every((weapon) => isNonnegativeSafeInteger(value[weapon]))
  );
}
function upgradeLevels(value: unknown): value is UpgradeLevels {
  return (
    isRecord(value) &&
    isRecord(value.weapons) &&
    Object.keys(value.weapons).length === Object.keys(WEAPON_CATALOG).length &&
    Object.keys(WEAPON_CATALOG).every((weapon) =>
      boundedLevel((value.weapons as Record<string, unknown>)[weapon], FINAL_UPGRADE_LEVEL),
    ) &&
    keysOf(ECONOMY.trackPrices).every((track) =>
      boundedLevel(value[track], ECONOMY.trackPrices[track].length + 1),
    )
  );
}

/** Optional prototype fields preserve ordinary saves without a migration. */
function validTaskGuidance(value: unknown): boolean {
  return (
    isRecord(value) &&
    Array.isArray(value.completed) &&
    value.completed.every(
      (entry: unknown) =>
        isRecord(entry) && isNonEmptyString(entry.object) && isNonEmptyString(entry.task),
    ) &&
    Array.isArray(value.pending) &&
    value.pending.every(
      (entry: unknown) =>
        isRecord(entry) &&
        isNonEmptyString(entry.key) &&
        isNonEmptyString(entry.task) &&
        (entry.confirmation === undefined || entry.confirmation === "pending"),
    )
  );
}

function rechargeState(value: Record<string, unknown>): boolean {
  return (
    (value.shieldRechargeCredit === undefined || isNonnegative(value.shieldRechargeCredit)) &&
    (value.shieldOreSpent === undefined || isNonnegativeSafeInteger(value.shieldOreSpent))
  );
}

function economyState(value: unknown): value is EconomyState {
  return (
    isRecord(value) &&
    rechargeState(value) &&
    isNonnegativeSafeInteger(value.stardust) &&
    Object.hasOwn(WEAPON_CATALOG, String(value.weapon)) &&
    weaponOwnership(value.ownedWeapons, value.weapon) &&
    upgradeLevels(value.levels) &&
    ammoCounts(value.ammo) &&
    strings(value.paints) &&
    Array.isArray(value.paints) &&
    new Set(value.paints).size === value.paints.length &&
    value.paints.includes(ECONOMY.defaultPaint) &&
    value.paints.every((scheme) => Object.hasOwn(ECONOMY.paints, scheme)) &&
    value.paints.includes(value.paint) &&
    (value.cargo === undefined || isNonnegativeSafeInteger(value.cargo))
  );
}
/** Each greeted place is one of the galaxy's stations, greeted a whole number of times. */
function greetingCounts(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([id, docked]) =>
        namesSavedStation(layout, ECONOMY, galaxy, id) &&
        Number.isSafeInteger(docked) &&
        Number(docked) > 0,
    )
  );
}
function validStageGreetingCounts(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown) {
  const copy = STATION_WELCOMES[galaxy];
  return (
    "stages" in copy &&
    isRecord(value) &&
    copy.stages.some(({ minimumBroken }) => minimumBroken === value.minimumBroken) &&
    greetingCounts(layout, galaxy, value.visits)
  );
}

const STATION_TALK_CONTEXTS: Readonly<Partial<Record<GalaxyNumber, readonly string[]>>> = {
  2: [HUB_STATION, CARTWHEEL_STORY_SHIPS.scenes.docking.line],
  5: ANDROMEDA_STATION_TOPICS.map((topic) => `andromeda:${topic}`),
};
/** Each kept Talk names a station of the galaxy and one of its station conversations. */
function stationTalks(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([id, talk]) =>
        namesSavedStation(layout, ECONOMY, galaxy, id) &&
        isRecord(talk) &&
        STATION_TALK_CONTEXTS[galaxy]?.includes(String(talk.context)) === true &&
        (talk.read === undefined || strings(talk.read)),
    )
  );
}
function conversationReads(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.values(value).every(
      (read) =>
        isRecord(read) && (read.story === undefined || read.story === true) && strings(read.topics),
    )
  );
}
/**
 * Each paid amount is a whole number of Stardust toward one of the galaxy's projects; it may exceed
 * a cost that has fallen.
 */
function donations(galaxy: GalaxyNumber, value: unknown): value is Record<string, number> {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([id, paid]) =>
        galaxyProjects(galaxy).some((project) => project.id === id) &&
        isNonnegativeSafeInteger(paid),
    )
  );
}
/** Each revealed project appears once and is one of the galaxy's projects, fully paid. */
function revealedProjects(
  galaxy: GalaxyNumber,
  funding: Pick<GalaxyProgress, "donated">,
  value: unknown,
): boolean {
  return (
    strings(value) &&
    Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every((id) => {
      const project = galaxyProjects(galaxy).find((entry) => entry.id === id);
      return project !== undefined && projectFunded(project, funding);
    })
  );
}
function stationIds(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown): boolean {
  return (
    strings(value) &&
    Array.isArray(value) &&
    new Set(value).size === value.length &&
    value.every((id) => namesSavedStation(layout, ECONOMY, galaxy, String(id)))
  );
}

function stationOffer(value: unknown): value is StationOffer {
  if (!isRecord(value) || Object.keys(value).length !== 2) {
    return false;
  }
  switch (value.kind) {
    case "ammo":
    case "weapon":
      return UPGRADE_WEAPONS.some((weapon) => weapon === value.weapon);
    case "weaponUpgrade":
      return typeof value.weapon === "string" && Object.hasOwn(WEAPON_CATALOG, value.weapon);
    case "track":
      return typeof value.track === "string" && Object.hasOwn(ECONOMY.trackPrices, value.track);
    case "paint":
      return (
        typeof value.scheme === "string" &&
        value.scheme !== ECONOMY.defaultPaint &&
        Object.hasOwn(ECONOMY.paints, value.scheme)
      );
    default:
      return false;
  }
}

function purchasedStock(
  economy: EconomyState,
  item: StationOffer,
  flightSeconds: number,
  galaxy: GalaxyNumber,
  value: unknown,
): boolean {
  if (value === undefined) {
    return true;
  }
  if (
    !isRecord(value) ||
    Object.keys(value).length !== 2 ||
    !isFiniteNumber(value.availableAfter) ||
    value.availableAfter < STATION_RESTOCK_SECONDS ||
    value.availableAfter > flightSeconds + STATION_RESTOCK_SECONDS
  ) {
    return false;
  }
  if (item.kind === "ammo" || item.kind === "weapon") {
    return economy.ownedWeapons.includes(item.weapon) && value.level === null;
  }
  if (item.kind === "paint") {
    return economy.paints.includes(item.scheme) && value.level === null;
  }
  const [prices, installed] =
    item.kind === "track"
      ? [ECONOMY.trackPrices[item.track], economy.levels[item.track]]
      : [ECONOMY.weaponUpgradePrices[item.weapon], economy.levels.weapons[item.weapon]];
  const level = value.level;
  const localMax = Math.min(prices.length + 1, upgradeLevelCap(ROUTE_POSITION[galaxy]));
  return (
    isRecord(level) &&
    Object.keys(level).length === 2 &&
    // A purchase keeps the highest level sold when it was made, which a later catalog may raise.
    Number.isInteger(level.max) &&
    Number(level.max) <= localMax &&
    isFiniteNumber(level.current) &&
    Number.isInteger(level.current) &&
    level.current >= 2 &&
    level.current <= Number(level.max) &&
    level.current <= installed &&
    (item.kind === "track" || item.weapon === "laser" || economy.ownedWeapons.includes(item.weapon))
  );
}

function validStationRestock(
  progress: GameState["progress"],
  economy: EconomyState,
  value: unknown,
): boolean {
  if (value === undefined) {
    return true;
  }
  if (
    !isRecord(value) ||
    !isFiniteNumber(value.flightSeconds) ||
    value.flightSeconds < 0 ||
    value.flightSeconds > Number.MAX_SAFE_INTEGER - STATION_RESTOCK_SECONDS ||
    !isRecord(value.stations)
  ) {
    return false;
  }
  const flightSeconds = value.flightSeconds;
  for (const [key, slots] of Object.entries(value.stations)) {
    const identity: unknown = JSON.parse(key);
    if (!Array.isArray(identity) || identity.length !== 2) {
      return false;
    }
    const [galaxy, id] = identity as [GalaxyNumber, unknown];
    if (
      !GALAXY_NUMBERS.includes(galaxy) ||
      typeof id !== "string" ||
      key !== JSON.stringify([galaxy, id]) ||
      !namesSavedStation(layoutContext(progress[galaxy].geography), ECONOMY, galaxy, id) ||
      !isRecord(slots)
    ) {
      return false;
    }
    const position = ROUTE_POSITION[galaxy];
    const stock = stationStock(ECONOMY, position, id);
    for (const [slot, entry] of Object.entries(slots)) {
      if (!isRecord(entry) || !stationOffer(entry.item) || !onSale(position, entry.item)) {
        return false;
      }
      const { item } = entry;
      const category = item.kind === "ammo" ? "ammo" : "gear";
      const index = Number(slot.split(":")[1]);
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= stock[category].length ||
        slot !== `${category}:${index}` ||
        !purchasedStock(economy, item, flightSeconds, galaxy, entry.purchased)
      ) {
        return false;
      }
    }
    const visit = { galaxy, state: value as unknown as StationRestockState, stationId: id };
    const visibleStock =
      galaxy === 2 && id === HUB_STATION && progress[galaxy].questComplete
        ? { ...stock, gear: stock.gear.slice(0, -1) }
        : stock;
    for (const category of STATION_SHOP) {
      const rows = stationShopRows(ECONOMY, economy, visibleStock, category, visit);
      const identities = rows.map(({ item }) =>
        item.kind === "weapon" || item.kind === "weaponUpgrade"
          ? item.weapon
          : JSON.stringify(item, ["kind", "track", "weapon"]),
      );
      if (new Set(identities).size !== rows.length) {
        return false;
      }
    }
  }
  return true;
}

/** Charted landmark ids: distinct landmarks of the galaxy. */
function chartedIds(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown): boolean {
  return (
    Array.isArray(value) &&
    strings(value) &&
    new Set(value).size === value.length &&
    value.every((id) => isLandmark(layout, galaxy, String(id)))
  );
}
/**
 * Unsold charts: absent, or distinct charted landmarks. A save without them restores every
 * charted landmark as sold (gameplay/quests.md "Chart sales").
 */
function unsoldCharts(charted: readonly string[], value: unknown): boolean {
  return (
    value === undefined ||
    (Array.isArray(value) &&
      strings(value) &&
      new Set(value).size === value.length &&
      value.every((id) => charted.includes(String(id))))
  );
}
/**
 * A saved job offer: a station of the galaxy issues it, and its target is a landmark for a
 * survey, a station or outpost for a delivery, or a spot for any other type. A rematch names its
 * galaxy's ship.
 */
function jobOffer(layout: LayoutContext, galaxy: GalaxyNumber, value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !STATION_JOB_TYPES.includes(value.type as (typeof STATION_JOB_TYPES)[number]) ||
    typeof value.station !== "string" ||
    !namesSavedStation(layout, ECONOMY, galaxy, value.station) ||
    !isNonnegative(value.reward) ||
    value.rewardIsFinal !== true ||
    typeof value.item !== "string" ||
    !isRecord(value.target) ||
    !vector(value.target) ||
    typeof value.target.id !== "string" ||
    (value.spot !== undefined && !vector(value.spot))
  ) {
    return false;
  }
  if (
    value.id.startsWith("lead:") &&
    (!/^lead:poi:[1-6]:-?\d+,-?\d+:0$/.test(value.id) ||
      !value.id.startsWith(`lead:poi:${galaxy}:`) ||
      (value.type !== "rescue" && (value.type !== "search" || galaxy === 6)))
  ) {
    return false;
  }
  const target = value.target.id;
  if (value.type === "rematch" && value.item !== REMATCHES[galaxy]?.ship) {
    return false;
  }
  if (value.type === "survey") {
    return isLandmark(layout, galaxy, target);
  }
  if (value.type === "delivery") {
    return (
      target !== value.station &&
      ((target !== HUB_STATION && namesSavedStation(layout, ECONOMY, galaxy, target)) ||
        ((destinationIds[galaxy] ?? []).includes(target) && deliveryDestination(target)))
    );
  }
  return target === "" && (value.type !== "search" || vector(value.spot));
}
/** The layout of a galaxy by its saved key, once its progress is valid. */
const savedLayout = (progress: GameState["progress"], galaxy: string): LayoutContext =>
  layoutContext(progress[Number(galaxy) as GalaxyNumber]?.geography);

// Every galaxy has stations, so job boards and held tasks.
const GALAXY_KEYS = GALAXY_NUMBERS.map(String);
/** Saved job boards. */
function jobsState(progress: GameState["progress"], value: unknown): boolean {
  if (
    !isRecord(value) ||
    !isRecord(value.boards) ||
    !Number.isSafeInteger(value.made) ||
    !isNonnegative(value.made)
  ) {
    return false;
  }
  const galaxies = GALAXY_KEYS;
  return Object.entries(value.boards).every(
    ([galaxy, stations]) =>
      galaxies.includes(galaxy) &&
      isRecord(stations) &&
      Object.entries(stations).every(
        ([station, offers]) =>
          namesSavedStation(
            savedLayout(progress, galaxy),
            ECONOMY,
            Number(galaxy) as GalaxyNumber,
            station,
          ) &&
          Array.isArray(offers) &&
          offers.every(
            (offer) =>
              jobOffer(savedLayout(progress, galaxy), Number(galaxy) as GalaxyNumber, offer) &&
              isRecord(offer) &&
              offer.station === station,
          ),
      ),
  );
}
/** Saved optional task slots, one per galaxy: each a held job or an activity with its progress. */
function optionalTasks(progress: GameState["progress"], value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([galaxy, task]) =>
        GALAXY_KEYS.includes(galaxy) &&
        isRecord(task) &&
        ((task.kind === "job" &&
          jobOffer(savedLayout(progress, galaxy), Number(galaxy) as GalaxyNumber, task) &&
          (task.carrying === undefined || typeof task.carrying === "boolean") &&
          (task.entered === undefined || typeof task.entered === "boolean")) ||
          (task.kind === "activity" &&
            validActivity(savedLayout(progress, galaxy), Number(galaxy) as GalaxyNumber, task))),
    )
  );
}

/**
 * Fits a save from when Needle's courses had more rings to the rings they have: a course's surplus
 * lit rings clear it, and a held long course keeps its last ring to fly.
 */
function fitNeedleRings(value: Record<string, unknown>): void {
  const progress = isRecord(value.progress) ? value.progress[4] : undefined;
  if (isRecord(progress) && isRecord(progress.needle)) {
    for (const { gates, lit } of NEEDLE_CHAIN) {
      if (Number(progress.needle[lit]) > gates) {
        progress.needle[lit] = gates;
      }
    }
  }
  const task = isRecord(value.tasks) ? value.tasks[4] : undefined;
  if (isRecord(task) && task.id === "threadNeedle" && Number(task.lit) >= NEEDLE.activityGates) {
    task.lit = NEEDLE.activityGates - 1;
  }
  const flight = isRecord(value.flight) ? value.flight.needle : undefined;
  const patrol = isRecord(flight) ? flight.activityPatrol : undefined;
  if (isRecord(patrol) && Array.isArray(patrol.tried)) {
    patrol.tried = patrol.tried.filter((index) =>
      NEEDLE.activityPatrolGates.some((gate) => gate === index),
    );
  }
}

/**
 * Drops the answers to the Earth chapters' former choices, which mean something else, with the
 * record of one being replaced. Answers to today's choices are `earthAnswers`.
 */
function dropFormerEarthAnswers(value: Record<string, unknown>): void {
  if (!isRecord(value.progress)) {
    return;
  }
  for (const progress of Object.values(value.progress)) {
    if (isRecord(progress) && Object.hasOwn(progress, "earthChoices")) {
      delete progress.earthChoices;
      if (isRecord(value.pendingStory)) {
        delete value.pendingStory.changedReplayFrom;
      }
    }
  }
}

/** Gives every capital saved with a pair of front guns its one, whole if either was. */
function fitFrontGun(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(fitFrontGun);
    return;
  }
  if (!isRecord(value)) {
    return;
  }
  if (value.archetype === "capital" && Array.isArray(value.hardpoints)) {
    const parts: unknown[] = value.hardpoints;
    const pair = parts.filter(
      (part): part is Record<string, unknown> =>
        isRecord(part) && (part.id === "prow-left" || part.id === "prow-right"),
    );
    if (pair.length) {
      const kept = pair.find((part) => Number(part.hp) > 0) ?? pair[0]!;
      value.hardpoints = [...parts.filter((part) => !pair.some((gun) => gun === part)), kept];
      kept.id = "prow";
    }
  }
  Object.values(value).forEach(fitFrontGun);
}

/** Gives a Hammer saved before it had claw guns those guns, whole and ready to fire. */
function fitHammerMounts(value: Record<string, unknown>): void {
  const { id } = SUNFLOWER_CAPITAL_BOSS;
  const progress = isRecord(value.progress) ? value.progress[1] : undefined;
  const boss = isRecord(progress) ? progress.capitalBoss : undefined;
  const flight = isRecord(value.flight) && value.flight.galaxy === 1 ? value.flight : {};
  const notables = isRecord(flight.world) ? flight.world.notables : undefined;
  const objects: unknown[] = Array.isArray(flight.objects) ? flight.objects : [];
  const saved = [
    ...objects,
    isRecord(notables) ? notables[id] : undefined,
    isRecord(boss) ? boss.actor : undefined,
  ];
  for (const actor of saved) {
    const enemy = isRecord(actor) && actor.id === id ? actor.enemy : undefined;
    const parts: unknown = isRecord(enemy) ? enemy.hardpoints : undefined;
    if (Array.isArray(parts)) {
      for (const { hp, id: mount } of enemyActorDefinition(1, "capital", id).hardpoints) {
        if (
          mount.startsWith("claw-") &&
          !parts.some((part) => isRecord(part) && part.id === mount)
        ) {
          parts.push({ aim: null, cooldown: 0, hp, id: mount });
        }
      }
    }
  }
}

/** A save without a radar level holds level 1, as a new save does. */
function defaultRadarLevel(value: Record<string, unknown>): void {
  for (const owner of [value.economy, value.flight]) {
    if (isRecord(owner) && isRecord(owner.levels) && owner.levels.radar === undefined) {
      owner.levels.radar = 1;
    }
  }
}

/** Normalize the previous Search job names on the cloned save before validating it. */
function normalizeSearchJobs(value: Record<string, unknown>): void {
  const normalizeOffer = (offer: unknown) => {
    if (isRecord(offer) && offer.type === "hunt") {
      offer.type = "search";
    }
  };
  if (isRecord(value.tasks)) {
    for (const task of Object.values(value.tasks)) {
      if (isRecord(task) && task.kind === "job") {
        normalizeOffer(task);
      }
    }
  }
  if (isRecord(value.jobs) && isRecord(value.jobs.boards)) {
    for (const stations of Object.values(value.jobs.boards)) {
      if (!isRecord(stations)) {
        continue;
      }
      for (const offers of Object.values(stations)) {
        if (Array.isArray(offers)) {
          offers.forEach(normalizeOffer);
        }
      }
    }
  }
  if (isRecord(value.progress)) {
    for (const progress of Object.values(value.progress)) {
      if (!isRecord(progress)) {
        continue;
      }
      if (progress.lastCompletedStationJob === "hunt") {
        progress.lastCompletedStationJob = "search";
      }
      if (isRecord(progress.explorationSites)) {
        for (const site of Object.values(progress.explorationSites)) {
          if (isRecord(site) && site.kind === "hunt") {
            site.kind = "search";
          }
        }
      }
    }
  }
  if (Array.isArray(value.seenConversations)) {
    value.seenConversations = value.seenConversations.map((id: unknown) =>
      typeof id === "string"
        ? id
            .replace(/^guidance:huntApproach:/u, "guidance:searchApproach:")
            .replace(/^guidance:huntSearch:/u, "guidance:searchArea:")
        : id,
    );
  }
}

/** Earlier saves gave Rivet's gift in a workshop panel, which could open another after it. */
function dropGiftPanel(value: Record<string, unknown>): void {
  if (isRecord(value.dialogue) && value.dialogue.context === "workshopGift") {
    value.dialogue = value.dialogue.next ?? null;
  }
  if (isRecord(value.dialogue)) {
    delete value.dialogue.gift;
  }
}

/** Earlier saves gave the hub Ada's ore as Use opened a panel, which has nothing left to do. */
function dropDepositPanel(value: Record<string, unknown>): void {
  if (isRecord(value.dialogue) && value.dialogue.context === "deposit") {
    value.dialogue = null;
  }
}

/** A saved conversation panel. */
function validDialogue(d: unknown): boolean {
  return (
    isRecord(d) &&
    ["title", "text", "context"].every((k) => typeof d[k] === "string") &&
    (d.page === undefined || isNonnegativeSafeInteger(d.page)) &&
    Array.isArray(d.choices) &&
    d.choices.every((c) => isRecord(c) && typeof c.id === "string" && typeof c.label === "string")
  );
}

/** The saved root once its shape, version and progress record are known. */
type SavedRoot = Record<string, unknown> & { progress: Record<string, unknown> };

/** One galaxy's progress: converts its superseded forms in place, then validates it. */
function checkGalaxyProgress(content: GameContent, value: SavedRoot, id: GalaxyNumber): boolean {
  const p = value.progress[id];
  if (isRecord(p)) {
    // Earlier saves recorded which Cartwheel prices their donations met; the donations suffice.
    delete p.cartwheelProjectPricing;
  }
  const layout = layoutContext(
    isRecord(p) && validGalaxyGeography(p.geography) ? p.geography : undefined,
  );
  if (
    isRecord(p) &&
    isRecord(p.explorationSites) &&
    validGalaxyGeography(p.geography) &&
    typeof p.geography.seed === "number" &&
    p.geography.seed <= 0xffffffff
  ) {
    dropRetiredExplorationSites(
      { ...layout, worldSide: GALAXY_SIDE },
      id,
      p.geography.seed,
      p.explorationSites,
    );
  }
  if (
    !isRecord(p) ||
    (p.sunflowerViaGrowers !== undefined &&
      (id !== 1 ||
        p.sunflowerViaGrowers !== true ||
        p.questComplete !== false ||
        p.stage !== 3 ||
        p.questItem !== "parts" ||
        !Array.isArray(p.known) ||
        !p.known.includes("growers"))) ||
    !validBossProgress(id, p) ||
    !validRedactProgress(id, p) ||
    !validClaimProgress(id, p) ||
    !validSounderProgress(id, p) ||
    (p.geography !== undefined && !validGalaxyGeography(p.geography)) ||
    (p.explorationSites !== undefined &&
      (!isRecord(p.geography) ||
        typeof p.geography.seed !== "number" ||
        !validExplorationSites(
          { ...layout, worldSide: GALAXY_SIDE },
          id,
          p.geography.seed,
          p.explorationSites,
        ))) ||
    (p.requiredSites !== undefined &&
      !(
        isRecord(p.requiredSites) &&
        Object.entries(p.requiredSites).every(
          ([siteId, point]) => destinationIds[id]?.includes(siteId) && vector(point),
        )
      )) ||
    (p.storyLead !== undefined &&
      !(
        typeof p.storyLead === "string" &&
        storyLeadPlaces(id as GalaxyNumber).includes(p.storyLead) &&
        isRecord(p.requiredSites) &&
        Object.hasOwn(p.requiredSites, p.storyLead)
      )) ||
    (p.leftAt !== undefined && !vector(p.leftAt)) ||
    (p.leftTrack !== undefined && !validTrack(p.leftTrack)) ||
    (p.friendStory !== undefined && !validFriendProgress(id as GalaxyNumber, p.friendStory)) ||
    (p.minedOre !== undefined && (id !== 2 || !validMinedOre(p.minedOre))) ||
    !validHostileStationSites(id, p.hostileSites) ||
    (isRecord(p.hostileSites) &&
      Object.keys(p.hostileSites).length > 0 &&
      (!isRecord(p.geography) || p.geography.seed === null || p.geography.seed === undefined)) ||
    !validEarthAnswers(content, id, p.earthAnswers) ||
    (p.markerKnowledge !== undefined && !validTargetKnowledge(p.markerKnowledge)) ||
    (p.andromeda !== undefined && (id !== 5 || !validAndromedaProgress(layout, p.andromeda))) ||
    (p.needle !== undefined && (id !== 4 || !readNeedleChapterProgress(p.needle))) ||
    (p.needleMemoryRead !== undefined &&
      (id !== 4 || p.holodisk !== true || typeof p.needleMemoryRead !== "boolean")) ||
    (p.courseBest !== undefined && (id !== 4 || !isNonnegativeSafeInteger(p.courseBest))) ||
    (p.phantom !== undefined &&
      (id !== 6 ||
        !validPhantomProgress(p.phantom) ||
        (p.phantom.aftermathComplete === true && (!p.questComplete || !p.holodisk)))) ||
    !Number.isInteger(p.stage) ||
    !isNonnegative(p.stage) ||
    Number(p.stage) > (id === 1 ? 4 : id === 5 ? 6 : 5) ||
    !strings(p.known) ||
    ![null, "food", "toolkit", "parts", ...(id === 5 ? ["beaconParts"] : [])].includes(
      p.questItem as string | null,
    ) ||
    (Array.isArray(p.known) &&
      p.known.some(
        (v) =>
          !destinationIds[id]?.includes(v) &&
          !(
            id === 5 &&
            typeof v === "string" &&
            (v === ANDROMEDA_REDACT.relayId || settlementById(layout, ECONOMY, v))
          ),
      )) ||
    (p.resolved === true && p.questComplete !== true) ||
    // Sunflower's and Andromeda's completing conversations hand over the holodisk.
    ((id === 1 || id === 5) && p.questComplete === true && p.holodisk !== true)
  ) {
    return false;
  }
  if (
    !["introduced", "questComplete", "resolved"].every((k) => typeof p[k] === "boolean") ||
    !["deposited", "destroyedEnemies", "discoveries"].every((k) => isNonnegative(p[k])) ||
    !["holodisk", "opened"].every((k) => typeof p[k] === "boolean") ||
    !stationIds(layout, id as GalaxyNumber, p.stations) ||
    !donations(id as GalaxyNumber, p.donated) ||
    !greetingCounts(layout, id as GalaxyNumber, p.greetings) ||
    (p.bossLosses !== undefined &&
      !(isNonnegativeSafeInteger(p.bossLosses) && Number(p.bossLosses) > 0)) ||
    (p.stageGreetings !== undefined && !validStageGreetingCounts(layout, id, p.stageGreetings)) ||
    (p.talks !== undefined && !stationTalks(layout, id as GalaxyNumber, p.talks)) ||
    (p.conversations !== undefined && !conversationReads(p.conversations)) ||
    (p.archieGreetings !== undefined &&
      (id !== 6 || !Number.isSafeInteger(p.archieGreetings) || Number(p.archieGreetings) < 1)) ||
    (p.lastCompletedStationJob !== undefined &&
      !STATION_JOB_TYPES.includes(
        p.lastCompletedStationJob as (typeof STATION_JOB_TYPES)[number],
      )) ||
    !chartedIds(layout, id as GalaxyNumber, p.charted) ||
    !unsoldCharts(p.charted as string[], p.unsoldCharts) ||
    (p.chartSaleReminder !== undefined &&
      (!Array.isArray(p.unsoldCharts) ||
        !p.unsoldCharts.length ||
        !isRecord(p.chartSaleReminder) ||
        !isNonnegative(p.chartSaleReminder.remaining) ||
        (p.chartSaleReminder.played !== undefined &&
          (p.chartSaleReminder.played !== true || p.chartSaleReminder.remaining !== 0)))) ||
    !revealedProjects(id, { donated: p.donated }, p.revealed) ||
    (p.metAllies !== undefined && !validMetAllies(id, p.donated, p.metAllies)) ||
    !validExploredRecord(p.explored) ||
    (p.activityCompleted !== undefined && typeof p.activityCompleted !== "boolean") ||
    (p.guides !== undefined && !isNonnegativeSafeInteger(p.guides)) ||
    (p.captainReleased !== undefined && p.captainReleased !== true) ||
    (p.marloUnmet !== undefined &&
      (id !== 3 || p.marloUnmet !== true || p.introduced !== true || Number(p.stage) > 2)) ||
    (p.replayScene !== undefined &&
      !(
        typeof p.replayScene === "string" &&
        Object.hasOwn(CARTWHEEL_STORY_SHIPS.scenes, p.replayScene)
      ))
  ) {
    return false;
  }
  return true;
}

/** An active boss needs its flight, and a saved flight is valid and agrees with progress. */
function checkFlight(content: GameContent, value: SavedRoot): boolean {
  const progress = value.progress as unknown as GameState["progress"];
  const sunflowerBoss = progress[1].capitalBoss;
  const needleBoss = progress[4].capitalBoss;
  const redact = progress[5].redact;
  const claim = progress[2].claim;
  if (
    (sunflowerBoss?.phase === "active" && (value.selectedGalaxy !== 1 || value.flight === null)) ||
    (needleBoss?.phase === "active" && (value.selectedGalaxy !== 4 || value.flight === null)) ||
    (redact?.phase === "active" && (value.selectedGalaxy !== 5 || value.flight === null)) ||
    (claim?.phase === "active" && (value.selectedGalaxy !== 2 || value.flight === null))
  ) {
    return false;
  }
  const whirlpool = progress[3];
  if (value.flight !== null) {
    const f = value.flight;
    if (
      !isRecord(f) ||
      !validFlightTopology(f.topology) ||
      (f.taskGuidance !== undefined && !validTaskGuidance(f.taskGuidance)) ||
      (f.exploration !== undefined &&
        !validExplorationState(
          {
            chunkSize: content.tuning.chunkSize,
            validRoleId: () => false,
            worldSide: f.topology.side,
          },
          f.exploration,
        )) ||
      (f.cartwheelMiningPatrol !== undefined &&
        (f.galaxy !== 2 || !validCartwheelPatrol(f.cartwheelMiningPatrol, f.time))) ||
      (f.needle !== undefined && (f.galaxy !== 4 || !validNeedleFlight(f.needle))) ||
      (f.claimAllies !== undefined && (f.galaxy !== 2 || !validAllyWing(f.claimAllies))) ||
      (f.allyVisit !== undefined && !validAllyVisit(f.galaxy as GalaxyNumber, f.allyVisit)) ||
      (f.engagedGroups !== undefined && !strings(f.engagedGroups)) ||
      (f.phantom !== undefined && (f.galaxy !== 6 || !validPhantomFlight(f.phantom))) ||
      f.galaxy !== value.selectedGalaxy ||
      !["player", "velocity", "facing"].every((k) => vector(f[k])) ||
      (f.thrust !== undefined && !vector(f.thrust)) ||
      ![
        "seed",
        "time",
        "shield",
        "sinceDamage",
        "dangerFor",
        "cargo",
        "fireCooldown",
        "freshDistance",
        "nextId",
      ].every((k) => isNonnegative(f[k])) ||
      !rechargeState(f) ||
      (f.awaitsSteering !== undefined && f.awaitsSteering !== true) ||
      (f.marlo !== undefined &&
        !(
          f.galaxy === 3 &&
          isRecord(f.marlo) &&
          Object.entries(f.marlo).every(
            ([key, value]) => ["called", "thanksDue"].includes(key) && value === true,
          )
        )) ||
      (f.secondWindPending !== undefined &&
        (f.secondWindPending !== true || Number(f.shield) <= 0)) ||
      (f.frigateDuels !== undefined &&
        !(
          isRecord(f.frigateDuels) &&
          Object.values(f.frigateDuels).every((clean) => typeof clean === "boolean")
        )) ||
      (f.recentDefeats !== undefined &&
        !(
          Array.isArray(f.recentDefeats) &&
          f.recentDefeats.every((at) => isNonnegative(at) && Number(at) <= Number(f.time))
        )) ||
      (f.track !== undefined && !validTrack(f.track)) ||
      (f.stationWelcome !== undefined &&
        !(
          isRecord(f.stationWelcome) &&
          typeof f.stationWelcome.station === "string" &&
          namesSavedStation(
            f as Pick<FlightState, "layoutSeed" | "whole">,
            ECONOMY,
            f.galaxy as GalaxyNumber,
            f.stationWelcome.station,
          ) &&
          Array.isArray(f.stationWelcome.lines) &&
          f.stationWelcome.lines.length >= 1 &&
          f.stationWelcome.lines.length <= 3 &&
          f.stationWelcome.lines.every((line) => isNonEmptyString(line) && line.length <= 256)
        )) ||
      !Number.isSafeInteger(f.cargo) ||
      !ammoCounts(f.ammo) ||
      (f.lastBump !== undefined && !Number.isFinite(f.lastBump)) ||
      (f.lastShipImpact !== undefined && !Number.isFinite(f.lastShipImpact)) ||
      (f.tow !== undefined && !vector(f.tow)) ||
      (f.friend !== undefined &&
        !(
          isRecord(f.friend) &&
          (f.friend.pack === undefined || f.friend.pack === true) &&
          (f.friend.tow === undefined || vector(f.friend.tow)) &&
          (f.friend.count === undefined ||
            (Number.isSafeInteger(f.friend.count) && Number(f.friend.count) >= 0)) &&
          (f.friend.follower === undefined || guidedCalf(f.friend.follower))
        )) ||
      (f.calf !== undefined && !guidedCalf(f.calf)) ||
      !upgradeLevels(f.levels)
    ) {
      return false;
    }
    const geography = (value.progress as unknown as GameState["progress"])[f.galaxy as GalaxyNumber]
      .geography;
    if (geography !== undefined && geography.seed !== f.seed) {
      return false;
    }
    const layout = layoutContext(geography);
    if (f.layoutSeed !== layout.layoutSeed || f.whole !== layout.whole) {
      return false;
    }
    const markerContext = f as unknown as FlightState;
    if (f.markerActors !== undefined && !validMarkerActors(markerContext, f.markerActors)) {
      return false;
    }
    const routes = destinationIds[value.selectedGalaxy as number] ?? [];
    if (f.combat !== undefined && !combatState(markerContext, content, routes, f.combat)) {
      return false;
    }
    if (
      !Number.isSafeInteger(f.seed) ||
      (f.encounterSeed !== undefined &&
        (!Number.isInteger(f.encounterSeed) ||
          (f.encounterSeed as number) < 0 ||
          (f.encounterSeed as number) > 0xffffffff)) ||
      !Number.isSafeInteger(f.nextId) ||
      !(
        f.freshChunk === null ||
        (typeof f.freshChunk === "string" && chunkCoordinates(f.freshChunk) !== null)
      )
    ) {
      return false;
    }
    if (
      !Object.hasOwn(WEAPON_CATALOG, String(f.weapon)) ||
      !strings(f.chunks) ||
      !Array.isArray(f.chunks) ||
      f.chunks.length > (ACTIVE_CHUNK_RADIUS * 2 + 1) ** 2 ||
      new Set(f.chunks).size !== f.chunks.length ||
      !f.chunks.every((key) => typeof key === "string" && chunkCoordinates(key) !== null) ||
      !validVisitedPages(f.visited)
    ) {
      return false;
    }
    if (f.ownedWeapons !== undefined && !weaponOwnership(f.ownedWeapons, f.weapon)) {
      return false;
    }
    if (f.storyCraft !== undefined && (f.galaxy !== 2 || !validStoryCraft(f.storyCraft))) {
      return false;
    }
    if (
      f.storyScene !== undefined &&
      !(
        isRecord(f.storyScene) &&
        isNonnegative(f.storyScene.at) &&
        typeof f.storyScene.lineDue === "boolean" &&
        typeof f.storyScene.id === "string" &&
        Object.hasOwn(CARTWHEEL_STORY_SHIPS.scenes, f.storyScene.id) &&
        (f.storyScene.approach === undefined ||
          (f.galaxy === 2 &&
            f.storyScene.id === "docking" &&
            validCartwheelApproach(f.storyScene.approach) &&
            (f.storyScene.lineDue || f.storyScene.approach.phase === "arrived"))) &&
        (f.storyScene.talkPage === undefined ||
          (f.galaxy === 2 &&
            f.storyScene.id === "docking" &&
            f.storyScene.lineDue &&
            isCartwheelDockingTalkPage(f.storyScene.talkPage) &&
            typeof f.time === "number" &&
            Number.isFinite(f.time) &&
            (isRecord(f.storyScene.approach)
              ? f.storyScene.approach.phase === "arrived"
              : f.time >= Number(f.storyScene.at) + CARTWHEEL_STORY_SHIPS.scenes.docking.duration)))
      )
    ) {
      return false;
    }
    // Travel arrivals are bounded by the destinations and stations Ada can reach.
    if (
      f.arrivals !== undefined &&
      !(Array.isArray(f.arrivals) && f.arrivals.length <= 256 && f.arrivals.every(vector))
    ) {
      return false;
    }
    if (
      (f.guardCues !== undefined && !strings(f.guardCues)) ||
      (f.summonedGuards !== undefined && !strings(f.summonedGuards)) ||
      (f.guardSummons !== undefined &&
        !(
          isRecord(f.guardSummons) &&
          Object.entries(f.guardSummons).every(
            ([id, at]) =>
              Array.isArray(f.guardCues) &&
              f.guardCues.includes(id) &&
              (at === null || isNonnegative(at)),
          )
        )) ||
      (f.encounterCells !== undefined &&
        !(
          isRecord(f.encounterCells) &&
          Object.entries(f.encounterCells).every(
            ([cell, pack]) =>
              /^-?\d+,-?\d+$/.test(cell) && (pack === null || typeof pack === "string"),
          )
        ))
    ) {
      return false;
    }
    if (
      !Array.isArray(f.objects) ||
      !Array.from(f.objects).every((object) =>
        spaceObject(markerContext, value.selectedGalaxy as GalaxyNumber, routes, object),
      )
    ) {
      return false;
    }
    if (
      !persistentWorld(
        value.selectedGalaxy as GalaxyNumber,
        routes,
        markerContext,
        f.objects,
        f.world,
      )
    ) {
      return false;
    }
    const story = storyFlight(
      value.progress as unknown as GameState["progress"],
      f as unknown as FlightState,
    );
    if (
      !bossFlightConsistent(1, sunflowerBoss, story) ||
      !bossFlightConsistent(4, needleBoss, story) ||
      !redactFlightConsistent(redact, story) ||
      !claimFlightConsistent(claim, story) ||
      !sounderFlightConsistent(whirlpool, story)
    ) {
      return false;
    }
    if (
      !validHostileStationEncounters(
        (value.progress as unknown as GameState["progress"])[value.selectedGalaxy as GalaxyNumber],
        f as unknown as FlightState,
      )
    ) {
      return false;
    }
    if (f.requiredPlans !== undefined) {
      if (!isRecord(f.requiredPlans)) {
        return false;
      }
      const progress = value.progress[value.selectedGalaxy as GalaxyNumber];
      const sites =
        isRecord(progress) && isRecord(progress.requiredSites) ? progress.requiredSites : {};
      const owned = new Set([
        ...f.objects.map((object) => object.id),
        ...Object.keys((f.world as PersistentWorldState).notables),
      ]);
      for (const [id, rawPlan] of Object.entries(f.requiredPlans)) {
        if (
          !routes.includes(id) ||
          !isRecord(rawPlan) ||
          Object.keys(rawPlan).length !== 3 ||
          !spaceObject(markerContext, value.selectedGalaxy as GalaxyNumber, routes, rawPlan.site)
        ) {
          return false;
        }
        let plan: AnyRequiredEncounterPlan;
        if (Object.hasOwn(rawPlan, "role")) {
          if (
            !Array.isArray(rawPlan.actors) ||
            !rawPlan.actors.every((actor) =>
              spaceObject(markerContext, value.selectedGalaxy as GalaxyNumber, routes, actor),
            )
          ) {
            return false;
          }
          const rolePlan = rawPlan as unknown as RequiredRoleEncounterPlan;
          if (!requiredRolePlanConsistent(value.selectedGalaxy as number, rolePlan)) {
            return false;
          }
          plan = rolePlan;
        } else {
          if (
            !spaceObject(
              markerContext,
              value.selectedGalaxy as GalaxyNumber,
              routes,
              rawPlan.leader,
            ) ||
            !Array.isArray(rawPlan.support) ||
            !rawPlan.support.every((actor) =>
              spaceObject(markerContext, value.selectedGalaxy as GalaxyNumber, routes, actor),
            )
          ) {
            return false;
          }
          const legacyPlan = rawPlan as unknown as RequiredEncounterPlan;
          if (!requiredPlanConsistent(legacyPlan)) {
            return false;
          }
          plan = legacyPlan;
        }
        const point = sites[id];
        if (
          plan.site.id !== id ||
          (isRecord(f.combat) &&
            Array.isArray(f.combat.routeEncounters) &&
            f.combat.routeEncounters.includes(id)) ||
          !isRecord(point) ||
          plan.site.x !== point.x ||
          plan.site.y !== point.y
        ) {
          return false;
        }
        for (const actor of requiredPlanObjects(plan)) {
          if (owned.has(actor.id)) {
            return false;
          }
          owned.add(actor.id);
          if (
            isRecord(f.markerActors) &&
            isRecord(f.markerActors.knowledge) &&
            Object.hasOwn(f.markerActors.knowledge, actor.id)
          ) {
            return false;
          }
        }
      }
    }
    const pending = (f as unknown as FlightState).phantom?.pendingEncounter;
    if (pending !== undefined) {
      const flight = f as unknown as FlightState;
      if (
        !pending.actors.every((actor) => spaceObject(flight, 6, routes, actor)) ||
        !pendingPhantomEncounterUnshared(flight, pending)
      ) {
        return false;
      }
      if (pending.kind === "blockades") {
        const broken =
          (value.progress[value.selectedGalaxy as GalaxyNumber] as unknown as GalaxyProgress)
            .phantom?.broken ?? [];
        const expected = PHANTOM_DESTINATIONS.filter((id) => !broken.includes(id));
        if (
          Object.keys(pending.blockades).length !== expected.length ||
          expected.some((id) => !Object.hasOwn(pending.blockades, id))
        ) {
          return false;
        }
      }
    }
    if (f.combat !== undefined && !unloadedPackState(f.objects, f.world, f.combat)) {
      return false;
    }
    if (
      !Array.isArray(f.mines) ||
      !Array.from(f.mines).every(
        (mine) =>
          isRecord(mine) &&
          vector(mine) &&
          typeof mine.id === "string" &&
          typeof mine.ownerId === "string" &&
          isFiniteNumber(mine.age) &&
          isFiniteNumber(mine.damage) &&
          mine.damage > 0 &&
          (mine.end === undefined ||
            (isRecord(mine.end) &&
              isNonnegative(mine.end.age) &&
              ["fizzle", "pop"].includes(String(mine.end.kind)))),
      )
    ) {
      return false;
    }
    if (
      f.enemyBeams !== undefined &&
      !(Array.isArray(f.enemyBeams) && Array.from(f.enemyBeams).every(pendingEnemyBeam))
    ) {
      return false;
    }
    const pendingPellets = f.pendingPellets;
    if (
      pendingPellets !== undefined &&
      (!Array.isArray(pendingPellets) ||
        !Array.from(pendingPellets).every(
          (entry) =>
            isRecord(entry) &&
            isFiniteNumber(entry.delay) &&
            entry.delay > 0 &&
            isRecord(entry.shot) &&
            entry.shot.projectile === "dot" &&
            isFiniteNumber(entry.shot.life) &&
            entry.shot.life > 0 &&
            entry.shot.fade !== undefined,
        ))
    ) {
      return false;
    }
    if (
      !Array.isArray(f.shots) ||
      ![...f.shots, ...(pendingPellets ?? []).map(({ shot }) => shot)].every(
        (s) =>
          isRecord(s) &&
          vector(s) &&
          vector(s.velocity) &&
          typeof s.id === "string" &&
          typeof s.enemy === "boolean" &&
          (s.ally === undefined || (s.ally === true && !s.enemy)) &&
          typeof s.piercing === "boolean" &&
          (s.projectile === undefined ||
            ["bolt", "missile", "dot"].includes(String(s.projectile))) &&
          isFiniteNumber(s.damage) &&
          s.damage > 0 &&
          (s.blast === undefined ||
            (s.projectile === "missile" && isFiniteNumber(s.blast) && s.blast > 0)) &&
          (s.enemyWeapon === undefined ||
            (s.enemy && s.enemyWeapon === "ringBurst" && s.projectile === "bolt")) &&
          (s.fan === undefined ||
            (s.projectile === "bolt" &&
              isRecord(s.fan) &&
              Number.isInteger(s.fan.count) &&
              Number(s.fan.count) > 1 &&
              vector(s.fan.origin))) &&
          (s.fade === undefined ||
            (s.projectile === "dot" &&
              isRecord(s.fade) &&
              isFiniteNumber(s.fade.initialLife) &&
              s.fade.initialLife > 0 &&
              isFiniteNumber(s.fade.projectedRange) &&
              s.fade.projectedRange > 0 &&
              isFiniteNumber(s.fade.fadeStartFraction) &&
              s.fade.fadeStartFraction >= 0 &&
              s.fade.fadeStartFraction < 1 &&
              isFiniteNumber(s.life) &&
              s.life <= s.fade.initialLife)) &&
          isFiniteNumber(s.life) &&
          strings(s.hitIds),
      )
    ) {
      return false;
    }
  }
  return true;
}

/** A held story names a page the saved progress can reach, with a consistent sleep clock. */
function checkPendingStory(content: GameContent, value: SavedRoot): boolean {
  const pending = value.pendingStory;
  if (
    !isRecord(pending) ||
    !Object.hasOwn(pending, "cursor") ||
    !Object.hasOwn(pending, "slept") ||
    !Reflect.ownKeys(pending).every((key) => {
      if (key !== "cursor" && key !== "slept" && key !== "changedReplayFrom") {
        return false;
      }
      const descriptor = Object.getOwnPropertyDescriptor(pending, key);
      return descriptor && "value" in descriptor && descriptor.enumerable;
    }) ||
    !isFiniteNumber(pending.slept) ||
    pending.slept < 0
  ) {
    return false;
  }
  const state = value as unknown as GameState;
  const position = readStoryCursor(
    {
      resolve: (reference) =>
        resolveStoryScene(
          {
            canReplay: (galaxy) => canReplayEarthChapter(content, state, galaxy),
            content,
            holodisks: holodisksHeld(state.progress),
            labels: {
              next: content.labels.next,
              pickUpRock: content.labels.pickUpRock,
            },
          },
          reference,
        ),
    },
    pending.cursor,
  );
  if (!position || (!currentPage(position).sleep && pending.slept !== 0)) {
    return false;
  }
  if (Object.hasOwn(pending, "changedReplayFrom")) {
    const previous = pending.changedReplayFrom;
    const choice = position.trail.at(-1);
    const galaxy = position.scene.replayGalaxy;
    if (
      typeof previous !== "string" ||
      previous === position.page ||
      galaxy === undefined ||
      choice?.scene !== position.scene ||
      (choice.page !== "opening" && choice.page !== "resolution") ||
      state.progress[galaxy].earthAnswers?.[choice.page] !== position.page
    ) {
      return false;
    }
    const choices = choice.scene.pages.find(({ id }) => id === choice.page)?.choices;
    if (
      !choices?.some(({ next }) => next === previous) ||
      !choices.some(({ next }) => next === position.page)
    ) {
      return false;
    }
  }
  const firstReplay = position.trail.findIndex(({ scene }) => scene.lead === "replay");
  if (position.scene.lead === "replay") {
    const start = firstReplay === -1 ? position.trail.length : firstReplay;
    const room = position.trail[start - 1];
    if (
      state.mode !== "home" ||
      state.flight !== null ||
      room?.page !== "room" ||
      position.trail.slice(start).some(({ scene }) => scene !== position.scene)
    ) {
      return false;
    }
  } else if (firstReplay !== -1) {
    return false;
  }
  return true;
}

/**
 * Cartwheel's second ore goal was once 100: a save that Mica already waited in counts as having
 * met today's goal, also when no Cartwheel flight is left to show Mica.
 */
function keepMicaReady(content: GameContent, { flight, progress }: GameSave): void {
  const cartwheel = progress[2];
  const ready =
    flight?.galaxy === 2
      ? flight.objects.some((object) => object.kind === "destination" && object.id === "miner")
      : cartwheel.deposited >= 100;
  if (cartwheel.stage === 2 && ready) {
    cartwheel.deposited = Math.max(cartwheel.deposited, content.tuning.miningMilestones[1]);
  }
}

/** Earlier saves keep a station talk's read topics with the talk. */
function moveTalkReads({ progress }: GameSave): void {
  for (const id of GALAXY_NUMBERS) {
    const { talks } = progress[id];
    for (const talk of Object.values(talks ?? {}) as { context: string; read?: string[] }[]) {
      if (talk.read) {
        progress[id].conversations = {
          [talk.context]: { topics: talk.read },
          ...progress[id].conversations,
        };
        delete talk.read;
      }
    }
  }
}

/** Lowers values above tuning limits and converts superseded flight values, after validation. */
function normalizeRestored(content: GameContent, restored: GameSave): void {
  keepMicaReady(content, restored);
  moveTalkReads(restored);
  // A value above a limit that tuning sets is lowered to it, so a tuning change keeps the save.
  restored.economy.ammo = clampAmmo(ECONOMY, restored.economy.ammo);
  const creditLimit = ECONOMY.shieldRecharge.capacityPerOre;
  if (restored.economy.shieldRechargeCredit !== undefined) {
    restored.economy.shieldRechargeCredit = Math.min(
      restored.economy.shieldRechargeCredit,
      creditLimit,
    );
  }
  for (const id of GALAXY_NUMBERS) {
    const reminder = restored.progress[id].chartSaleReminder;
    if (reminder && reminder.remaining > CHART_SALE_REMINDER_SECONDS) {
      reminder.remaining = CHART_SALE_REMINDER_SECONDS;
    }
  }
  if (restored.allyVisitWait !== undefined) {
    restored.allyVisitWait = Math.min(restored.allyVisitWait, ALLY_VISITS.intervalSeconds);
  }
  const visit = restored.flight?.allyVisit;
  if (visit?.meeting !== undefined) {
    visit.meeting = Math.min(visit.meeting, ALLY_VISITS.meetingSeconds);
  }
  if (restored.pendingStory) {
    restored.pendingStory.slept = Math.min(restored.pendingStory.slept, OVERNIGHT_SLEEP.seconds);
  }
  if (restored.flight) {
    const { flight } = restored;
    // checkFlight accepted only the current chart, whose shared record skips per-query validation.
    flight.topology = CURRENT_FLIGHT_TOPOLOGY;
    flight.ammo = clampAmmo(ECONOMY, flight.ammo);
    flight.shield = Math.min(flight.shield, shipTuning(ECONOMY, content, flight.levels).shieldMax);
    if (flight.shieldRechargeCredit !== undefined) {
      flight.shieldRechargeCredit = Math.min(flight.shieldRechargeCredit, creditLimit);
    }
    // Collected sites are null tombstones.
    for (const object of [
      ...restored.flight.objects,
      ...Object.values(restored.flight.world.notables),
    ]) {
      if (object) {
        capHull(flight.galaxy, object);
      }
    }
    const { track } = restored.flight;
    if (
      track?.kind === "quest" &&
      (/^lead:[1-6]:.+$/u.test(track.id) ||
        GALAXY_NUMBERS.some((galaxy) => galaxyProjects(galaxy).some(({ id }) => id === track.id)))
    ) {
      delete restored.flight.track;
    }
  }
}

/**
 * Restores the current format only; before version 1 an older save is not migrated. Other
 * versions and missing or malformed fields are rejected whole, so the store resets them: a partial
 * restore can invalidate quest state. A value above a limit that tuning sets is lowered to it.
 * The result shares no references with `saved`.
 */
export function restoreSave(saved: unknown): GameState | null {
  return restoreGameSave(CONTENT, saved);
}

export function restoreGameSave(content: GameContent, saved: unknown): GameState | null {
  try {
    const value: unknown = typeof saved === "string" ? JSON.parse(saved) : structuredClone(saved);
    if (
      !isRecord(value) ||
      value.version !== SAVE_VERSION ||
      !["home", "space"].includes(String(value.mode)) ||
      !GALAXY_NUMBERS.includes(value.selectedGalaxy as GalaxyNumber) ||
      !isRecord(value.progress)
    ) {
      return null;
    }
    dropRetiredWorldContent(value);
    normalizeSearchJobs(value);
    defaultRadarLevel(value);
    fitNeedleRings(value);
    dropFormerEarthAnswers(value);
    fitFrontGun(value);
    fitHammerMounts(value);
    if (
      !Array.isArray(value.unlocked) ||
      !value.unlocked.includes(1) ||
      value.unlocked.some((v) => !GALAXY_NUMBERS.includes(v as GalaxyNumber)) ||
      !value.unlocked.includes(value.selectedGalaxy)
    ) {
      return null;
    }
    const { newGalaxies, unlocked } = value;
    if (
      newGalaxies !== undefined &&
      (!Array.isArray(newGalaxies) ||
        newGalaxies.length === 0 ||
        !newGalaxies.every((galaxy) => unlocked.includes(galaxy)))
    ) {
      return null;
    }
    if (
      typeof value.notice !== "string" ||
      (value.projectReminder !== undefined &&
        !GALAXY_NUMBERS.includes(value.projectReminder as GalaxyNumber)) ||
      !["prologueSeen", "announceGalaxy", "started"].every(
        (key) => typeof value[key] === "boolean",
      ) ||
      !strings(value.seenConversations) ||
      !achievementState(value.achievements)
    ) {
      return null;
    }
    const root = value as SavedRoot;
    for (const id of GALAXY_NUMBERS) {
      if (!checkGalaxyProgress(content, root, id)) {
        return null;
      }
    }
    const progress = value.progress as unknown as GameState["progress"];
    if (
      !economyState(value.economy) ||
      !jobsState(progress, value.jobs) ||
      !optionalTasks(progress, value.tasks) ||
      !(value.docked === null || (typeof value.docked === "string" && value.mode === "space"))
    ) {
      return null;
    }
    dropGiftPanel(value);
    dropDepositPanel(value);
    if (isRecord(value.flight)) {
      dropRetiredChatter(value.flight.phantom);
    }
    if (value.dialogue !== null && !validDialogue(value.dialogue)) {
      return null;
    }
    if (!([undefined, true, "ammo", "multiLaser"] as unknown[]).includes(value.rivetGift)) {
      return null;
    }
    if (value.allyVisitWait !== undefined && !isNonnegative(value.allyVisitWait)) {
      return null;
    }
    if (!validStationRestock(progress, value.economy, value.stationRestock)) {
      return null;
    }
    if (!checkFlight(content, root)) {
      return null;
    }
    if (value.mode === "space" && value.flight === null) {
      return null;
    }
    if (value.pendingStory !== undefined && !checkPendingStory(content, root)) {
      return null;
    }
    const restored = value as unknown as GameState;
    normalizeRestored(content, restored);
    return restored;
  } catch {
    return null;
  }
}

export const SAVE_RESTORE: SaveRestore = { restoreGameSave, restoreSave };
