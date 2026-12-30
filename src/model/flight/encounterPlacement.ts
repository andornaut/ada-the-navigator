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
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { PROCEDURAL_POIS } from "../../data/proceduralPois.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { settlementsNear } from "../andromeda/places/index.ts";
import { selectCartwheelClaimField } from "../cartwheel/claim/index.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { worldSyncFlightRegion } from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { landmarkSites } from "../landmarks.ts";
import type { NeedleCadencePlacement } from "../needle/routePlan/index.ts";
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
import { enterBoss } from "./bossEscorts.ts";
import { destinationClear } from "./destinationPlacement.ts";
import { FLIGHT_START, questGuardPlacementContext } from "./flightShared.ts";
import {
  andromedaRelaySites,
  canonicalObject,
  claimedOreFields,
  clearOf,
  clearOfExclusionZones,
  requiredFootprintClear,
  spawnEnemy,
} from "./placement.ts";
import { capital, enemySpacing } from "./routeGuardPlacement.ts";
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
/** Hammer's nearer fixed ring round the trade circuit, which the farther ones scale. */
const HAMMER_RING_RADIUS = 3000;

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

/** Place Hammer off the completed trade circuit, beyond its pursuit and perception reach. */
export function placeSunflowerCapitalBoss(
  content: GameContent,
  flight: FlightState,
  route: readonly [Vec, Vec, Vec],
): Vec | null {
  const [growers, workshop, salvagers] = route;
  const world = flightWorldContext(flight);
  const leg = worldDelta(world, workshop, salvagers);
  const midpoint = { x: workshop.x + leg.x / 2, y: workshop.y + leg.y / 2 };
  const hull = spawnEnemy(content, flight, "capital", SUNFLOWER_CAPITAL_BOSS.id, midpoint);
  const definition = enemyEquipmentDefinition(flight.galaxy, hull.enemy!);
  const distance = definition.perception + definition.pursuit.homeRadius + hull.radius;
  const heading = Math.atan2(leg.y, leg.x) + Math.PI / 2;
  const legs = [
    [FLIGHT_START, growers],
    [growers, workshop],
    [workshop, salvagers],
  ] as const;
  const nearby = stationPopulationObjects(flight);
  // The farther rings serve a circuit whose legs or stations cover the nearer ones.
  for (const reach of [
    distance * 1.25,
    HAMMER_RING_RADIUS,
    HAMMER_RING_RADIUS * 1.5,
    HAMMER_RING_RADIUS * 2,
  ]) {
    for (let index = 0; index < 8; index++) {
      const angle = heading + (index * Math.PI) / 4;
      const point = {
        x: midpoint.x + Math.cos(angle) * reach,
        y: midpoint.y + Math.sin(angle) * reach,
      };
      if (
        legs.some(
          ([from, to]) =>
            segmentDistance(from, worldPoint(world, from, to), worldPoint(world, from, point)) <
            distance,
        ) ||
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + hull.radius,
          point,
        ).length > 0
      ) {
        continue;
      }
      const towardRoute = worldDelta(world, point, midpoint);
      const offset = hull.radius + content.tuning.talkRange;
      const site = {
        x: point.x + (towardRoute.x * offset) / reach,
        y: point.y + (towardRoute.y * offset) / reach,
      };
      canonicalPosition(flight, site);
      const cache = sunflowerBossCache(content, site);
      const actor = spawnEnemy(content, flight, "capital", SUNFLOWER_CAPITAL_BOSS.id, point);
      canonicalObject(flight, actor);
      if (
        nearby.some(
          (other) =>
            capital(other) && worldDistance(world, actor, other) < enemySpacing(actor, other),
        ) ||
        !clearOfExclusionZones(content, actor, flight) ||
        !clearOfExclusionZones(content, cache, flight) ||
        nearby.some((other) => other.hp > 0 && !clearOf(flight, other.radius, other, cache)) ||
        !stationFormationClear(questGuardPlacementContext(content, flight), [actor])
      ) {
        continue;
      }
      actor.persistent = true;
      enterBoss(content, actor, flight);
      return site;
    }
  }
  return null;
}

/** Admit the optional Crossbow in clear current-world space, keeping the Eye route untouched. */
export function placeNeedleCadence(
  content: GameContent,
  flight: FlightState,
  selectSite: (placement: NeedleCadencePlacement) => Vec | null,
): Vec | null {
  const world = flightWorldContext(flight);
  const actor = spawnEnemy(content, flight, "capital", NEEDLE_CADENCE.id, flight.player);
  actor.persistent = true;
  const definition = enemyEquipmentDefinition(flight.galaxy, actor.enemy!);
  const placement = questGuardPlacementContext(content, flight);
  const hullReach = questGuardFormationReach(placement, [actor]);
  const site = selectSite({
    canPlace: (point) => {
      Object.assign(actor, point);
      actor.enemy!.home = { ...point };
      actor.enemy!.position = { ...point };
      canonicalObject(flight, actor);
      return (
        clearOfExclusionZones(content, actor, flight) &&
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + hullReach,
          actor,
        ).length === 0 &&
        !stationPopulationObjects(flight).some(
          (other) =>
            capital(other) && worldDistance(world, other, actor) < enemySpacing(actor, other),
        ) &&
        stationFormationClear(placement, [actor])
      );
    },
    hullReach,
    perception: definition.perception,
    pursuitRadius: definition.pursuit.homeRadius,
  });
  if (!site) {
    return null;
  }
  enterBoss(content, actor, flight);
  return { x: actor.x, y: actor.y };
}

export function reserveAndromedaRelaySite(flight: FlightState, point: Vec): void {
  if (!andromedaRelaySites.has(flight)) {
    andromedaRelaySites.set(flight, [
      { ...point, hp: 1, id: ANDROMEDA_REDACT.relayId, kind: "destination", radius: 30 },
    ]);
  }
}

/** Find a clear pair outside Pip's routes without publishing them or clearing scenery. */
export function planRedactEncounter(
  placement: StationPlacementContext,
  otherStops: readonly string[],
): { readonly site: Vec; readonly relay: Vec } | null {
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
        routes.some(
          (to) =>
            segmentDistance(
              beacon,
              worldPoint(world, beacon, to),
              worldPoint(world, beacon, site),
            ) <= clearance,
        ) ||
        !clearOfExclusionZones(content, actor, flight) ||
        worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          flight.galaxy,
          ECONOMY.station.exclusionRadius + reach,
          site,
        ).length > 0 ||
        settlementsNear(world, ECONOMY, content.tuning.exclusionRadius + reach, site).length > 0 ||
        population.some(
          (other) =>
            capital(other) && worldDistance(world, other, site) < enemySpacing(actor, other),
        ) ||
        !stationFormationClear(placement, [actor]) ||
        !destinationClear(content, flight, relay) ||
        settlementsNear(world, ECONOMY, content.tuning.storySpacing, relay).length > 0 ||
        !requiredFootprintClear(content, flight, {
          center: relay,
          radius: content.tuning.exclusionRadius,
        }) ||
        population.some(
          (other) => other.hp > 0 && !clearOf(flight, content.tuning.exclusionRadius, relay, other),
        )
      ) {
        continue;
      }
      return { relay, site };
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
  const placement = questGuardPlacementContext(content, flight);
  const reach = questGuardFormationReach(placement, [actor]);
  const fieldOffset = ORE_FIELDS.diameter / 2 + ORE_FIELDS.guardGap + reach;
  const occupants = stationPopulationObjects(flight);
  const field = selectCartwheelClaimField({
    ...flightStationContext(flight),
    ...placement,
    canPlace: (candidate) => {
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
      for (let spoke = 0; spoke < 8; spoke++) {
        const angle = heading + (spoke * Math.PI) / 4;
        Object.assign(actor, {
          x: candidate.x + Math.cos(angle) * fieldOffset,
          y: candidate.y + Math.sin(angle) * fieldOffset,
        });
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
