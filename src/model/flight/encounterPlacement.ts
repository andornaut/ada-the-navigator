/**
 * Placing the named encounters near Ada: Sunflower's capital boss and its cache, the Needle's
 * Cadence, Andromeda's Redact and its relay, Cartwheel's claim platform and its ore field, and
 * exploration sites.
 */
import { segmentDistance } from "@andornaut/game-kit/runtime/rect";

import { ANDROMEDA_PLACES } from "../../data/andromeda.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { ECONOMY } from "../../data/economy.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { PROCEDURAL_POIS } from "../../data/proceduralPois.ts";
import { enemyPerception } from "../../data/ranges.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { settlementsNear } from "../andromeda/places/index.ts";
import { selectCartwheelClaimField } from "../cartwheel/claim/index.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { worldSyncFlightRegion } from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { landmarkSites } from "../landmarks.ts";
import { oreFieldTouched } from "../minedOre.ts";
import type { NeedleLayout } from "../needle/index.ts";
import { needleCadenceSites } from "../needle/routePlan/index.ts";
import { worldOreFieldsNear } from "../oreFields.ts";
import {
  type ProceduralPoi,
  type ProceduralPoiOpportunityEligibility,
  proceduralPoisNear,
} from "../proceduralPois.ts";
import { questGuardFormationReach } from "../questGuardPlacement.ts";
import {
  stationFormationClear,
  type StationPlacementContext,
} from "../stations/formation/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { visitedChunk } from "../visited.ts";
import {
  canonicalPosition,
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  worldCellsNear,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import { enterBoss, fittingEscorts, openingEscorts } from "./bossEscorts.ts";
import { destinationClear } from "./destinationPlacement.ts";
import {
  arrivalPoints,
  bossPlacementContext,
  FLIGHT_START,
  questGuardPlacementContext,
} from "./flightShared.ts";
import {
  andromedaRelaySites,
  canonicalObject,
  claimedOreFields,
  clearOf,
  clearOfExclusionZones,
  requiredFootprintClear,
  spawnEnemy,
} from "./placement.ts";
import { inWidestView } from "./requiredPrecedence.ts";
import { capital, enemySpacing } from "./routeGuardPlacement.ts";
import { awayFromStations } from "./stationDistance.ts";
import { shipNearView } from "./viewEntry.ts";
import { placeOreField, platformFreeFields } from "./worldGeneration.ts";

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
  if (!flight.chunks.includes(worldCellKey(grid, worldCellAt(grid, claim.fieldSite)))) {
    return;
  }
  const field = worldOreFieldsNear(world, flight.galaxy, 1, claim.fieldSite).find(
    ({ id }) => id === claim.fieldId,
  );
  if (field) {
    placeOreField(content, field, new Set(flight.objects.map(({ id }) => id)), flight);
  }
}

/** How far from Ada a seeded exploration site is sought. */
const SITE_SEARCH_RADIUS = 3000;
/** How far from the workshop Hammer is tried, in order (gameplay/quests.md "Captain Tally"). */
const HAMMER_DISTANCES = [1400, 2100, 2800, 4200] as const;
/** The sides tried at each distance, in eighths of a turn from the salvagers' side. */
const HAMMER_TURNS = [0, 1, -1, 2, -2, 3, -3, 4] as const;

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
        landmarkSites(world, flight.galaxy).some(
          (site) => worldDistance(world, site, point) < PROCEDURAL_POIS.spacing,
        ),
      opportunityEligibility: options.opportunityEligibility,
    },
    flight.galaxy,
    flight.seed,
    SITE_SEARCH_RADIUS,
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

/** The point `distance` from another at an angle. */
const along = (from: Vec, angle: number, distance: number): Vec => ({
  x: from.x + Math.cos(angle) * distance,
  y: from.y + Math.sin(angle) * distance,
});

/**
 * Places Hammer on the workshop's approach with at least `escorts` of its opening escorts: on the
 * salvagers' side if it fits there, else on another side or farther out, and never in Ada's view.
 */
export function placeSunflowerCapitalBoss(
  content: GameContent,
  flight: FlightState,
  escorts: number,
  workshop: Vec,
  salvagers: Vec,
): Vec | null {
  const world = flightWorldContext(flight);
  const leg = worldDelta(world, workshop, salvagers);
  const heading = Math.atan2(leg.y, leg.x);
  const nearby = stationPopulationObjects(flight);
  const sites = HAMMER_DISTANCES.flatMap((reach) =>
    HAMMER_TURNS.map((turn) => {
      const angle = heading + (turn * Math.PI) / 4;
      return { ...along(workshop, angle, reach), angle, reach };
    }),
  );
  for (const { angle, reach, ...point } of awayFromStations(
    flight,
    enemyPerception(flight.galaxy),
    sites,
  )) {
    const actor = spawnEnemy(content, flight, "capital", SUNFLOWER_CAPITAL_BOSS.id, point);
    canonicalObject(flight, actor);
    const site = along(workshop, angle, reach - actor.radius - content.tuning.talkRange);
    canonicalPosition(flight, site);
    const cache = sunflowerBossCache(content, site);
    if (
      inWidestView(world, flight.player, actor) ||
      worldStationsNear(
        flightStationContext(flight),
        ECONOMY,
        flight.galaxy,
        ECONOMY.station.exclusionRadius + actor.radius,
        point,
      ).length > 0 ||
      nearby.some(
        (other) =>
          capital(other) && worldDistance(world, actor, other) < enemySpacing(actor, other),
      ) ||
      !clearOfExclusionZones(content, actor, flight) ||
      !clearOfExclusionZones(content, cache, flight) ||
      nearby.some((other) => other.hp > 0 && !clearOf(flight, other.radius, other, cache)) ||
      !stationFormationClear(bossPlacementContext(content, flight), [actor]) ||
      fittingEscorts(content, flight, actor).length < escorts
    ) {
      continue;
    }
    actor.persistent = true;
    enterBoss(content, actor, flight);
    return site;
  }
  return null;
}

/**
 * Admit Crossbow beyond the Eye's exit, out of Ada's view, at the first site with room for it and
 * at least `escorts` of its opening escorts.
 */
export function placeNeedleCadence(
  content: GameContent,
  flight: FlightState,
  courses: NeedleLayout,
  escorts: number,
): Vec | null {
  const world = flightWorldContext(flight);
  const placement = bossPlacementContext(content, flight);
  const actor = spawnEnemy(content, flight, "capital", NEEDLE_CADENCE.id, courses.eye.guardSite);
  actor.persistent = true;
  const formation = [actor, ...openingEscorts(content, flight, actor)];
  const reach = questGuardFormationReach(placement, formation);
  const capitals = stationPopulationObjects(flight).filter(capital);
  for (const site of awayFromStations(
    flight,
    enemyPerception(flight.galaxy),
    needleCadenceSites(world, courses, reach),
  )) {
    Object.assign(actor, site);
    actor.enemy!.home = { ...site };
    actor.enemy!.position = { ...site };
    canonicalObject(flight, actor);
    if (
      !shipNearView(flight, actor) &&
      clearOfExclusionZones(content, actor, flight) &&
      worldStationsNear(
        flightStationContext(flight),
        ECONOMY,
        flight.galaxy,
        ECONOMY.station.exclusionRadius + reach,
        actor,
      ).length === 0 &&
      !capitals.some((other) => worldDistance(world, other, actor) < enemySpacing(actor, other)) &&
      stationFormationClear(placement, [actor]) &&
      fittingEscorts(content, flight, actor).length >= escorts
    ) {
      enterBoss(content, actor, flight);
      return { x: actor.x, y: actor.y };
    }
  }
  return null;
}

export function reserveAndromedaRelaySite(flight: FlightState, point: Vec): void {
  if (!andromedaRelaySites.has(flight)) {
    andromedaRelaySites.set(flight, [
      { ...point, hp: 1, id: ANDROMEDA_REDACT.relayId, kind: "destination", radius: 30 },
    ]);
  }
}

type RedactSites = { readonly relay: Vec; readonly site: Vec };

/** Whether `actor`, Broad Wing at its site, and its relay stand clear of all that is placed. */
function redactSitesClear(
  placement: StationPlacementContext,
  population: readonly SpaceObject[],
  actor: SpaceObject,
  reach: number,
  relay: Vec,
): boolean {
  const { content, flight } = placement;
  const world = flightWorldContext(flight);
  return (
    clearOfExclusionZones(content, actor, flight) &&
    worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      flight.galaxy,
      ECONOMY.station.exclusionRadius + reach,
      actor,
    ).length === 0 &&
    settlementsNear(world, ECONOMY, content.tuning.exclusionRadius + reach, actor).length === 0 &&
    !population.some(
      (other) => capital(other) && worldDistance(world, other, actor) < enemySpacing(actor, other),
    ) &&
    stationFormationClear(placement, [actor]) &&
    destinationClear(content, flight, relay) &&
    settlementsNear(world, ECONOMY, content.tuning.storySpacing, relay).length === 0 &&
    requiredFootprintClear(content, flight, {
      center: relay,
      radius: content.tuning.exclusionRadius,
    }) &&
    !population.some(
      (other) => other.hp > 0 && !clearOf(flight, content.tuning.exclusionRadius, relay, other),
    )
  );
}

/** Broad Wing's rings round the lost ship it holds: past the closest that fits, in world units. */
const LOST_SHIP_RINGS = [0, 300, 600, 1200];
const LOST_SHIP_SIDES = 16;
const RELAY_SIDES = 8;

/**
 * Finds Broad Wing a site beside the lost ship, on the nearest ring with a clear side and out of
 * Ada's sight, and its relay a site beyond it. At least `escorts` of its opening group fit round it;
 * with none asked for, a site in Ada's sight will do.
 */
export function planLostShipRedact(
  placement: StationPlacementContext,
  escorts: number,
  ship: Vec,
): RedactSites | null {
  const { content, flight } = placement;
  const world = flightWorldContext(flight);
  const population = stationPopulationObjects(flight);
  const at = (from: Vec, angle: number, distance: number) => {
    const point = along(from, angle, distance);
    canonicalPosition(flight, point);
    return point;
  };
  const place = (point: Vec) => {
    const actor = spawnEnemy(content, flight, "capital", ANDROMEDA_REDACT.id, point);
    actor.persistent = true;
    return actor;
  };
  const model = place(ship);
  const { perception } = enemyEquipmentDefinition(flight.galaxy, model.enemy!);
  const reach = questGuardFormationReach(placement, [model]);
  const nearest =
    content.tuning.exclusionRadius +
    questGuardFormationReach(placement, [model, ...openingEscorts(content, flight, model)]) +
    ENEMY_AVOIDANCE.clearance / 2;
  const sites = LOST_SHIP_RINGS.flatMap((ring) =>
    Array.from({ length: LOST_SHIP_SIDES }, (_, side) => {
      const angle = (side * 2 * Math.PI) / LOST_SHIP_SIDES;
      return { ...at(ship, angle, nearest + ring), angle };
    }),
  );
  for (const { angle, ...site } of awayFromStations(flight, perception, sites)) {
    if (escorts > 0 && worldDistance(world, site, flight.player) < perception) {
      continue;
    }
    const actor = place(site);
    if (fittingEscorts(content, flight, actor).length < escorts) {
      continue;
    }
    for (let turn = 0; turn < RELAY_SIDES; turn++) {
      const relay = at(
        site,
        angle + (turn * 2 * Math.PI) / RELAY_SIDES,
        content.tuning.storySpacing,
      );
      if (redactSitesClear(placement, population, actor, reach, relay)) {
        return { relay, site };
      }
    }
  }
  return null;
}

/** Finds a clear pair outside Pip's routes, for a save whose quest is past Broad Wing. */
export function planRedactEncounter(
  placement: StationPlacementContext,
  otherStops: readonly string[],
): RedactSites | null {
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
        !routes.some(
          (to) =>
            segmentDistance(
              beacon,
              worldPoint(world, beacon, to),
              worldPoint(world, beacon, site),
            ) <= clearance,
        ) &&
        redactSitesClear(placement, population, actor, reach, relay)
      ) {
        return { relay, site };
      }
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
  enterBoss(content, actor, flight);
}

/** How far from the hub Claim's field is sought, and whether one Ada has flown near will do. */
export interface ClaimSearch {
  readonly radius: number;
  readonly visited?: boolean;
}

/** Select an untouched canonical field and admit one carrier outside its rock layout. */
export function placeCartwheelClaim(
  content: GameContent,
  flight: FlightState,
  search: ClaimSearch,
  hub: Vec,
): { readonly fieldId: string; readonly fieldSite: Vec; readonly site: Vec } | null {
  const world = flightWorldContext(flight);
  const grid = periodicWorldGrid(world, content.tuning.chunkSize);
  const actor = spawnEnemy(content, flight, "capital", CARTWHEEL_CLAIM.id, hub);
  actor.persistent = true;
  const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
  const placement = bossPlacementContext(content, flight);
  const reach = questGuardFormationReach(placement, [actor]);
  const fieldOffset = ORE_FIELDS.diameter / 2 + ORE_FIELDS.guardGap + reach;
  const occupants = stationPopulationObjects(flight);
  const field = selectCartwheelClaimField({
    ...flightStationContext(flight),
    ...placement,
    // Its field does not load beside an arrival.
    arrivals: arrivalPoints(flight),
    canPlace: (candidate) => {
      if (oreFieldTouched(flight, candidate.id)) {
        return false;
      }
      const owner = worldCellAt(grid, candidate);
      const previouslyApproached =
        !search.visited &&
        Array.from(worldCellsNear(grid, grid.pitch * 2, worldCellCenter(grid, owner))).some(
          (cell) => visitedChunk(flight.visited, worldCellKey(grid, cell)),
        );
      if (flight.chunks.includes(worldCellKey(grid, owner)) || previouslyApproached) {
        return false;
      }
      const offset = worldDelta(world, hub, candidate);
      const heading = Math.atan2(offset.y, offset.x);
      const sides = Array.from({ length: 8 }, (_, spoke) =>
        along(candidate, heading + (spoke * Math.PI) / 4, fieldOffset),
      );
      for (const side of awayFromStations(flight, definition.perception, sides)) {
        Object.assign(actor, side);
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
    order: (fields) => awayFromStations(flight, definition.perception + fieldOffset, fields),
    searchRadius: search.radius,
  });
  if (!field) {
    return null;
  }
  const site = { x: actor.x, y: actor.y };
  actor.enemy!.home = { ...site };
  actor.enemy!.position = { ...site };
  holdCartwheelClaimField(flight, field.id);
  enterBoss(content, actor, flight);
  return { fieldId: field.id, fieldSite: { x: field.x, y: field.y }, site };
}

/** The repair cache is a single ordinary Ore pickup with a durable encounter identity. */
export function sunflowerBossCache(content: GameContent, site: Vec): SpaceObject {
  return {
    ...site,
    amount: SUNFLOWER_CAPITAL_BOSS.cacheOre,
    hp: 1,
    id: SUNFLOWER_CAPITAL_BOSS.cacheId,
    kind: "pickup",
    persistent: true,
    radius: content.tuning.flight.pieceRadius,
    role: "cargo",
  };
}
