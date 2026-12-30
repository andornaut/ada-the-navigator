import { ECONOMY } from "../../data/economy.ts";
import { FIRST_STORY_PLACES } from "../../data/firstStoryPlace.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { LANDMARK_TUNING } from "../../data/jobs.ts";
import { enemyPerception } from "../../data/ranges.ts";
import { STORY_PLACES } from "../../data/storyPlaces.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { magnitude } from "../../lib/index.ts";
import { worldInCurrent } from "../currents.ts";
import { CHARTING_RADIUS } from "../explored.ts";
import { landmarkSites } from "../landmarks.ts";
import { readRequiredPlan } from "../requiredEncounterPlans.ts";
import { readRequiredRolePlan } from "../requiredRolePlans.ts";
import { direction } from "../shipPhysics.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import {
  spacedStoryChapter,
  storyPlaceCandidates,
  storyPlaceClear,
  storyPlaceOrigin,
} from "../storyPlaces.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { canonicalPosition, flightWorldContext, worldDistance } from "../world/index.ts";
import { reportRequiredConflict } from "./requiredPrecedence.ts";
import { awayFromStations } from "./stationDistance.ts";

interface DestinationPlacementContext {
  readonly activateRequiredRoute: (content: GameContent, id: string, flight: FlightState) => void;
  readonly canonicalObject: (flight: FlightState, object: SpaceObject) => void;
  readonly clearDestinationLayout: (
    content: GameContent,
    flight: FlightState,
    object: SpaceObject,
  ) => void;
  readonly generate: (
    content: GameContent,
    point: Vec,
    cartwheelHubKnown: false,
    flight: FlightState,
  ) => void;
  readonly planningRequiredWorld: Pick<WeakSet<FlightState>, "has">;
  readonly relocateRouteGuards: (content: GameContent, flight: FlightState) => void;
  readonly requiredDestinationSpan: (
    content: GameContent,
    id: string,
    baseSpan: number,
    flight: FlightState,
  ) => number;
}

export function ensureDestination(
  context: DestinationPlacementContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject {
  const existing = flight.objects.find((o) => o.id === id && o.kind === "destination");
  if (existing) {
    return existing;
  }
  const rolePlan = readRequiredRolePlan(flight, id);
  if (rolePlan) {
    // A role plan enters with its actors through activateRequiredRolePlan, which every caller
    // outside planning runs first.
    if (!context.planningRequiredWorld.has(flight)) {
      reportRequiredConflict(id, "its role plan was not activated before placement");
    }
    return rolePlan.site;
  }
  const pending = readRequiredPlan(flight, id);
  if (pending && !context.planningRequiredWorld.has(flight)) {
    // The site and its guard enter together; only an ownership conflict leaves both reserved.
    context.activateRequiredRoute(content, id, flight);
    return (
      flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
      pending.site
    );
  }
  const held = heldDestination(context, content, id, flight);
  if (held) {
    return held;
  }
  const heading = direction(
    magnitude(flight.velocity)
      ? flight.velocity
      : magnitude(flight.facing)
        ? flight.facing
        : { x: 0, y: -1 },
  );
  const baseSpan = content.tuning.chunkSize * 2;
  const span = context.requiredDestinationSpan(content, id, baseSpan, flight);
  const index = flight.objects.filter((o) => o.kind === "destination").length;
  const spacing = content.tuning.storySpacing;
  const offset = Math.ceil(index / 2) * (index % 2 ? 1 : -1) * spacing;
  const target = {
    x: flight.player.x + heading.x * span - heading.y * offset,
    y: flight.player.y + heading.y * span + heading.x * offset,
  };
  while (destinationCrowded(content, flight, target)) {
    target.x -= heading.y * spacing;
    target.y += heading.x * spacing;
  }
  // A nearby clear point keeps the destination in its original region.
  let point = target;
  for (const candidate of destinationCandidates(target)) {
    if (destinationClear(content, flight, candidate)) {
      point = candidate;
      break;
    }
  }
  // A story place that would break its chapter's spacing, or follows a drawn first place, moves to
  // a seeded site that keeps it.
  const first = FIRST_STORY_PLACES[flight.galaxy];
  const site =
    (first === undefined || first === id) && storyPlaceSpaced(flight, id, point)
      ? point
      : (storyPlacement(content, flight, id) ?? point);
  return ensureDestinationAt(context, content, id, site, flight);
}

/** A flight's placed story places, reserved sites included, by id. */
export function placedStoryPlaces(
  flight: FlightState,
  ids: readonly string[],
): ReadonlyMap<string, Vec> {
  const placed = new Map<string, Vec>();
  for (const id of ids) {
    const site =
      flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
      readRequiredRolePlan(flight, id)?.site ??
      readRequiredPlan(flight, id)?.site;
    if (site) {
      placed.set(id, { x: site.x, y: site.y });
    }
  }
  return placed;
}

/** Whether a story place at `point` keeps its chapter's spacing; true for any other place. */
export function storyPlaceSpaced(flight: FlightState, id: string, point: Vec): boolean {
  const chapter = spacedStoryChapter(flight.galaxy, id);
  return (
    !chapter ||
    storyPlaceClear(
      flightWorldContext(flight),
      chapter,
      placedStoryPlaces(flight, chapter.places),
      id,
      point,
    )
  );
}

/**
 * A later story place's seeded site, inside the charting circle where one fits, keeping its
 * chapter's spacing and the destination clearances (gameplay/rules.md). Null keeps the existing
 * placement: for a chapter's first place, a place with its own rules, before any earlier place is
 * placed, or when no candidate fits.
 */
export function storyPlacement(
  content: GameContent,
  flight: FlightState,
  id: string,
  placed = placedStoryPlaces(flight, STORY_PLACES[flight.galaxy]?.places ?? []),
): Vec | null {
  const chapter = spacedStoryChapter(flight.galaxy, id);
  if (!chapter) {
    return null;
  }
  const from = storyPlaceOrigin(chapter, placed, id);
  if (!from) {
    return null;
  }
  const world = flightWorldContext(flight);
  const least = FIRST_STORY_PLACES[flight.galaxy] ? LATER_START_DISTANCE : 0;
  const candidates = storyPlaceCandidates(flight.seed, id, from);
  let outside: Vec | null = null;
  for (const point of chapter.fights.includes(id)
    ? awayFromStations(flight, enemyPerception(flight.galaxy), [...candidates])
    : candidates) {
    canonicalPosition(flight, point);
    const inside = Math.hypot(point.x, point.y) <= CHARTING_RADIUS;
    if (
      (inside || !outside) &&
      worldDistance(world, { x: 0, y: 0 }, point) >= least &&
      storyPlaceClear(world, chapter, placed, id, point) &&
      destinationClear(content, flight, point)
    ) {
      if (inside) {
        return point;
      }
      outside = point;
    }
  }
  return outside;
}

const CANDIDATE_RINGS = 8;
const CANDIDATE_STEP = CURRENTS.width[1] / 2;
/**
 * A later place measured from a drawn first one keeps this far from the flight start, so its
 * guards, searched for up to DESTINATION_SEARCH_REACH away, stay clear of the arrival calm.
 */
export const LATER_START_DISTANCE = 5500;
/** How far the destination search moves a site from its target at most. */
export const DESTINATION_SEARCH_REACH = CANDIDATE_RINGS * CANDIDATE_STEP;

/** Story sites and their formations share the same bounded, ordered placement search. */
export function* destinationCandidates(target: Vec): Iterable<Vec> {
  yield target;
  const step = CANDIDATE_STEP;
  for (let ring = 1; ring <= CANDIDATE_RINGS; ring++) {
    for (let spoke = 0; spoke < 16; spoke++) {
      const angle = (spoke * Math.PI) / 8;
      yield {
        x: target.x + Math.cos(angle) * ring * step,
        y: target.y + Math.sin(angle) * ring * step,
      };
    }
  }
}

/** Whether a story place or a body of `radius` at `point` is too near another, a station or a landmark. */
export function destinationCrowded(
  content: GameContent,
  flight: FlightState,
  point: Vec,
  radius = 0,
): boolean {
  const world = flightWorldContext(flight);
  return (
    flight.objects.some(
      (object) =>
        object.kind === "destination" &&
        worldDistance(world, object, point) < content.tuning.storySpacing + radius,
    ) ||
    worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      flight.galaxy,
      ECONOMY.station.destinationClearance + radius,
      point,
    ).length > 0 ||
    landmarkSites(world, flight.galaxy).some(
      (site) => worldDistance(world, site, point) < LANDMARK_TUNING.placeClearance + radius,
    )
  );
}

export function destinationClear(
  content: GameContent,
  flight: FlightState,
  point: Vec,
  radius = 0,
): boolean {
  return (
    !worldInCurrent(
      flightWorldContext(flight),
      flight.galaxy,
      CURRENTS.clearance + radius,
      point,
    ) && !destinationCrowded(content, flight, point, radius)
  );
}

/** A seeded chapter site uses the same destination creation and protected-area clearance as exploration. */
export function ensureDestinationAt(
  context: DestinationPlacementContext,
  content: GameContent,
  id: string,
  point: Vec,
  flight: FlightState,
): SpaceObject {
  const existing = flight.objects.find(
    (object) => object.kind === "destination" && object.id === id,
  );
  if (existing) {
    return existing;
  }
  context.generate(content, point, false, flight);
  const object: SpaceObject = { ...point, hp: 1, id, kind: "destination", radius: 30, role: id };
  context.canonicalObject(flight, object);
  flight.objects.push(object);
  // A destination's exclusion zone holds no layout object or drift path from earlier chunks.
  context.clearDestinationLayout(content, flight, object);
  context.relocateRouteGuards(content, flight);
  return object;
}

/**
 * Cartwheel's miner and visitors destinations stand at their holding points beside the hub
 * (gameplay/rules.md), placing the hub first; null for any other destination.
 */
function heldDestination(
  context: DestinationPlacementContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject | null {
  const offset =
    flight.galaxy === CARTWHEEL_STORY_SHIPS.galaxy &&
    Object.hasOwn(CARTWHEEL_STORY_SHIPS.destinations, id)
      ? CARTWHEEL_STORY_SHIPS.destinations[id as keyof typeof CARTWHEEL_STORY_SHIPS.destinations]
      : undefined;
  if (!offset) {
    return null;
  }
  const hub = ensureDestination(context, content, CARTWHEEL_STORY_SHIPS.station, flight);
  const target = { x: hub.x + offset.x, y: hub.y + offset.y };
  context.generate(content, target, false, flight);
  const object: SpaceObject = { ...target, hp: 1, id, kind: "destination", radius: 30, role: id };
  context.canonicalObject(flight, object);
  flight.objects.push(object);
  context.clearDestinationLayout(content, flight, object);
  return object;
}

/** Whether a destination is held beside the hub, so it neither moves ahead nor has a guard. */
export function isHeld(id: string, flight: FlightState): boolean {
  return (
    flight.galaxy === CARTWHEEL_STORY_SHIPS.galaxy &&
    Object.hasOwn(CARTWHEEL_STORY_SHIPS.destinations, id)
  );
}

/** Reposition an undiscovered encounter only while its old location is outside the generated near field. */
export function placeDestinationAhead(
  context: DestinationPlacementContext,
  content: GameContent,
  id: string,
  flight: FlightState,
): SpaceObject {
  const existing = flight.objects.find((o) => o.id === id && o.kind === "destination");
  if (existing && isHeld(id, flight)) {
    return existing;
  }
  if (
    !existing ||
    worldDistance(flightWorldContext(flight), existing, flight.player) >
      content.tuning.chunkSize * 2.5
  ) {
    flight.objects = flight.objects.filter((o) => o !== existing);
    return ensureDestination(context, content, id, flight);
  }
  return existing;
}
