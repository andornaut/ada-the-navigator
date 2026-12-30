import { ECONOMY } from "../data/economy.ts";
import { AMBIENT_PACK_PREFIX, ordinaryHeavy } from "../data/enemyIdentity.ts";
import { RESPAWN_RADIUS, SIMULATION_RADIUS } from "../data/ranges.ts";
import { SLOT_ROCK_CLUMPS } from "../data/spawnTargets.ts";
import type { GameContent, Vec } from "../data/types.ts";
import { enemyDefeated, type EnemyState } from "./ai/index.ts";
import { markerActorTracked } from "./markerKnowledge.ts";
import { stationGuardSite, worldStationById } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { chunkCoordinates } from "./visited.ts";
import {
  periodicWorldGrid,
  worldCell,
  worldCellAt,
  worldCellCenter,
  type WorldCellContext,
  worldCellKey,
  worldCellsNear,
  worldDistance,
  type WorldGrid,
} from "./world/index.ts";

export interface GeographyContext extends WorldCellContext {
  readonly retainedEncounters?: ReadonlySet<string>;
}

/** The simulation radius in whole chunks of 512 (gameplay/rules.md "Ranges"). */
export const ACTIVE_CHUNK_RADIUS = 5;
const archived = new WeakMap<FlightState, Set<string>>();
const emptyIds: ReadonlySet<string> = new Set();
const questGuardRecovery = new WeakMap<FlightState, ReadonlySet<string>>();
interface WorldIndex {
  worldSide: number | undefined;
  chunks: Map<string, Set<string>>;
  packs: Record<string, number>;
  routes: Map<string, Set<string>>;
}
const indexes = new WeakMap<FlightState["world"], WorldIndex>();

export function archivedObjectIds(flight: FlightState): ReadonlySet<string> {
  return archived.get(flight) ?? emptyIds;
}
export function beginFlightStep(flight: FlightState): void {
  archived.set(flight, new Set());
}
function coordinates(context: GeographyContext, content: GameContent, point: Vec): Vec {
  return worldCellAt(periodicWorldGrid(context, content.tuning.chunkSize), point);
}
function key(context: GeographyContext, content: GameContent, point: Vec): string {
  const at = coordinates(context, content, point);
  return `${at.x},${at.y}`;
}
/** A live enemy: not destroyed, and not a salvaged heavy, which is spared and powered down. */
export function liveEnemy(object: SpaceObject): boolean {
  return (
    object.kind === "enemy" &&
    object.hp > 0 &&
    (!object.enemy || (!enemyDefeated(object.enemy) && !object.enemy.salvaged))
  );
}
/** A disabled or salvaged heavy: a salvage outcome, retained like a required actor. */
export function salvageOutcome(object: SpaceObject): boolean {
  return (
    object.kind === "enemy" &&
    object.hp > 0 &&
    object.enemy !== undefined &&
    ordinaryHeavy(object.enemy.archetype) &&
    (object.enemy.disabled || object.enemy.salvaged)
  );
}
/**
 * Whether streaming retains an object as a notable: a persistent object, a salvage outcome or
 * an escort of a retained leader. Every other enemy is ambient and despawns.
 */
export function retainedObject(
  leader: (id: string) => SpaceObject | null | undefined,
  object: SpaceObject,
): boolean {
  if (persistentObject(object) || salvageOutcome(object)) {
    return true;
  }
  const escortOf = object.enemy?.escortOf;
  const lead = escortOf ? leader(escortOf) : undefined;
  return lead != null && lead !== object && (persistentObject(lead) || salvageOutcome(lead));
}
/**
 * A retained ship that streams out mid-chase is stored settled at home: not engaged, with no
 * last-seen position, its pursuit clocks at zero and its latches cleared. It moves home only
 * when home is outside the simulation radius too, so it never appears or vanishes in view. A
 * ship at rest, a fleeing ship, whose morale flight is an outcome, a disabled or salvaged hulk
 * and a hostile station keep their state as it is.
 */
function settleAtHome(context: GeographyContext, flight: FlightState, object: SpaceObject): void {
  const enemy = object.enemy;
  if (
    !enemy ||
    enemy.disabled ||
    enemy.salvaged ||
    enemy.fleeing ||
    enemy.archetype === "hostileStation" ||
    !(
      enemy.engaged ||
      enemy.returning ||
      enemy.lastSeen !== null ||
      enemy.pursuitSeconds > 0 ||
      enemy.retreat !== undefined ||
      enemy.foughtAt !== undefined ||
      enemy.hitAt !== undefined
    )
  ) {
    return;
  }
  settle(enemy);
  if (worldDistance(context, enemy.home, flight.player) > SIMULATION_RADIUS) {
    moveHome(object, enemy);
  }
}
/** Ends a ship's fight: its latches, last-seen position and pursuit clocks clear. */
function settle(enemy: EnemyState): void {
  enemy.engaged = false;
  enemy.lastSeen = null;
  enemy.lastSeenAge = 0;
  enemy.pursuitSeconds = 0;
  enemy.returning = false;
  if (enemy.returnSeconds !== undefined) {
    enemy.returnSeconds = 0;
  }
  delete enemy.foughtAt;
  delete enemy.inCombat;
  delete enemy.hitAt;
  delete enemy.retreat;
  delete enemy.circleFlip;
  delete enemy.manoeuvre;
  delete enemy.move;
  delete enemy.lineOfSight;
}
function moveHome(object: SpaceObject, enemy: EnemyState): void {
  object.x = enemy.home.x;
  object.y = enemy.home.y;
  enemy.position = { ...enemy.home };
  enemy.velocity = { x: 0, y: 0 };
  enemy.heading = null;
}
/**
 * Sends home each fighting ship within `radius` of `point` whose home is farther from it, before
 * the flight's first frame: a boss that followed Ada into an earlier flight's end does not meet her.
 */
export function clearShipsHome(
  context: GeographyContext,
  point: Vec,
  radius: number,
  flight: FlightState,
): void {
  for (const object of flight.objects) {
    const { enemy } = object;
    if (!enemy || enemy.disabled || enemy.salvaged || enemy.archetype === "hostileStation") {
      continue;
    }
    const near = worldDistance(context, object, point);
    if (near < radius + object.radius && worldDistance(context, enemy.home, point) > near) {
      settle(enemy);
      moveHome(object, enemy);
    }
  }
}
/** Forgets an ambient actor's marker knowledge, so it must be seen again to be marked. */
function forgetActor(flight: FlightState, id: string): void {
  if (markerActorTracked(flight, id)) {
    delete flight.markerActors!.knowledge[id];
  }
}
/** A guard that still blocks its route: neither disabled nor destroyed. */
function blockingGuard(object: SpaceObject): boolean {
  return liveEnemy(object) && !object.enemy?.disabled;
}
export function persistentObject(object: SpaceObject): boolean {
  return (
    object.persistent === true ||
    object.kind === "destination" ||
    object.kind === "station" ||
    object.id.startsWith("whale-debris:") ||
    object.routeId !== undefined ||
    // Open-space encounters opt out so they regenerate by pack instead of accumulating.
    (object.persistent !== false &&
      object.kind === "enemy" &&
      object.enemy !== undefined &&
      ["frigate", "capital", "platform"].includes(object.enemy.archetype))
  );
}
/** Untouched seeded stations carry no object state beyond their canonical descriptor. */
function derivedStation(
  context: GeographyContext,
  flight: FlightState,
  object: SpaceObject,
): boolean {
  if (
    object.kind !== "station" ||
    Object.keys(object).length !== 6 ||
    object.hp !== 1 ||
    object.radius !== ECONOMY.station.radius
  ) {
    return false;
  }
  const site = worldStationById(context, ECONOMY, flight.galaxy, object.id);
  return site !== null && site.x === object.x && site.y === object.y;
}

function account(
  context: GeographyContext,
  content: GameContent,
  index: WorldIndex,
  object: SpaceObject,
  add: boolean,
): void {
  const at = key(context, content, object);
  const chunk = index.chunks.get(at) ?? new Set<string>();
  if (add) {
    chunk.add(object.id);
    index.chunks.set(at, chunk);
  } else {
    chunk.delete(object.id);
    if (!chunk.size) {
      index.chunks.delete(at);
    }
  }
  if (!liveEnemy(object)) {
    return;
  }
  const packId = object.enemy?.packId;
  if (packId) {
    const count = (index.packs[packId] ?? 0) + (add ? 1 : -1);
    if (count > 0) {
      index.packs[packId] = count;
    } else {
      delete index.packs[packId];
    }
  }
  if (object.routeId && blockingGuard(object)) {
    const guards = index.routes.get(object.routeId) ?? new Set<string>();
    if (add) {
      guards.add(object.id);
      index.routes.set(object.routeId, guards);
    } else {
      guards.delete(object.id);
      if (!guards.size) {
        index.routes.delete(object.routeId);
      }
    }
  }
}
function indexWorld(
  context: GeographyContext,
  content: GameContent,
  flight: FlightState,
): WorldIndex {
  let index = indexes.get(flight.world);
  if (!index || index.worldSide !== context.worldSide) {
    index = { chunks: new Map(), packs: {}, routes: new Map(), worldSide: context.worldSide };
    for (const object of Object.values(flight.world.notables)) {
      if (object) {
        account(context, content, index, object, true);
      }
    }
    indexes.set(flight.world, index);
  }
  return index;
}
export function worldRetainedPackMembers(
  context: GeographyContext,
  content: GameContent,
  flight: FlightState,
): Readonly<Record<string, number>> {
  const retained = indexWorld(context, content, flight).packs;
  const unloaded = flight.combat?.unloadedPackMembers;
  if (!unloaded) {
    return retained;
  }
  const counts = { ...retained };
  for (const [id, count] of Object.entries(unloaded)) {
    counts[id] = (counts[id] ?? 0) + count;
  }
  return counts;
}
export function retainedRouteBlocked(id: string, flight: FlightState): boolean {
  const index = indexes.get(flight.world);
  return index
    ? Boolean(index.routes.get(id)?.size)
    : Object.values(flight.world.notables).some(
        (object) => object !== null && object.routeId === id && blockingGuard(object),
      );
}
function activate(
  context: GeographyContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): void {
  const object = flight.world.notables[id];
  if (!object) {
    return;
  }
  account(context, content, indexWorld(context, content, flight), object, false);
  delete flight.world.notables[id];
  if (!flight.objects.some((active) => active.id === object.id)) {
    flight.objects.push(object);
  }
}
interface ActivationNeighbourhood {
  readonly grid: WorldGrid;
  readonly cell: Vec;
  readonly keys: readonly string[];
}
const activationNeighbourhoods = new WeakMap<FlightState, ActivationNeighbourhood>();

export function worldActivateFlightRegion(
  context: GeographyContext,
  content: GameContent,
  point: Vec,
  flight: FlightState,
): void {
  const grid = periodicWorldGrid(context, content.tuning.chunkSize);
  const cell = worldCellAt(grid, point);
  let neighbourhood = activationNeighbourhoods.get(flight);
  if (
    !neighbourhood ||
    neighbourhood.cell.x !== cell.x ||
    neighbourhood.cell.y !== cell.y ||
    neighbourhood.grid.worldSide !== grid.worldSide ||
    neighbourhood.grid.nominalPitch !== grid.nominalPitch ||
    neighbourhood.grid.pitch !== grid.pitch ||
    neighbourhood.grid.phase !== grid.phase ||
    neighbourhood.grid.periodCells !== grid.periodCells
  ) {
    const center = worldCellCenter(grid, cell);
    neighbourhood = {
      cell,
      grid,
      keys: Array.from(worldCellsNear(grid, RESPAWN_RADIUS + grid.pitch, center), (at) =>
        worldCellKey(grid, at),
      ),
    };
    activationNeighbourhoods.set(flight, neighbourhood);
  }
  const index = indexWorld(context, content, flight);
  for (const key of neighbourhood.keys) {
    // Only keys are cached: each invocation reads and snapshots the live membership. Retained
    // notables return within the respawn radius and stream out beyond the simulation radius.
    for (const id of [...(index.chunks.get(key) ?? [])]) {
      const object = flight.world.notables[id];
      if (object && worldDistance(context, object, point) <= RESPAWN_RADIUS) {
        activate(context, content, id, flight);
      }
    }
  }
}
/** Discards a temporary notable without retaining a defeat tombstone. */
export function worldDiscardNotable(
  context: GeographyContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): void {
  const previous = flight.world.notables[id];
  if (previous) {
    account(context, content, indexWorld(context, content, flight), previous, false);
  }
  delete flight.world.notables[id];
}
/**
 * The role of a platform's escort: ambient, yet a destroyed one leaves a casualty record so it is
 * not placed again within the flight (gameplay/ships.md "Platforms").
 */
export const PLATFORM_ESCORT_ROLE = "platform-escort";

/** Ore fields' ids start with `ore:`, which no other ambient pack's key does. */
const ORE_DEFENCE_PREFIX = `${AMBIENT_PACK_PREFIX}ore:`;
/**
 * The pack that defends ore field `fieldId`: ambient, yet a destroyed member leaves a casualty
 * record like a platform's escort (gameplay/ships.md "Ore field defence").
 */
export function oreDefencePackId(fieldId: string): string {
  return ambientPackId(fieldId);
}

/** Null records suppress defeated notable identities before any later template admission. */
export function worldRecordObjectRemoval(
  context: GeographyContext,
  content: GameContent,
  object: SpaceObject,
  flight: FlightState,
): void {
  if (
    object.role === PLATFORM_ESCORT_ROLE ||
    (!persistentObject(object) && object.enemy?.packId?.startsWith(ORE_DEFENCE_PREFIX))
  ) {
    forgetActor(flight, object.id);
    flight.world.notables[object.id] = null;
    return;
  }
  if (!persistentObject(object)) {
    // An ambient enemy leaves no casualty record or marker knowledge.
    if (object.kind === "enemy") {
      forgetActor(flight, object.id);
    }
    return;
  }
  const previous = Object.hasOwn(flight.world.notables, object.id)
    ? flight.world.notables[object.id]
    : undefined;
  if (previous) {
    account(context, content, indexWorld(context, content, flight), previous, false);
  }
  flight.world.notables[object.id] = null;
}
/** Noncombat removal preserves the casualty denominator while the pack remains represented. */
export function recordUnloadedPackMember(object: SpaceObject, flight: FlightState): void {
  const packId = object.enemy?.packId;
  const state = flight.combat;
  if (
    !liveEnemy(object) ||
    persistentObject(object) ||
    !packId ||
    !state ||
    !Object.hasOwn(state.initialPackSizes, packId)
  ) {
    return;
  }
  const unloaded = (state.unloadedPackMembers ??= {});
  unloaded[packId] = (unloaded[packId] ?? 0) + 1;
}

/** Existing required formations remain active with their site's normal chunk neighbourhood. */
function activateQuestGuardRecovery(
  context: GeographyContext,
  content: GameContent,
  flight: FlightState,
): ReadonlySet<string> {
  const leaders = questGuardRecovery.get(flight);
  if (!leaders?.size) {
    return emptyIds;
  }
  const actors = new Map([
    ...Object.values(flight.world.notables).flatMap((object) =>
      object ? [[object.id, object] as const] : [],
    ),
    ...flight.objects.map((object) => [object.id, object] as const),
  ]);
  const active = new Set<string>();
  for (const id of leaders) {
    const guard = actors.get(id);
    if (
      !guard?.enemy ||
      guard.enemy.archetype !== "frigate" ||
      guard.enemy.disabled ||
      !liveEnemy(guard)
    ) {
      continue;
    }
    const site = stationGuardSite({ content, flight }, guard);
    if (
      site.status !== "present" ||
      worldDistance(context, site.center, flight.player) > SIMULATION_RADIUS
    ) {
      continue;
    }
    for (const actor of actors.values()) {
      if ((actor.id === id || actor.enemy?.escortOf === id) && liveEnemy(actor)) {
        active.add(actor.id);
      }
    }
  }
  for (const id of active) {
    activate(context, content, id, flight);
  }
  return active;
}

/** Ephemeral membership is reconstructed from each continued flight, never serialized. */
export function retainQuestGuardRecovery(
  context: GeographyContext,
  content: GameContent,
  guardIds: ReadonlySet<string>,
  flight: FlightState,
): ReadonlySet<string> {
  questGuardRecovery.set(flight, new Set(guardIds));
  return activateQuestGuardRecovery(context, content, flight);
}

/**
 * Streams the active region (gameplay/rules.md "Persistence and regeneration"): objects beyond
 * the simulation radius leave it. Retained objects become notables, a ship stored settled at
 * home; ambient enemies despawn with their whole pack, leaving no casualty record or marker
 * knowledge. A chunk's record lapses once any of it lies beyond the simulation radius.
 */
export function worldSyncFlightRegion(
  context: GeographyContext,
  content: GameContent,
  flight: FlightState,
): void {
  const questGuards = activateQuestGuardRecovery(context, content, flight);
  worldActivateFlightRegion(context, content, flight.player, flight);
  const index = indexWorld(context, content, flight);
  const active: SpaceObject[] = [];
  let removed = archived.get(flight);
  if (!removed) {
    removed = new Set();
    archived.set(flight, removed);
  }
  // Only a ship that leaves or follows a leader asks, so the loaded objects are indexed then.
  const objects = flight.objects;
  let loaded: Map<string, SpaceObject> | undefined;
  const leader = (id: string) => {
    loaded ??= new Map(objects.map((object) => [object.id, object] as const));
    return loaded.get(id) ?? flight.world.notables[id];
  };
  const grid = periodicWorldGrid(context, content.tuning.chunkSize);
  // A chunk keeps its record while all of it lies within the simulation radius.
  const recorded = (cell: Vec) =>
    worldDistance(context, worldCellCenter(grid, cell), flight.player) + grid.pitch / Math.SQRT2 <=
    SIMULATION_RADIUS;
  // A static clump rock may lie beside the chunk that plans it, so it also stays while that
  // chunk keeps its record, and returns when the chunk generates again.
  const inRange = (object: SpaceObject) => {
    if (worldDistance(context, object, flight.player) <= SIMULATION_RADIUS) {
      return true;
    }
    const [kind, owner = ""] = object.id.split(":");
    const cell =
      object.kind === "rock" && kind === SLOT_ROCK_CLUMPS.kind && chunkCoordinates(owner);
    return Boolean(cell && recorded(cell));
  };
  // An ambient pack streams out together, once none of its members is within range.
  const nearPacks = new Set<string>();
  for (const object of flight.objects) {
    const pack = object.enemy?.packId;
    if (pack && liveEnemy(object) && !retainedObject(leader, object) && inRange(object)) {
      nearPacks.add(encounterOf(pack));
    }
  }
  for (const object of flight.objects) {
    const pack = object.enemy?.packId;
    if (
      object.kind === "destination" ||
      object.id.startsWith("whale-debris:") ||
      // A summoned guard stays loaded while it flies toward Ada (flight.ts cueGuards).
      flight.summonedGuards?.includes(object.id) ||
      questGuards.has(object.id) ||
      inRange(object) ||
      (pack && !retainedObject(leader, object) && nearPacks.has(encounterOf(pack)))
    ) {
      active.push(object);
      continue;
    }
    removed.add(object.id);
    const retained = retainedObject(leader, object);
    if (retained && !derivedStation(context, flight, object)) {
      if (object.hp > 0 && !(object.kind === "enemy" && !liveEnemy(object))) {
        // Salvage outcomes and escorts of retained leaders stay retained from here on.
        if (object.kind === "enemy" && !persistentObject(object)) {
          object.persistent = true;
        }
        settleAtHome(context, flight, object);
        flight.world.notables[object.id] = object;
        account(context, content, index, object, true);
      } else {
        worldRecordObjectRemoval(context, content, object, flight);
      }
    } else {
      if (object.kind === "enemy") {
        forgetActor(flight, object.id);
      }
      recordUnloadedPackMember(object, flight);
    }
  }
  flight.objects = active;
  const seen = new Set<string>();
  const chunks = flight.chunks.flatMap((value) => {
    const point = chunkCoordinates(value);
    if (point === null || !recorded(point)) {
      return [];
    }
    if (context.worldSide === undefined) {
      return [value];
    }
    const identity = worldCellKey(grid, worldCell(grid, point));
    if (seen.has(identity)) {
      return [];
    }
    seen.add(identity);
    return [identity];
  });
  if (
    chunks.length !== flight.chunks.length ||
    chunks.some((value, index) => value !== flight.chunks[index])
  ) {
    flight.chunks = chunks;
  }
  worldPrunePackState(context, flight);
}

/** Unloaded counts alone never retain an otherwise unrepresented ordinary pack. */
/** Role packs of one encounter: a capital battle's escorts pack beside its capital's. */
const ESCORT_ROLE = ":escorts";
export function escortPackId(packId: string): string {
  return `${packId}${ESCORT_ROLE}`;
}
/** The encounter a pack belongs to; each role keeps its own pack and survivor count. */
export function encounterOf(packId: string): string {
  return packId.endsWith(ESCORT_ROLE) ? packId.slice(0, -ESCORT_ROLE.length) : packId;
}
/** The pack of the ambient group planned in the chunk with key `chunk`. */
export function ambientPackId(chunk: string): string {
  return `${AMBIENT_PACK_PREFIX}${chunk}`;
}
/** A pack member's ship id, by its index in the pack. */
export function packMemberId(packId: string, index: number): string {
  return `${packId}:${index}`;
}

/**
 * Forgets an encounter once none of its members is loaded or retained. Role packs stay
 * while any role survives, so a destroyed role is not restored with the others.
 */
export function worldPrunePackState(context: GeographyContext, flight: FlightState): void {
  if (flight.combat) {
    const retained = indexes.get(flight.world)?.packs;
    const persistentPacks = retained
      ? Object.keys(retained)
      : Object.values(flight.world.notables).flatMap((object) =>
          object && liveEnemy(object) && object.enemy?.packId ? [object.enemy.packId] : [],
        );
    const packs = new Set([
      ...persistentPacks,
      ...flight.objects
        .filter(liveEnemy)
        .flatMap((object) => (object.enemy?.packId ? [object.enemy.packId] : [])),
    ]);
    const encounters = new Set([...packs].map(encounterOf));
    for (const id of Object.keys(flight.combat.initialPackSizes)) {
      if (!encounters.has(encounterOf(id)) && !context.retainedEncounters?.has(encounterOf(id))) {
        delete flight.combat.initialPackSizes[id];
        if (flight.combat.profiledPacks) {
          delete flight.combat.profiledPacks[id];
        }
        if (flight.combat.unloadedPackMembers) {
          delete flight.combat.unloadedPackMembers[id];
        }
      }
    }
    if (flight.combat.ambientFireAt) {
      for (const id of Object.keys(flight.combat.ambientFireAt)) {
        if (!encounters.has(id) && !context.retainedEncounters?.has(id)) {
          delete flight.combat.ambientFireAt[id];
        }
      }
      if (!Object.keys(flight.combat.ambientFireAt).length) {
        delete flight.combat.ambientFireAt;
      }
    }
    if (flight.combat.profiledPacks && !Object.keys(flight.combat.profiledPacks).length) {
      delete flight.combat.profiledPacks;
    }
    if (
      flight.combat.unloadedPackMembers &&
      !Object.keys(flight.combat.unloadedPackMembers).length
    ) {
      delete flight.combat.unloadedPackMembers;
    }
  }
}

export function worldActivateRouteEncounter(
  context: GeographyContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): void {
  const guards = [...(indexWorld(context, content, flight).routes.get(id) ?? [])];
  for (const identity of guards) {
    activate(context, content, identity, flight);
  }
}

export function activateFlightRegion(content: GameContent, point: Vec, flight: FlightState): void {
  worldActivateFlightRegion({}, content, point, flight);
}
export function recordObjectRemoval(
  content: GameContent,
  object: SpaceObject,
  flight: FlightState,
): void {
  worldRecordObjectRemoval({}, content, object, flight);
}
export function syncFlightRegion(content: GameContent, flight: FlightState): void {
  worldSyncFlightRegion({}, content, flight);
}
export function activateRouteEncounter(
  content: GameContent,
  id: string,
  flight: FlightState,
): void {
  worldActivateRouteEncounter({}, content, id, flight);
}

export function prunePackState(flight: FlightState): void {
  worldPrunePackState({}, flight);
}
