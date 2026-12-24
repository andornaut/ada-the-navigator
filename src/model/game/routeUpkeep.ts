import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

/**
 * Route upkeep while Ada flies: placed destinations, their approach encounters, the Whirlpool
 * whale's debris and the authored route's legs, as functions of content, state and the flight.
 */
import { TARGET_MARKER_RANGE } from "../../data/ranges.ts";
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
        TARGET_MARKER_RANGE ** 2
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
  const tuning = content.tuning.whaleDebris;
  for (let i = 0; i < tuning.count; i++) {
    const angle = (i * Math.PI * 2) / tuning.count;
    const asteroid = tuning.asteroids[i % tuning.asteroids.length]!;
    f.objects.push({
      asteroid,
      hp: tuning.hp,
      id: `whale-debris:${i}`,
      kind: "debris",
      radius: ASTEROID_SHAPES.get(asteroid)!.radius,
      x: whale.x + Math.cos(angle) * tuning.spacing,
      y: whale.y + Math.sin(angle) * tuning.spacing,
    });
  }
}

/** Places the first three galaxies' opening destination; a later chapter places its own at launch. */
export function placeOpener(content: GameContent, progress: GalaxyProgress, f: FlightState): void {
  const opener = chapterRuntime(f.galaxy) ? undefined : galaxyRoute(f.galaxy)[0];
  if (opener !== undefined) {
    activateRequiredRolePlan(content, progress, f, opener);
    ensureDestination(content, opener, f);
  }
}

/**
 * Places the galaxy's opening destination and the story step's required destination once Ada has
 * flown far enough, or once the step names it or Astra's lead shows it, keeps their approach
 * encounters, the hunting packs and the whale's debris, and replays a hub scene an earlier flight
 * cut short once Ada reaches the hub.
 */
export function advanceRequiredRoute(
  content: GameContent,
  revealedPlaces: (flight: FlightState) => readonly RevealedMapPlace[],
  state: GameState,
  previousFreshDistance: number,
  f: FlightState,
): void {
  const progress = state.progress[state.selectedGalaxy];
  const opener = galaxyRoute(f.galaxy)[0];
  if (
    opener !== undefined &&
    !progress.introduced &&
    (f.freshDistance >= content.tuning.introFreshDistance || progress.storyLead === opener)
  ) {
    placeOpener(content, progress, f);
    if (f.freshDistance > previousFreshDistance && !progress.known.includes(opener)) {
      if (state.flight) {
        placePending(content, state, state.flight, opener);
      }
    }
  }
  const id =
    progress.introduced && !progress.questComplete
      ? earlyRequiredDestination(f.galaxy, progress.stage)
      : undefined;
  if (
    id &&
    (f.freshDistance >=
      content.tuning.introFreshDistance + progress.stage * content.tuning.encounterFreshDistance ||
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
