import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

/**
 * Route upkeep while Ada flies: placed destinations, their approach encounters, the Whirlpool
 * whale's debris and the authored route's legs, as functions of content, state and the flight.
 */
import { FIRST_STORY_PLACES } from "../../data/firstStoryPlace.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { ASTEROID_SHAPES } from "../asteroids.ts";
import { earlyRequiredDestination, galaxyRoute } from "../campaignState.ts";
import {
  activateRequiredRolePlan,
  activateRouteEncounter,
  ensureDestination,
  ensureHuntingPacks,
  ensureRouteEncounter,
  placeDestinationAhead,
  settleRouteEncounters,
  syncFlightRegion,
} from "../flight/index.ts";
import { sunflowerApproachWaypoint } from "../indicators.ts";
import type { RevealedMapPlace } from "../map.ts";
import type { FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "../world/index.ts";
import { chapterRuntime } from "./chapters.ts";
import { holodiskWaypoint } from "./whirlpoolHolodisk.ts";

/** How far from the authored route's legs a point still lies on the way. */
const ROUTE_ENVELOPE_RADIUS = 3000;

/** Advances the optional fly-by at normal approach range, without stopping or using the outpost. */
export function passSunflowerWaypoint(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): boolean {
  const waypoint = sunflowerApproachWaypoint(progress);
  if (flight.galaxy !== 1 || !waypoint) {
    return false;
  }
  const point =
    flight.objects.find((object) => object.kind === "destination" && object.id === waypoint) ??
    flight.world.notables[waypoint] ??
    progress.requiredSites?.[waypoint];
  if (
    !point ||
    worldDistance(flightWorldContext(flight), flight.player, point) > content.tuning.approachRadius
  ) {
    return false;
  }
  delete progress.sunflowerViaGrowers;
  return true;
}

/**
 * The authored route's placed legs from flight entry, projected in the ship's chart.
 */
export function explorationRoute(state: GameState, flight: FlightState): (point: Vec) => boolean {
  const world = flightWorldContext(flight);
  const progress = state.progress[state.selectedGalaxy];
  const legs: { from: Vec; delta: Vec; squared: number }[] = [];
  let from = { x: 0, y: 0 };
  for (const id of galaxyRoute(flight.galaxy)) {
    const to =
      flight.objects.find((object) => object.kind === "destination" && object.id === id) ??
      flight.world.notables[id] ??
      progress.requiredSites?.[id];
    if (!to) {
      continue;
    }
    const delta = worldDelta(world, from, to);
    legs.push({ delta, from, squared: delta.x ** 2 + delta.y ** 2 });
    from = to;
  }
  return (point) =>
    legs.some(({ delta, from, squared }) => {
      const offset = worldDelta(world, from, point);
      const projection =
        squared === 0 ? 0 : clamp01((offset.x * delta.x + offset.y * delta.y) / squared);
      return (
        (offset.x - delta.x * projection) ** 2 + (offset.y - delta.y * projection) ** 2 <=
        ROUTE_ENVELOPE_RADIUS ** 2
      );
    });
}

/** Keeps a route encounter at each placed destination Ada has not yet found. */
export function ensureRequiredApproaches(
  content: GameContent,
  state: GameState,
  f: FlightState,
): void {
  const progress = state.progress[state.selectedGalaxy];
  if (chapterRuntime(f.galaxy) || (progress.questComplete && !holodiskWaypoint(state))) {
    return;
  }
  for (const object of [...f.objects]) {
    if (
      object.kind === "destination" &&
      !(f.galaxy === 3 && object.id === "holodisk") &&
      !progress.known.includes(object.id)
    ) {
      ensureRouteEncounter(content, object.id, f);
    }
  }
}

/** Places destination `id` ahead of Ada, moving its guards and debris with it. */
function placePending(content: GameContent, state: GameState, f: FlightState, id: string): void {
  const progress = state.progress[state.selectedGalaxy];
  if ((f.galaxy === 1 || f.galaxy === 2 || f.galaxy === 3) && progress.requiredSites?.[id]) {
    ensureDestination(content, id, f);
    return;
  }
  activateRouteEncounter(content, id, f);
  const old = f.objects.find((o) => o.id === id);
  const before = old ? { x: old.x, y: old.y } : null;
  const debris = id === "whale" ? f.objects.filter((o) => o.id.startsWith("whale-debris:")) : [];
  const destination = placeDestinationAhead(content, id, f);
  if (before) {
    for (const guard of f.objects.filter(
      (object) => object.routeId === id || object.id.startsWith(`hunt:${id}:`),
    )) {
      const dx = destination.x - before.x;
      const dy = destination.y - before.y;
      guard.x += dx;
      guard.y += dy;
      if (guard.enemy) {
        guard.enemy.position.x += dx;
        guard.enemy.position.y += dy;
        guard.enemy.home.x += dx;
        guard.enemy.home.y += dy;
      }
    }
    for (const object of debris) {
      object.x += destination.x - before.x;
      object.y += destination.y - before.y;
      if (!f.objects.includes(object)) {
        f.objects.push(object);
      }
    }
    if (destination.x !== before.x || destination.y !== before.y) {
      settleRouteEncounters(content, f);
    }
  }
  syncFlightRegion(content, f);
}

/** Rings the Whirlpool whale with its debris until stage 2. */
export function ensureWhaleDebris(content: GameContent, state: GameState, f: FlightState): void {
  if (f.galaxy !== 3 || state.progress[state.selectedGalaxy].stage >= 2) {
    return;
  }
  const whale = f.objects.find((o) => o.id === "whale");
  if (!whale || f.objects.some((o) => o.id.startsWith("whale-debris:"))) {
    return;
  }
  content.tuning.whaleDebris.forEach(({ angle, asteroid, distance, frame, hp }, index) => {
    f.objects.push({
      asteroid,
      hp,
      id: `whale-debris:${index}`,
      kind: "debris",
      radius: ASTEROID_SHAPES.get(asteroid)!.radius,
      stillFrame: frame,
      x: whale.x + Math.cos(angle) * distance,
      y: whale.y + Math.sin(angle) * distance,
    });
  });
}

/** Places the first three galaxies' opening destination on the site its launch planned. */
function placeOpener(content: GameContent, progress: GalaxyProgress, f: FlightState): void {
  const opener = FIRST_STORY_PLACES[f.galaxy];
  if (opener !== undefined && progress.requiredSites?.[opener]) {
    activateRequiredRolePlan(content, progress, f, opener);
    ensureDestination(content, opener, f);
  }
}

/**
 * Places the galaxy's opening destination, and the story step's required destination once Ada has
 * flown far enough or the step names it, keeps their approach encounters, the hunting packs and
 * the whale's debris, and replays a hub scene an earlier flight cut short once Ada reaches the
 * hub.
 */
export function advanceRequiredRoute(
  content: GameContent,
  revealedPlaces: (flight: FlightState) => readonly RevealedMapPlace[],
  state: GameState,
  previousFreshDistance: number,
  f: FlightState,
): void {
  const progress = state.progress[state.selectedGalaxy];
  if (!progress.introduced) {
    placeOpener(content, progress, f);
  }
  const id =
    progress.introduced && !progress.questComplete
      ? earlyRequiredDestination(f.galaxy, progress.stage)
      : undefined;
  if (
    id &&
    (f.freshDistance >=
      content.tuning.introFreshDistance + progress.stage * content.tuning.encounterFreshDistance ||
      // A place Ada has seen stays where she saw it on every later flight.
      progress.markerKnowledge?.[id] !== undefined ||
      // Mica waits by the hub from the second ore goal on, whichever flight met it.
      (id === "miner" && progress.deposited >= content.tuning.miningMilestones[1]) ||
      // A step that names its destination places it at once, where the Map shows it.
      revealedPlaces(f).some((place) => place.id === id))
  ) {
    activateRequiredRolePlan(content, progress, f, id);
    ensureDestination(content, id, f);
    if (f.freshDistance > previousFreshDistance && !progress.known.includes(id)) {
      if (state.flight) {
        placePending(content, state, state.flight, id);
      }
    }
  }
  if (state.flight) {
    ensureRequiredApproaches(content, state, state.flight);
  }
  ensureHuntingPacks(content, f);
  if (state.flight) {
    ensureWhaleDebris(content, state, state.flight);
  }
  // A scene cut short by an earlier flight's end replays once Ada reaches the hub.
  const replay = progress.replayScene;
  const hub = replay && f.objects.find((o) => o.kind === "destination" && o.id === "hub");
  if (
    replay &&
    hub &&
    !f.storyScene?.lineDue &&
    Math.hypot(hub.x - f.player.x, hub.y - f.player.y) <= content.tuning.approachRadius
  ) {
    f.storyScene = { at: f.time, id: replay, lineDue: true };
    delete progress.replayScene;
  }
}
