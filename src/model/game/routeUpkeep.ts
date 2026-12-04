/**
 * Route upkeep while Ada flies: placed destinations, their approach encounters, the Whirlpool
 * whale's debris and the authored route's legs, as functions of content, state and the flight.
 */
import { TARGET_MARKER_RANGE } from "../../data/ranges.ts";
import type { GameContent } from "../../data/types.ts";
import { ASTEROID_SHAPES } from "../asteroids.ts";
import { galaxyRoute } from "../campaignState.ts";
import {
  activateRouteEncounter,
  ensureDestination,
  ensureRouteEncounter,
  placeDestinationAhead,
  settleRouteEncounters,
  syncFlightRegion,
} from "../flight/index.ts";
import type { FlightState, GameState, Vec } from "../types.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";
import { chapterRuntime } from "./chapters.ts";
import { holodiskWaypoint } from "./whirlpoolHolodisk.ts";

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
        squared === 0
          ? 0
          : Math.max(0, Math.min(1, (offset.x * delta.x + offset.y * delta.y) / squared));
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
export function placePending(
  content: GameContent,
  state: GameState,
  f: FlightState,
  id: string,
): void {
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
