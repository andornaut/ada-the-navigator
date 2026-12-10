/**
 * Required sites and their guards outrank ambient content at activation (gameplay/rules.md
 * "Space encounters and feedback"): the ambient ships and scenery that crowd a reserved formation
 * or exhaust its local budget leave the world, as streaming them out would, so the guard and its
 * site always enter together.
 */
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GameContent } from "../../data/types.ts";
import { retainedObject } from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { hostileStationContext } from "../hostileStations/placement/index.ts";
import { markerActorTracked } from "../markerKnowledge.ts";
import { questGuardFormationReach } from "../questGuardPlacement.ts";
import {
  type EncounterPlan,
  worldEncounterNeighbours,
  worldEncounterPopulationRefusal,
  worldSpawnerStage,
} from "../spawn/encounters/index.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { questGuardPlacementContext, SCENERY } from "./flightShared.ts";
import { clearLayoutObjects } from "./placement.ts";

export interface RequiredFormation {
  /** The reserved guard and support, leader first. */
  readonly actors: readonly SpaceObject[];
  /** The population the formation's budget counts, its own actors excluded. */
  readonly population: readonly SpaceObject[];
  /** Everything the formation must clear: the population and every reserved site. */
  readonly occupants: readonly SpaceObject[];
  /** The formation's encounter footprint for the local population limits. */
  readonly plan: EncounterPlan;
}

/**
 * Ambient content yields to a required formation: unretained scenery and ambient ships. A ship
 * engaged with Ada stays; the formation enters beside it.
 */
function yields(
  leaderOf: (id: string) => SpaceObject | null | undefined,
  object: SpaceObject,
): boolean {
  if (retainedObject(leaderOf, object)) {
    return false;
  }
  return (
    SCENERY.includes(object.kind) ||
    (object.kind === "enemy" && object.enemy !== undefined && !object.enemy.engaged)
  );
}

/**
 * Removes the ambient ships and scenery whose bodies touch the reserved formation, then the
 * nearest ambient packs until the formation fits its local budget. Retained and engaged ships
 * stay, and the formation is admitted beside them.
 */
export function yieldToRequiredFormation(
  content: GameContent,
  formation: RequiredFormation,
  flight: FlightState,
): void {
  const [leader] = formation.actors;
  if (!leader) {
    return;
  }
  const loaded = new Map(flight.objects.map((object) => [object.id, object] as const));
  const leaderOf = (id: string) => loaded.get(id) ?? flight.world.notables[id];
  const ambient = flight.objects.filter((object) => yields(leaderOf, object));
  if (!ambient.length) {
    return;
  }
  const projection = { ...flight, objects: [...formation.occupants] };
  const context = {
    ...questGuardPlacementContext(content, projection),
    // Arrival calm and Ada's own position were settled when the site was planned.
    arrivals: [],
    checkPlayer: false,
  };
  const everyone = stationPopulationObjects(projection).map(({ id }) => id);
  const evicted = new Set<string>();
  const evict = (object: SpaceObject) => {
    const pack = object.enemy?.packId;
    for (const member of pack
      ? ambient.filter((other) => other.enemy?.packId === pack)
      : [object]) {
      evicted.add(member.id);
    }
  };
  // Each ambient object is tested alone, so retained neighbours never implicate it. A formation
  // that fails on its own was planned that way and implicates nothing.
  if (stationFormationClear({ ...context, ignoreIds: new Set(everyone) }, formation.actors)) {
    for (const object of ambient) {
      const ignoreIds = new Set(everyone.filter((id) => id !== object.id));
      if (
        !evicted.has(object.id) &&
        !stationFormationClear({ ...context, ignoreIds }, formation.actors)
      ) {
        evict(object);
      }
    }
  }
  const world = flightWorldContext(flight);
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const position = ROUTE_POSITION[flight.galaxy];
  const stage = worldSpawnerStage(world, policy, leader);
  const reach = questGuardFormationReach(context, formation.actors);
  const ambientIds = new Set(ambient.map(({ id }) => id));
  const remaining = () => formation.population.filter(({ id }) => !evicted.has(id));
  const fits = () =>
    worldEncounterPopulationRefusal(
      hostileStationContext(flight),
      policy,
      stage,
      position,
      remaining(),
      leader,
      formation.plan,
      reach,
    ) === undefined;
  const crowd = worldEncounterNeighbours(
    hostileStationContext(flight),
    policy,
    position,
    formation.population,
    leader,
    formation.plan,
    reach,
  )
    .filter(({ id }) => ambientIds.has(id))
    .sort(
      (a, b) =>
        worldDistance(world, a, leader) - worldDistance(world, b, leader) ||
        a.id.localeCompare(b.id),
    );
  for (const ship of crowd) {
    if (fits()) {
      break;
    }
    if (!evicted.has(ship.id)) {
      evict(ship);
    }
  }
  if (!evicted.size) {
    return;
  }
  for (const id of evicted) {
    if (markerActorTracked(flight, id)) {
      delete flight.markerActors!.knowledge[id];
    }
  }
  clearLayoutObjects((object) => !evicted.has(object.id), flight);
}

/** An ownership conflict is a programming error: tests assert it and development builds log it. */
export function reportRequiredConflict(siteId: string, reason: string): void {
  // Vite defines import.meta.env; Node tooling that loads the model has none.
  if ((import.meta as ImportMeta & { env?: { DEV?: boolean } }).env?.DEV === true) {
    console.error(`Required site ${siteId} was not activated: ${reason}`);
  }
}
