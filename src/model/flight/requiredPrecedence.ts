/**
 * Required sites and their guards outrank ambient content at activation (gameplay/rules.md
 * "Space encounters and feedback"). The guard formation enters at a spot in its patrol area that
 * clears Ada, every ship and scenery object that stays and every arrival calm zone; the unseen
 * ambient ships and scenery that crowd that spot or exhaust its local budget leave the world, as
 * streaming them out would. The site keeps its saved position and always enters with its guard.
 */
import { ENEMY_NAVIGATION } from "../../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { DRAW_MARGIN, WIDEST_VIEW } from "../../data/screen.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import type { Parts } from "../convex.ts";
import { encounterOf, retainedObject } from "../geography.ts";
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
import { formationBody, stationFormationClear } from "../stations/formation/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { onScreen } from "../viewport.ts";
import { flightWorldContext, worldDistance, worldPoint } from "../world/index.ts";
import { arrivalPoints, questGuardPlacementContext, SCENERY } from "./flightShared.ts";
import { clearLayoutObjects } from "./placement.ts";

interface RequiredFormation {
  /** The reserved guard and support, leader first; activation moves them off their spot if needed. */
  readonly actors: readonly SpaceObject[];
  /** The population the formation's budget counts, its own actors excluded. */
  readonly population: readonly SpaceObject[];
  /** Everything the formation must clear: the population and every reserved site. */
  readonly occupants: readonly SpaceObject[];
  /** The formation's encounter footprint for the local population limits. */
  readonly plan: EncounterPlan;
  /**
   * The formation enters outside Ada's widest view. It may stand inside an arrival's calm, so it
   * leaves its spot only for one outside every calm.
   */
  readonly unseen?: boolean;
}

/** An idle patrol's ellipse through home reaches at most its diameter from home. */
export const GUARD_PATROL_REACH = 2 * ENEMY_NAVIGATION.patrolRadius[1];
const PATROL_RINGS = 5;
const PATROL_SPOKES = 16;
const RING_STEP = GUARD_PATROL_REACH / PATROL_RINGS;
/**
 * Every actor has a body (activation refuses a malformed formation first), so a ring past the
 * formation's span clears Ada; the bound only stops a formation that can never clear her.
 */
const WIDEST_RING = 200;

/** Whether an object shows on the widest supported view round Ada, or within `margin` of it. */
export function inWidestView(
  world: ReturnType<typeof flightWorldContext>,
  player: Vec,
  object: SpaceObject,
  margin = 0,
): boolean {
  const { x, y } = worldPoint(world, player, object);
  return onScreen(WIDEST_VIEW, player, { radius: object.radius + margin, x, y });
}

/**
 * Ambient content yields to a required formation: unretained scenery and ambient ships that Ada
 * cannot see on the widest supported view and is not engaged with. Everything else stays, and the
 * formation enters beside it.
 */
export function yields(
  flight: FlightState,
  leaderOf: (id: string) => SpaceObject | null | undefined,
  object: SpaceObject,
): boolean {
  if (retainedObject(leaderOf, object)) {
    return false;
  }
  if (inWidestView(flightWorldContext(flight), flight.player, object)) {
    return false;
  }
  return (
    SCENERY.includes(object.kind) ||
    (object.kind === "enemy" && object.enemy !== undefined && !object.enemy.engaged)
  );
}

/** The offsets on one ring around the reserved spot; ring 0 is the spot itself. */
function ringOffsets(ring: number): Vec[] {
  if (ring === 0) {
    return [{ x: 0, y: 0 }];
  }
  return Array.from({ length: PATROL_SPOKES }, (_, spoke) => {
    const angle = (spoke * Math.PI * 2) / PATROL_SPOKES;
    return { x: Math.cos(angle) * ring * RING_STEP, y: Math.sin(angle) * ring * RING_STEP };
  });
}

/**
 * How well a spot serves, in the rule's order: clearing Ada outranks clearing the ships and
 * scenery that stay, which outranks clearing arrival calm. A spot that misses Ada ranks 0.
 */
export interface SpotRank {
  readonly ada: boolean;
  readonly calm: boolean;
  /** The distance from the nearest arrival, which breaks ties among spots inside calm. */
  readonly gap: number;
  readonly staying: boolean;
}

const rankValue = ({ ada, calm, staying }: SpotRank) =>
  ada ? 1 + (staying ? 2 : 0) + (calm ? 1 : 0) : 0;

/** Whether `spot` beats `best`: a higher rank, else farther from arrivals inside calm. */
function betterSpot(best: SpotRank | null, spot: SpotRank): boolean {
  if (!best) {
    return true;
  }
  const difference = rankValue(spot) - rankValue(best);
  return difference > 0 || (difference === 0 && !spot.calm && spot.gap > best.gap);
}

function shifted(actor: SpaceObject, offset: Vec): SpaceObject {
  const next = structuredClone(actor);
  moveActor(next, offset);
  return next;
}

/** Moves an actor but not its home, so its patrol stays where it was reserved. */
function moveActor(actor: SpaceObject, offset: Vec): void {
  for (const part of [actor, ...(actor.enemy ? [actor.enemy.position] : [])]) {
    part.x += offset.x;
    part.y += offset.y;
  }
}

/**
 * The offset from the reserved spot to the best spot by `rank`: the nearest that clears everything
 * in the patrol area, else the best ranked there. When nothing there clears Ada, the nearest ring
 * beyond it with a spot that does. Null when no spot ever clears Ada.
 */
export function formationSpot(rank: (offset: Vec) => SpotRank): Vec | null {
  let best: { offset: Vec; rank: SpotRank } | null = null;
  for (let ring = 0; ring <= WIDEST_RING; ring++) {
    for (const offset of ringOffsets(ring)) {
      const spot = rank(offset);
      if (rankValue(spot) === 4) {
        return offset;
      }
      if (betterSpot(best?.rank ?? null, spot)) {
        best = { offset, rank: spot };
      }
    }
    // Past the patrol area, the search goes only as far as the first ring that clears Ada.
    if (ring >= PATROL_RINGS && best?.rank.ada) {
      return best.offset;
    }
  }
  return null;
}

/**
 * Places a reserved formation for activation: moves it to the best spot in its patrol area, removes
 * the unseen ambient content touching it, then the nearest unseen ambient encounters until it fits its
 * local budget. The nearest spot that clears Ada, everything that stays and every arrival calm zone
 * wins; failing that, clearing Ada comes first, then what stays, then calm, and among spots inside
 * calm the one farthest from the arrivals. When no spot in the patrol area clears Ada, the search
 * widens ring by ring until one does, and the guard patrols back to its home.
 */
export function admitRequiredFormation(
  content: GameContent,
  formation: RequiredFormation,
  flight: FlightState,
): void {
  const [leader] = formation.actors;
  if (!leader) {
    return;
  }
  const world = flightWorldContext(flight);
  const loaded = new Map(flight.objects.map((object) => [object.id, object] as const));
  const leaderOf = (id: string) => loaded.get(id) ?? flight.world.notables[id];
  const ambient = flight.objects.filter((object) => yields(flight, leaderOf, object));
  const ambientIds = new Set(ambient.map(({ id }) => id));
  const projection = { ...flight, objects: [...formation.occupants] };
  const population = stationPopulationObjects(projection);
  // Nothing here changes a ship's pose, so each body is assembled once.
  const bodies = new Map<SpaceObject, Parts | null>();
  const bodyOf = (object: SpaceObject): Parts | null => {
    let body = bodies.get(object);
    if (body === undefined) {
      body = formationBody(flight.galaxy, object);
      bodies.set(object, body);
    }
    return body;
  };
  const placement = { ...questGuardPlacementContext(content, projection), bodyOf, population };
  const arrivals = arrivalPoints(flight);
  const settled = { ...placement, arrivals: [], playerAbsent: true };
  const allPopulation = new Set(population.map(({ id }) => id));
  const rank = (offset: Vec): SpotRank => {
    const candidate = formation.actors.map((actor) => {
      const next = shifted(actor, offset);
      bodies.set(next, bodyOf(actor));
      return next;
    });
    return {
      // Each actor alone, so only Ada can fail it.
      ada: candidate.every(
        (actor) =>
          !(formation.unseen && inWidestView(world, flight.player, actor, DRAW_MARGIN)) &&
          stationFormationClear({ ...placement, arrivals: [], ignoreIds: allPopulation }, [actor]),
      ),
      calm: stationFormationClear({ ...settled, arrivals, ignoreIds: allPopulation }, candidate),
      gap: formation.unseen
        ? 0
        : Math.min(
            ...candidate.flatMap((actor) =>
              arrivals.map((point) => worldDistance(world, point, actor)),
            ),
          ),
      staying: stationFormationClear({ ...settled, ignoreIds: ambientIds }, candidate),
    };
  };
  const offset = formationSpot(rank);
  if (offset) {
    for (const actor of formation.actors) {
      moveActor(actor, offset);
    }
  }
  const evicted = new Set<string>();
  // An encounter leaves whole: a body takes its escorts, defenders or drones with it.
  const evict = (object: SpaceObject) => {
    const pack = object.enemy?.packId;
    const encounter = pack ? encounterOf(pack) : null;
    for (const member of encounter
      ? ambient.filter(
          (other) => other.enemy?.packId && encounterOf(other.enemy.packId) === encounter,
        )
      : [object]) {
      evicted.add(member.id);
    }
  };
  // Each ambient object is tested alone, so staying neighbours never implicate it. A formation
  // that fails on its own was planned that way and implicates nothing.
  if (stationFormationClear({ ...settled, ignoreIds: allPopulation }, formation.actors)) {
    for (const object of ambient) {
      const alone = population.filter(({ id }) => id === object.id);
      if (
        !evicted.has(object.id) &&
        !stationFormationClear({ ...settled, population: alone }, formation.actors)
      ) {
        evict(object);
      }
    }
  }
  const policy = SPAWNER_POLICIES[flight.galaxy];
  const position = ROUTE_POSITION[flight.galaxy];
  const stage = worldSpawnerStage(world, policy, leader);
  const reach = questGuardFormationReach(settled, formation.actors);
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
