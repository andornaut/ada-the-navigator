import { WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { enemyCatalog } from "../../data/enemyCatalog.ts";
import { HOLODISKS } from "../../data/holodisks.ts";
import { CALM_RADIUS } from "../../data/ranges.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { createFrigateEscorts, requiredFrigateEscortId } from "../frigateEscorts.ts";
import {
  escortPackId,
  worldDiscardNotable,
  worldPrunePackState,
  worldRecordObjectRemoval,
  worldSyncFlightRegion,
} from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { rememberRequiredSite } from "../requiredEncounterPlans.ts";
import { readRequiredRolePlan } from "../requiredRolePlans.ts";
import type {
  FlightState,
  GalaxyProgress,
  RequiredRoleEncounterPlan,
  SpaceObject,
} from "../types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "../world/index.ts";
import { wreckId } from "./destruction.ts";
import { arrivalPoints } from "./flightShared.ts";
import { guardPack } from "./routeGuards.ts";

export type SounderFormationContext = Parameters<typeof guardPack>[0] & {
  readonly actorFootprint: (flight: FlightState, actor: SpaceObject) => number;
  readonly flightStart: Vec;
  readonly placeWhirlpoolFormation: (
    content: GameContent,
    projection: FlightState,
    site: SpaceObject,
    actors: readonly SpaceObject[],
    fixed: boolean,
  ) => Pick<RequiredRoleEncounterPlan, "actors" | "site"> | null;
  readonly spawnEnemy: (
    content: GameContent,
    flight: FlightState,
    archetype: "capital",
    id: string,
    point: Vec,
  ) => SpaceObject;
};

const whirlpoolProtectedDisks = new WeakMap<FlightState, readonly SpaceObject[]>();

export function protectedWhirlpoolDiskSites(flight: FlightState): readonly SpaceObject[] {
  return whirlpoolProtectedDisks.get(flight) ?? [];
}

export const whirlpoolDisk = ({ x, y }: Vec): SpaceObject => ({
  hp: 1,
  id: "holodisk",
  kind: "destination",
  radius: 30,
  role: "holodisk",
  x,
  y,
});

/** Keep the site reserved while the family waypoint exists without a physical pickup. */
export function reserveWhirlpoolDiskSite(flight: FlightState, at: Vec): void {
  const [held] = protectedWhirlpoolDiskSites(flight);
  if (held?.x !== at.x || held.y !== at.y) {
    whirlpoolProtectedDisks.set(flight, [whirlpoolDisk(at)]);
  }
}

/** Manta Dreadnought, its escorts and its swarm, in that order, `angle` round `site`. */
export function sounderFormationAt(
  context: SounderFormationContext,
  content: GameContent,
  projection: FlightState,
  site: SpaceObject,
  angle: number,
): SpaceObject[] {
  const { id, swarmPack } = WHIRLPOOL_CAPITAL_BOSS;
  const leader = context.spawnEnemy(content, projection, "capital", id, site);
  const offset = content.tuning.exclusionRadius + context.actorFootprint(projection, leader) + 240;
  leader.x += Math.cos(angle) * offset;
  leader.y += Math.sin(angle) * offset;
  leader.enemy!.home = { x: leader.x, y: leader.y };
  leader.enemy!.position = { x: leader.x, y: leader.y };
  leader.routeId = site.id;
  leader.persistent = true;
  const escorts = createFrigateEscorts(
    {
      count: WHIRLPOOL_CAPITAL_BOSS.escorts,
      galaxy: projection.galaxy,
      id: (index) => requiredFrigateEscortId(id, index),
      packId: escortPackId(id),
      persistent: true,
      shipRadius: content.tuning.flight.shipRadius,
    },
    leader,
  );
  const draft: FlightState = {
    ...projection,
    combat: { initialPackSizes: {}, routeEncounters: [] },
    objects: [],
  };
  // Use the existing swarm with enough space for the larger hull and its two escorts.
  const world = flightWorldContext(projection);
  const spread = Math.max(...escorts.map((escort) => worldDistance(world, leader, escort))) + 90;
  guardPack(context, content, leader, draft, swarmPack, spread);
  return [leader, ...escorts, ...draft.objects];
}

/** The bearing from the disk's site back to the flight start, which the search tries first. */
export function sounderBearing(projection: FlightState, site: Vec, flightStart: Vec): number {
  const heading = worldDelta(flightWorldContext(projection), site, flightStart);
  return Math.atan2(heading.y, heading.x);
}

export function planSounderFormation(
  context: SounderFormationContext,
  content: GameContent,
  projection: FlightState,
  site: SpaceObject,
  fixed: boolean,
): RequiredRoleEncounterPlan | null {
  const bearing = sounderBearing(projection, site, context.flightStart);
  for (let slot = 0; slot < 8; slot++) {
    const actors = sounderFormationAt(
      context,
      content,
      projection,
      site,
      bearing + (slot * Math.PI) / 4,
    );
    const placed = context.placeWhirlpoolFormation(content, projection, site, actors, fixed);
    if (placed) {
      return { ...placed, role: "whirlpool-sounder" };
    }
  }
  return null;
}

/**
 * Removes whatever an ended or incomplete encounter left at the disk's site, with its records, so
 * a new formation can take the same identities.
 */
export function clearWhirlpoolDiskSite(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  retireLegacyWhirlpoolDiskGuard(content, progress, flight);
  if (flight.requiredPlans && readRequiredRolePlan(flight, "holodisk") === null) {
    delete flight.requiredPlans.holodisk;
  }
  const { id } = WHIRLPOOL_CAPITAL_BOSS;
  const owned = (key: string) => key === id || key.startsWith(`${id}:`);
  const world = flightWorldContext(flight);
  for (const key of Object.keys(flight.world.notables)) {
    if (owned(key)) {
      worldDiscardNotable(world, content, key, flight);
    }
  }
  if (flight.objects.some((object) => owned(object.id))) {
    flight.objects = flight.objects.filter((object) => !owned(object.id));
  }
  const knowledge = flight.markerActors?.knowledge;
  for (const key of Object.keys(knowledge ?? {})) {
    if (owned(key) || key === "holodisk") {
      delete knowledge![key];
    }
  }
  worldPrunePackState(world, flight);
}

/** Removes the superseded guard only, including dormant actors, without a combat reward. */
export function retireLegacyWhirlpoolDiskGuard(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): void {
  const plan = readRequiredRolePlan(flight, "holodisk");
  if (plan?.role === "whirlpool-holodisk") {
    delete flight.requiredPlans!.holodisk;
  }
  const disk = flight.objects.find((object) => object.id === "holodisk");
  if (disk && !progress.requiredSites?.holodisk) {
    rememberRequiredSite(progress, "holodisk", disk);
  }
  const legacyId = "route:holodisk";
  const legacy = (object: SpaceObject) =>
    object.id === legacyId ||
    object.id === wreckId(legacyId) ||
    object.enemy?.escortOf === legacyId ||
    object.enemy?.packId === "route:holodisk:pack";
  const world = flightWorldContext(flight);
  for (const object of stationPopulationObjects(flight)) {
    if (legacy(object)) {
      worldRecordObjectRemoval(world, content, object, flight);
    }
  }
  if (disk || flight.objects.some(legacy)) {
    flight.objects = flight.objects.filter((object) => object !== disk && !legacy(object));
  }
  const state = flight.combat;
  if (state) {
    state.routeEncounters = state.routeEncounters.filter((id) => id !== "holodisk");
    worldPrunePackState(world, flight);
  }
}

export function whirlpoolSounderActor(object: SpaceObject): boolean {
  const { id, swarmPack } = WHIRLPOOL_CAPITAL_BOSS;
  return object.id === id || object.enemy?.escortOf === id || object.enemy?.packId === swarmPack;
}

/**
 * Brings the formation into the flight. `placed` is a new formation, which may have fewer ships
 * than a full one; null restores the survivors of a full one.
 */
export function restoreWhirlpoolSounder(
  combat: Parameters<typeof guardPack>[0]["combat"],
  content: GameContent,
  actors: readonly SpaceObject[],
  flight: FlightState,
  placed: readonly SpaceObject[] | null,
): void {
  flight.objects.push(...actors);
  const state = combat(flight);
  if (!state.routeEncounters.includes("holodisk")) {
    state.routeEncounters.push("holodisk");
  }
  const sizeOf = (pack: string, full: number) =>
    placed ? placed.filter(({ enemy }) => enemy?.packId === pack).length : full;
  const escortPack = escortPackId(WHIRLPOOL_CAPITAL_BOSS.id);
  const { swarmPack } = WHIRLPOOL_CAPITAL_BOSS;
  Object.assign(state.initialPackSizes, {
    [escortPack]: sizeOf(escortPack, WHIRLPOOL_CAPITAL_BOSS.escorts),
    [swarmPack]: sizeOf(swarmPack, HOLODISKS.guard.packSize),
  });
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
  worldPrunePackState(flightWorldContext(flight), flight);
}

/**
 * Whether the formation holds its fire: it stands within the calm radius of an arrival, Ada is not
 * at the disk's site and she has neither hit one of its ships nor met it in a fight.
 */
export function whirlpoolSounderIdle(site: Vec | undefined, flight: FlightState): boolean {
  const world = flightWorldContext(flight);
  const { approach, id } = WHIRLPOOL_CAPITAL_BOSS;
  if (!site || worldDistance(world, flight.player, site) <= approach) {
    return false;
  }
  const home = flight.objects.find((object) => object.id === id)?.enemy?.home;
  return (
    home !== undefined &&
    arrivalPoints(flight).some((point) => worldDistance(world, point, home) < CALM_RADIUS) &&
    !flight.objects.some(
      (object) =>
        whirlpoolSounderActor(object) &&
        (object.enemy!.engaged ||
          object.enemy!.hitAt !== undefined ||
          object.enemy!.foughtAt !== undefined),
    ) &&
    // A ship destroyed in one hit leaves only its casualty record.
    !Object.entries(flight.world.notables).some(
      ([key, object]) => object === null && key.startsWith(`${id}:`),
    )
  );
}

/**
 * Whether the formation comes for Ada without sight of her: it has woken, by her reaching the
 * disk's site or by engaging her, and she is within Manta Dreadnought's perception of the site.
 */
export function whirlpoolSounderPursues(site: Vec | undefined, flight: FlightState): boolean {
  if (!site) {
    return false;
  }
  const distance = worldDistance(flightWorldContext(flight), flight.player, site);
  return (
    distance <= WHIRLPOOL_CAPITAL_BOSS.approach ||
    (distance <= enemyCatalog.capital.perception &&
      flight.objects.some((object) => whirlpoolSounderActor(object) && object.enemy!.engaged))
  );
}
