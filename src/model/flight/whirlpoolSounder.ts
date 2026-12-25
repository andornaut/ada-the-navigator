import { WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { CALM_RADIUS } from "../../data/ranges.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { inFormation } from "../bossPursuit.ts";
import {
  worldDiscardNotable,
  worldPrunePackState,
  worldRecordObjectRemoval,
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

export interface SounderFormationContext {
  readonly actorFootprint: (flight: FlightState, actor: SpaceObject) => number;
  readonly flightStart: Vec;
  readonly openingEscorts: (
    content: GameContent,
    projection: FlightState,
    boss: SpaceObject,
  ) => SpaceObject[];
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
}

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

/** Manta Dreadnought and then its escorts, `angle` round `site`. */
export function sounderFormationAt(
  context: SounderFormationContext,
  content: GameContent,
  projection: FlightState,
  site: SpaceObject,
  angle: number,
): SpaceObject[] {
  const leader = context.spawnEnemy(
    content,
    projection,
    "capital",
    WHIRLPOOL_CAPITAL_BOSS.id,
    site,
  );
  const offset = content.tuning.exclusionRadius + context.actorFootprint(projection, leader) + 240;
  leader.x += Math.cos(angle) * offset;
  leader.y += Math.sin(angle) * offset;
  leader.enemy!.home = { x: leader.x, y: leader.y };
  leader.enemy!.position = { x: leader.x, y: leader.y };
  leader.routeId = site.id;
  leader.persistent = true;
  return [leader, ...context.openingEscorts(content, projection, leader)];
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
        inFormation(id, object) &&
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
