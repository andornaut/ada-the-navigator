import { CONTENT } from "../../../data/content.ts";
import type { EnemyActorKind } from "../../../data/enemyActors.ts";
import {
  type EncounterEntry,
  type EnemyArchetype,
  escortTuning,
} from "../../../data/enemyCatalog.ts";
import { AMBIENT_PACK_PREFIX } from "../../../data/enemyIdentity.ts";
import { classSpacingRadius } from "../../../data/enemySpacing.ts";
import type { RoutePosition } from "../../../data/galaxies.ts";
import {
  escortCount,
  type EscortLeader,
  HOSTILE_LOCAL_ALLOWANCE,
  type SpawnerPolicy,
  type SpawnerStage,
  spawnerStageAtDistance,
} from "../../../data/spawnerCatalog.ts";
import type { GalaxyNumber, Vec } from "../../../data/types.ts";
import { encounterOf } from "../../geography.ts";
import type { SpaceObject } from "../../types.ts";
import { type WorldCellContext, wrappedDistance } from "../../world/index.ts";

/** Station hostility is authoritative caller context, never inferred from a friendly station. */
export interface SpawnerContext extends WorldCellContext {
  readonly hostileStationIds?: ReadonlySet<string>;
}

export interface EncounterPlan {
  archetype: EnemyArchetype;
  count: number;
  escorts?: EncounterEntry["escorts"];
}

const distance = (context: SpawnerContext, a: Vec, b: Vec): number =>
  context.worldSide === undefined
    ? Math.hypot(a.x - b.x, a.y - b.y)
    : wrappedDistance(context.worldSide, a, b);

/** Encounter-local shortest distance to the galactic center, including periodic aliases. */
export function worldSpawnerStage(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  point: Vec,
): SpawnerStage {
  return spawnerStageAtDistance(policy, distance(context, { x: 0, y: 0 }, point));
}

/** A formation's stable escort count at `point`, by its shortest galactic-center distance. */
export function worldEscortCount(
  context: SpawnerContext,
  galaxy: GalaxyNumber,
  leader: EscortLeader,
  point: Vec,
  formationId: string,
): number {
  return escortCount(galaxy, leader, distance(context, { x: 0, y: 0 }, point), formationId);
}

/** Disabled hulls still occupy space. Salvaged ships no longer contribute hostile pressure. */
export function liveOccupants(objects: readonly SpaceObject[]): SpaceObject[] {
  return objects.filter(
    (object) => object.kind === "enemy" && object.hp > 0 && !object.enemy?.salvaged,
  );
}

/**
 * The live ships population limits count. Escorts, defenders and drones fly in their body's escort
 * pack; they consume no budget slot and count toward no archetype limit.
 */
function budgetOccupants(objects: readonly SpaceObject[]): SpaceObject[] {
  return liveOccupants(objects).filter(({ enemy }) => {
    const pack = enemy?.packId;
    return !pack || encounterOf(pack) === pack;
  });
}

/** Free space required between any two placed spawn footprints: Ada's diameter. */
export const SPAWN_GAP = 2 * CONTENT.tuning.flight.shipRadius;

/**
 * Includes every hull and escort station when checking exclusion zones and overlapping groups, by
 * each class's largest spacing radius at the route position. Neighbouring members sit their
 * member spacing apart, or two footprints plus the spawn gap where that is wider.
 */
export function groupReach(
  policy: SpawnerPolicy,
  position: RoutePosition,
  plan: EncounterPlan,
): number {
  const hull = classSpacingRadius(position, plan.archetype);
  const half =
    (Math.max(0, plan.count - 1) * Math.max(policy.memberSpacing, 2 * hull + SPAWN_GAP)) / 2;
  const line = half + hull;
  const escort = plan.escorts
    ? Math.hypot(plan.archetype === "frigate" ? half : 0, hull + escortTuning.stationGap) +
      classSpacingRadius(position, plan.escorts.archetype)
    : 0;
  return Math.max(line, escort);
}

function neighbours(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  reach: number,
  centre: Vec,
  objects: readonly SpaceObject[],
): SpaceObject[] {
  return objects.filter(
    (object) => distance(context, object, centre) <= policy.localRadius * 2 + reach + object.radius,
  );
}

/** Uses the same footprint neighbourhood for spawning and first sight admission. */
export function worldLocalCap(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  reach: number,
  centre: Vec,
  includesHostileAnchor: boolean,
  objects: readonly SpaceObject[],
): number {
  const qualifies =
    includesHostileAnchor ||
    neighbours(context, policy, reach, centre, objects).some(
      (object) =>
        object.hp > 0 &&
        ((object.kind === "enemy" &&
          object.enemy?.archetype === "capital" &&
          !object.enemy.salvaged) ||
          ((object.kind === "station" ||
            (object.kind === "enemy" && object.enemy?.archetype === "hostileStation")) &&
            context.hostileStationIds?.has(object.id) === true)),
    );
  return stage.localCap + (qualifies ? HOSTILE_LOCAL_ALLOWANCE : 0);
}

/**
 * Whole-group admission: any live neighbour whose hull can share a local-radius neighbourhood
 * with the proposed footprint counts, including guards, old packs and pursuing ships.
 * This conservative spawn budget does not bound subsequent movement or remove existing ships.
 */
export function worldFitsEncounter(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  position: RoutePosition,
  objects: readonly SpaceObject[],
  centre: Vec,
  plan: EncounterPlan,
  actualReach = 0,
): boolean {
  return (
    worldEncounterPopulationRefusal(
      context,
      policy,
      stage,
      position,
      objects,
      centre,
      plan,
      actualReach,
    ) === undefined
  );
}

export type PopulationRefusal = "local-cap" | "archetype-cap" | "capital-cap";

/**
 * The first failed population limit for the whole formation, if any. Its escorts consume no
 * budget slot and count toward no archetype limit; they widen only its reach.
 */
export function worldEncounterPopulationRefusal(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  position: RoutePosition,
  objects: readonly SpaceObject[],
  centre: Vec,
  plan: EncounterPlan,
  actualReach = 0,
): PopulationRefusal | undefined {
  return populationRefusal(context, policy, stage, objects, centre, {
    archetypes: [plan.archetype],
    capitals: plan.archetype === "capital" ? plan.count : 0,
    count: plan.count,
    includesHostileAnchor: plan.archetype === "capital",
    reach: Math.max(groupReach(policy, position, plan), actualReach),
  });
}

/** The live ships a formation's population limits count: its local neighbourhood, escorts aside. */
export function worldEncounterNeighbours(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  position: RoutePosition,
  objects: readonly SpaceObject[],
  centre: Vec,
  plan: EncounterPlan,
  actualReach = 0,
): SpaceObject[] {
  const reach = Math.max(groupReach(policy, position, plan), actualReach);
  return neighbours(context, policy, reach, centre, budgetOccupants(objects));
}

interface PopulationFootprint {
  readonly archetypes: readonly EnemyActorKind[];
  readonly capitals: number;
  readonly count: number;
  readonly includesHostileAnchor: boolean;
  readonly reach: number;
}

function populationRefusal(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  objects: readonly SpaceObject[],
  centre: Vec,
  footprint: PopulationFootprint,
): PopulationRefusal | undefined {
  const nearby = neighbours(context, policy, footprint.reach, centre, budgetOccupants(objects));
  const types = new Set<EnemyActorKind>(
    nearby.map((object) => object.enemy?.archetype ?? "fighter"),
  );
  footprint.archetypes.forEach((kind) => types.add(kind));
  const capitals =
    nearby.filter((object) => object.enemy?.archetype === "capital").length + footprint.capitals;
  const count = nearby.length + footprint.count;
  const localCap = worldLocalCap(
    context,
    policy,
    stage,
    footprint.reach,
    centre,
    footprint.includesHostileAnchor,
    objects,
  );
  return populationLimitRefusal(policy, stage, count <= localCap, types, capitals);
}

function populationLimitRefusal(
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  withinLocalCap: boolean,
  types: ReadonlySet<EnemyActorKind>,
  capitals: number,
): PopulationRefusal | undefined {
  if (!withinLocalCap) {
    return "local-cap";
  }
  if (!(types.size <= stage.maxNearbyArchetypes)) {
    return "archetype-cap";
  }
  return capitals <= policy.maxNearbyCapitals ? undefined : "capital-cap";
}

/**
 * Explicit station plans use the same local population accounting as other formations: the body
 * counts as one hull and its defenders count toward neither the budget nor the archetype limit.
 */
export function worldFitsHostileStation(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  objects: readonly SpaceObject[],
  centre: Vec,
  plan: { readonly id: string; readonly reach: number },
): boolean {
  return (
    worldHostileStationPopulationRefusal(context, policy, stage, objects, centre, plan) ===
    undefined
  );
}

/** Registration precedes the same population limits used by ordinary encounters. */
export function worldHostileStationPopulationRefusal(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  objects: readonly SpaceObject[],
  centre: Vec,
  plan: Parameters<typeof worldFitsHostileStation>[5],
): PopulationRefusal | "unregistered-hostile-station" | undefined {
  if (context.hostileStationIds?.has(plan.id) !== true) {
    return "unregistered-hostile-station";
  }
  return populationRefusal(context, policy, stage, objects, centre, {
    archetypes: ["hostileStation"],
    capitals: 0,
    count: 1,
    includesHostileAnchor: true,
    reach: plan.reach,
  });
}

/**
 * Reserves new sight engagements against current live combatants. Required guards and already
 * engaged ships keep their normal AI even when they converge above this admission budget.
 */
export function worldEngagementAdmissions(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  objects: readonly SpaceObject[],
  eligible: ReadonlySet<string>,
  player: Vec,
): Set<string> {
  return admittedAt(context, policy, () => stage, objects, eligible, player);
}

/** Geographic admission changes only new sight engagements, never existing enemy state. */
export function worldRegionalEngagementAdmissions(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  objects: readonly SpaceObject[],
  eligible: ReadonlySet<string>,
  player: Vec,
): Set<string> {
  return admittedAt(
    context,
    policy,
    (point) => worldSpawnerStage(context, policy, point),
    objects,
    eligible,
    player,
  );
}

function admittedAt(
  context: SpawnerContext,
  policy: SpawnerPolicy,
  stageAt: (point: Vec) => SpawnerStage,
  objects: readonly SpaceObject[],
  eligible: ReadonlySet<string>,
  player: Vec,
): Set<string> {
  const live = liveOccupants(objects);
  const reserves = (object: SpaceObject): boolean =>
    object.routeId !== undefined || object.persistent === true || object.enemy?.engaged === true;
  const hulls = budgetOccupants(live);
  const rootOf = (object: SpaceObject): string => object.enemy?.packId ?? object.id;
  const liveRoots = new Set(hulls.map(rootOf));
  const reservedRoots = new Set(hulls.filter(reserves).map(rootOf));
  const supportEncounter = ({ enemy }: SpaceObject): string | undefined => {
    const pack = enemy?.packId;
    return pack && encounterOf(pack) !== pack ? encounterOf(pack) : undefined;
  };
  // Live leaders reserve their support. A surviving follower keeps its own legacy fallback.
  const reserved = live.filter((object) => {
    const encounter = supportEncounter(object);
    return encounter !== undefined && liveRoots.has(encounter)
      ? object.enemy?.engaged || reservedRoots.has(encounter)
      : reserves(object);
  });
  const admitted = new Set(reserved.map((object) => object.id));
  const reservedHulls = budgetOccupants(reserved);
  const supportedEncounters = new Set(live.map(supportEncounter));
  const joiningEncounter = (object: SpaceObject): string | undefined => {
    const pack = object.enemy?.packId ?? object.id;
    const encounter = encounterOf(pack);
    return pack.startsWith(AMBIENT_PACK_PREFIX) || supportedEncounters.has(encounter)
      ? encounter
      : undefined;
  };
  const joiningPacks = new Map<string, SpaceObject[]>();
  for (const object of live) {
    const encounter = joiningEncounter(object);
    if (!admitted.has(object.id) && encounter !== undefined) {
      const members = joiningPacks.get(encounter) ?? [];
      members.push(object);
      joiningPacks.set(encounter, members);
    }
  }
  const candidates = live
    .filter((object) => !admitted.has(object.id) && eligible.has(object.id))
    .sort(
      (a, b) =>
        distance(context, a, player) - distance(context, b, player) || a.id.localeCompare(b.id),
    );
  for (const object of candidates) {
    const encounter = joiningEncounter(object);
    const group = encounter === undefined ? [object] : joiningPacks.get(encounter);
    if (!group) {
      continue;
    }
    // Each joining encounter gets one decision, ordered by its nearest sighted member.
    if (encounter !== undefined) {
      joiningPacks.delete(encounter);
    }
    const stage = stageAt(object);
    // The formation footprint includes its escort positions. Only hulls consume slots.
    const reach = Math.max(
      ...group.map((member) => distance(context, object, member) + member.radius),
    );
    const hulls = budgetOccupants(group);
    const nearby = neighbours(context, policy, reach, object, reservedHulls);
    const occupants = [...nearby, ...hulls];
    const types = new Set(occupants.map((other) => other.enemy?.archetype ?? "fighter"));
    const capitals = occupants.filter((other) => other.enemy?.archetype === "capital").length;
    const localCap = worldLocalCap(
      context,
      policy,
      stage,
      reach,
      object,
      hulls.some((member) => member.enemy?.archetype === "capital"),
      objects,
    );
    // Standalone sight engagements retain the strict reserved-neighbour comparison.
    const withinLocalCap =
      encounter === undefined ? nearby.length < localCap : nearby.length + hulls.length <= localCap;
    if (populationLimitRefusal(policy, stage, withinLocalCap, types, capitals) === undefined) {
      for (const member of group) {
        admitted.add(member.id);
      }
      reservedHulls.push(...hulls);
    }
  }
  return admitted;
}

export function engagementAdmissions(
  policy: SpawnerPolicy,
  stage: SpawnerStage,
  objects: readonly SpaceObject[],
  eligible: ReadonlySet<string>,
  player: Vec,
): Set<string> {
  return worldEngagementAdmissions({}, policy, stage, objects, eligible, player);
}
