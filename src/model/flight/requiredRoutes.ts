/**
 * The required world's routes: planning and activating each required destination's guards and
 * frigate, placing and relocating destinations with their guards, and the Whirlpool and Cartwheel
 * route plans.
 */
import { randomStream } from "@andornaut/game-kit/runtime/random";

import { type EnemyArchetype, enemyCatalog, LEAST_HEAVY_ESCORTS } from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { HOLODISKS } from "../../data/holodisks.ts";
import { DRAW_MARGIN } from "../../data/screen.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { magnitude } from "../../lib/index.ts";
import { enemyDefeated } from "../ai/index.ts";
import { layoutZoneRadius } from "../exclusionZones.ts";
import { createFrigateEscorts, requiredFrigateEscortId } from "../frigateEscorts.ts";
import {
  escortPackId,
  persistentObject,
  worldActivateFlightRegion,
  worldDiscardNotable,
  worldSyncFlightRegion,
} from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { hostileStationContext } from "../hostileStations/placement/index.ts";
import { questGuardFormationReach, questGuardHomePorts } from "../questGuardPlacement.ts";
import { requiredPlanActors, takeRequiredPlan } from "../requiredEncounterPlans.ts";
import {
  readRequiredRolePlan,
  storeRequiredRolePlan,
  takeRequiredRolePlan,
} from "../requiredRolePlans.ts";
import { requiredWorldPopulation } from "../requiredWorldReservations.ts";
import { routeGuardEvidence } from "../routeGuardEvidence.ts";
import { direction } from "../shipPhysics.ts";
import {
  worldEscortCount,
  worldFitsEncounter,
  worldSpawnerStage,
} from "../spawn/encounters/index.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import type {
  FlightState,
  GalaxyProgress,
  RequiredRoleEncounterPlan,
  SpaceObject,
} from "../types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "../world/index.ts";
import {
  DESTINATION_SEARCH_REACH,
  destinationCandidates,
  destinationClear,
  ensureDestination as ensureFlightDestination,
  ensureDestinationAt as ensureFlightDestinationAt,
  isHeld,
  placeDestinationAhead as placeFlightDestinationAhead,
  placedStoryPlaces,
  storyPlaceSpaced,
} from "./destinationPlacement.ts";
import { FAMILY, familyCurrentSites, familySiteOpen } from "./familyPlacement.ts";
import {
  combat,
  FLIGHT_START,
  pendingRequiredRoutes,
  questGuardPlacementContext,
} from "./flightShared.ts";
import {
  actorFootprint,
  canonicalObject,
  clearLayoutObjects,
  clearOf,
  planningRequiredWorld,
  spawnEnemy,
} from "./placement.ts";
import {
  admitRequiredFormation,
  inWidestView,
  reportRequiredConflict,
} from "./requiredPrecedence.ts";
import { capital, enemySpacing, placeGuards } from "./routeGuardPlacement.ts";
import { guardPack } from "./routeGuards.ts";
import { rescueSounderFormation } from "./sounderRescue.ts";
import {
  planSounderFormation,
  reserveWhirlpoolDiskSite,
  restoreWhirlpoolSounder as restoreSounder,
  whirlpoolDisk,
} from "./whirlpoolSounder.ts";
import { generate } from "./worldGeneration.ts";

/** A required guard's support: its stable draw within the fighter range at its site. */
function guardSupport(flight: FlightState, id: string, site: Vec): number {
  return worldEscortCount(flightWorldContext(flight), flight.galaxy, "frigate", site, id);
}

/** The support of guard `id` at its resolved site, or none while the site is unresolved. */
export function requiredGuardSupport(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
): number {
  const site = questGuardHomePorts(questGuardPlacementContext(content, flight)).resolveSite(
    flight,
    siteId,
  );
  return site ? guardSupport(flight, id, site) : 0;
}

/** Detached templates resolve the same canonical levels and identities without consuming shared draws. */
function questFrigateFormation(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  point: Vec,
  supportCount: number,
) {
  const leader = spawnEnemy(content, flight, "frigate", id, { x: point.x, y: point.y });
  leader.routeId = siteId;
  leader.persistent = true;
  const followers = createFrigateEscorts(
    {
      count: supportCount,
      galaxy: flight.galaxy,
      id: (index) => requiredFrigateEscortId(id, index),
      packId: escortPackId(id),
      persistent: true,
      shipRadius: content.tuning.flight.shipRadius,
    },
    leader,
  );
  return { followers, leader };
}

/** Read-only local selection for a newly authored formation, independent of Ada and random streams. */
export function questFrigateHome(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  supportCount = requiredGuardSupport(content, flight, id, siteId),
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
  supportCount = requiredGuardSupport(content, flight, id, siteId),
): SpaceObject | null {
  if (
    !Number.isInteger(supportCount) ||
    supportCount < 0 ||
    supportCount > requiredGuardSupport(content, flight, id, siteId)
  ) {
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

/**
 * Required leaders are never optional. Support takes `maxSupport` where the geometry allows and
 * shrinks to what fits, keeping the least escorts a heavy keeps while they fit; when not even one
 * fits, the leader is planned alone.
 */
export function planRequiredFrigate(
  content: GameContent,
  flight: FlightState,
  id: string,
  siteId: string,
  maxSupport = requiredGuardSupport(content, flight, id, siteId),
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

/**
 * Reserve every required leader with its least support before growing it; planning changes no
 * knowledge or world state.
 */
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
    // Each leader reserves its least support first; the second pass grows it to the drawn count.
    const id = `route:${site.id}`;
    const plan = planRequiredFrigate(
      content,
      projection,
      id,
      site.id,
      Math.min(LEAST_HEAVY_ESCORTS, requiredGuardSupport(content, projection, id, site.id)),
    );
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
  | { readonly status: "resolved" | "conflict" | "unplanned" };

/**
 * Existing authored eligibility activates exact reserved actors, with no reward or discovery
 * mutation. The guard outranks ambient content, so only an ownership conflict refuses it.
 */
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
  if (
    group.length !== support.length + 1 ||
    support.length > guardSupport(flight, leader.guard.id, leader.site)
  ) {
    reportRequiredConflict(siteId, "its reserved formation is malformed");
    return { status: "conflict" };
  }
  const actual = stationPopulationObjects(flight);
  const site = actual.find((object) => object.id === siteId);
  if (
    (Object.hasOwn(flight.world.notables, siteId) && flight.world.notables[siteId] === null) ||
    (site &&
      (site.kind !== leader.site.kind ||
        worldDistance(flightWorldContext(flight), site, leader.site) !== 0))
  ) {
    reportRequiredConflict(siteId, "another object owns its site");
    return { status: "conflict" };
  }
  const actors = [leader, ...support].map(({ guard }) => guard);
  if (
    actors.some(
      (actor) =>
        actual.some((other) => other.id === actor.id) ||
        Object.hasOwn(flight.world.notables, actor.id),
    )
  ) {
    reportRequiredConflict(siteId, "an actor of its formation already exists");
    return { status: "conflict" };
  }
  const population = requiredWorldPopulation(
    flight,
    reservations.filter(({ site }) => site.id !== siteId),
  );
  admitRequiredFormation(
    content,
    {
      actors,
      occupants: [...population, ...reservations.map(({ site }) => site)],
      plan: {
        archetype: "frigate",
        count: 1,
        ...(support.length
          ? { escorts: { archetype: "fighter" as const, count: support.length } }
          : {}),
      },
      population,
    },
    flight,
  );
  const transferred = takeRequiredPlan(flight, siteId);
  if (!transferred) {
    return { status: "unplanned" };
  }
  if (!site) {
    const destination = transferred.site;
    canonicalObject(flight, destination);
    flight.objects.push(destination);
    clearDestinationLayout(content, flight, destination);
  }
  actors.forEach((actor) => canonicalObject(flight, actor));
  flight.objects.push(...actors);
  const state = combat(flight);
  state.routeEncounters.push(siteId);
  state.initialPackSizes[escortPackId(leader.guard.id)] = support.length;
  return { guard: actors.find((actor) => actor.id === leader.guard.id)!, status: "created" };
}

/** A frigate leader's `count` fighter escorts. */
export function installFrigateEscorts(
  content: GameContent,
  flight: FlightState,
  count: number,
  leader: SpaceObject,
): void {
  if (leader.enemy?.archetype !== "frigate") {
    return;
  }
  const packId = escortPackId(leader.enemy.packId ?? leader.id);
  const followers = createFrigateEscorts(
    {
      count,
      galaxy: flight.galaxy,
      id: (index) => requiredFrigateEscortId(leader.id, index),
      packId,
      persistent: true,
      shipRadius: content.tuning.flight.shipRadius,
    },
    leader,
  );
  for (const follower of followers) {
    canonicalObject(flight, follower);
    flight.objects.push(follower);
  }
  const sizes = combat(flight).initialPackSizes;
  sizes[packId] = (sizes[packId] ?? 0) + followers.length;
}

export function routePlacementRandom(seed: number, id: string): () => number {
  return randomStream(seed, `route-placement:${id}`);
}

export function relocateRouteGuards(content: GameContent, flight: FlightState): void {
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

const routeGuardPackContext = { combat, spawnEnemy };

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
  const approach = magnitude(heading) ? heading : { x: 0, y: 1 };
  // Keep the initial hidden capital outside the strict placement boundary after rounding.
  const placementMargin = archetype === "capital" && planningRequiredWorld.has(flight) ? 0.01 : 0;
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
  installFrigateEscorts(content, flight, guardSupport(flight, object.id, destination), object);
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
    (o) =>
      o.kind === "destination" ||
      clearOf(flight, layoutZoneRadius(content, object) ?? 0, object, o),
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

/** A chapter's place at the point the campaign remembers for it, else at its usual placement. */
export function ensureRememberedDestination(
  content: GameContent,
  progress: Pick<GalaxyProgress, "requiredSites">,
  id: string,
  flight: FlightState,
): SpaceObject {
  const point = progress.requiredSites?.[id];
  return point
    ? ensureDestinationAt(content, id, point, flight)
    : ensureDestination(content, id, flight);
}

/** A placed destination, loaded or not. */
export function placedDestination(flight: FlightState, id: string): SpaceObject | undefined {
  return (
    flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
    flight.world.notables[id] ??
    undefined
  );
}

/** Takes a destination out of the galaxy, with no record that would keep it from returning. */
export function removeDestination(content: GameContent, id: string, flight: FlightState): void {
  flight.objects = flight.objects.filter(
    (object) => object.kind !== "destination" || object.id !== id,
  );
  worldDiscardNotable(flightWorldContext(flight), content, id, flight);
}

/** Reposition an undiscovered encounter only while its old location is outside the generated near field. */
export function placeDestinationAhead(
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject {
  return placeFlightDestinationAhead(destinationPlacement, content, id, flight);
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
  const heading = direction(magnitude(projection.facing) ? projection.facing : { x: 0, y: -1 });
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
  restoreSounder(combat, content, actors, flight, null);
}

/**
 * The whale family's site beside a current that leads back to Marlo, with its guard, or null to
 * keep its saved site or the ordinary placement. A new site drops the saved ones that follow it.
 */
function placeBesideCurrent(
  content: GameContent,
  progress: GalaxyProgress,
  projection: FlightState,
  site: SpaceObject,
  guard: SpaceObject,
): ReturnType<typeof placeWhirlpoolFormation> {
  const marlo = placedStoryPlaces(projection, ["whale"]).get("whale");
  if (!familySiteOpen(progress, projection, marlo)) {
    return null;
  }
  for (const point of familyCurrentSites(content, projection)) {
    const from = worldDelta(flightWorldContext(projection), site, point);
    const actor = structuredClone(guard);
    for (const part of [actor, actor.enemy!.position, actor.enemy!.home]) {
      part.x += from.x;
      part.y += from.y;
    }
    const placed = placeWhirlpoolFormation(
      content,
      projection,
      { ...site, ...point },
      [actor],
      true,
    );
    if (placed) {
      delete progress.requiredSites?.[FAMILY];
      if (!progress.known.includes("holodisk") && !progress.markerKnowledge?.holodisk) {
        delete progress.requiredSites?.holodisk;
      }
      return placed;
    }
  }
  return null;
}

/**
 * Reserve the existing G3 route roles on a detached world before optional population. The
 * holodisk has no plan only when no formation fits near its site. `inFlight` plans it among what is
 * loaded, without generating its region: scenery that loads later keeps clear of the formation.
 */
export function planRequiredWhirlpoolRoutes(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  siteIds: readonly string[],
  inFlight = false,
): void {
  const projection = structuredClone(flight);
  planningRequiredWorld.add(projection);
  try {
    const sites: SpaceObject[] = [];
    for (const id of siteIds) {
      if (id !== "holodisk" && !readRequiredRolePlan(flight, id)) {
        sites.push(ensureRememberedDestination(content, progress, id, projection));
      }
    }
    for (const site of sites) {
      ensureRouteEncounter(content, site.id, projection);
    }
    const population = stationPopulationObjects(projection);
    const plans: RequiredRoleEncounterPlan[] = [];
    for (const site of sites) {
      const leader = population.find((actor) => actor.id === `route:${site.id}`)!;
      const actors = [leader];
      const beside =
        site.id === FAMILY ? placeBesideCurrent(content, progress, projection, site, leader) : null;
      const placed =
        beside ??
        (progress.requiredSites?.[site.id]
          ? { actors, site }
          : placeWhirlpoolFormation(content, projection, site, actors));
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
      const site: SpaceObject = saved
        ? inFlight
          ? whirlpoolDisk(saved)
          : ensureDestinationAt(content, "holodisk", saved, projection)
        : ensureDestination(content, "holodisk", projection);
      const sounder = inFlight
        ? null
        : planSounderFormation(sounderFormation, content, projection, site, saved !== undefined);
      const world = flightWorldContext(projection);
      const plan =
        sounder &&
        !sounder.actors.some((actor) => inWidestView(world, projection.player, actor, DRAW_MARGIN))
          ? sounder
          : rescueSounderFormation(sounderFormation, content, projection, site);
      if (plan) {
        if (saved && (plan.site.x !== saved.x || plan.site.y !== saved.y)) {
          delete progress.requiredSites!.holodisk;
        }
        plans.push(plan);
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

/**
 * Authored model eligibility transfers reserved full states once. The role's actors outrank
 * ambient content, so only an ownership conflict refuses them.
 */
export function activateRequiredRolePlan(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
  id: string,
): void {
  const plan = readRequiredRolePlan(flight, id);
  if (!plan) {
    return;
  }
  const otherPlans = Object.values(flight.requiredPlans ?? {}).filter((entry) => entry !== plan);
  const population = [
    ...stationPopulationObjects(flight),
    ...otherPlans.flatMap((entry) => requiredPlanActors(entry)),
  ];
  admitRequiredFormation(
    content,
    {
      actors: plan.actors,
      occupants: [
        ...stationPopulationObjects(flight),
        plan.site,
        ...otherPlans.flatMap((entry) => [entry.site, ...requiredPlanActors(entry)]),
      ],
      plan: {
        archetype:
          plan.role === "whirlpool-sounder" ? "capital" : routeArchetype(flight.galaxy, id),
        count: 1,
      },
      population,
      unseen: plan.role === "whirlpool-sounder",
    },
    flight,
  );
  // The plan was read above, so the transfer holds it; an ownership conflict throws there.
  const transferred = takeRequiredRolePlan(progress, flight, id)!;
  if (transferred.role === "whirlpool-sounder") {
    reserveWhirlpoolDiskSite(flight, transferred.site);
    restoreSounder(combat, content, transferred.actors, flight, transferred.actors);
    return;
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
}
