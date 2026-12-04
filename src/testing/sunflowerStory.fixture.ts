import { CONTENT } from "../data/content.ts";
import { hit } from "../model/flight/hitResolution.ts";
import {
  activateRequiredRoute,
  ensureDestination,
  routeGuardPlanResult,
  syncFlightRegion,
} from "../model/flight/index.ts";
import type { GameModel } from "../model/game/gameModel.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

/**
 * Test support: Ada beside Sunflower's place `id`, its required guard defeated, at rest with no
 * card open. Returns the place.
 */
export function besideSunflowerPlace(model: GameModel, id: string) {
  const flight = model.state.flight!;
  ensureDestination(CONTENT, id, flight);
  const target = flight.objects.find((object) => object.id === id)!;
  flight.player = { x: target.x, y: target.y + 130 };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  if (flight.requiredPlans?.[id] || routeGuardPlanResult(flight, id).status !== "unknown") {
    const encounter = activateRequiredRoute(CONTENT, id, flight);
    if (encounter.status === "created" || encounter.status === "existing") {
      hit(CONTENT, encounter.guard.enemy!.hp, null, encounter.guard, flight, []);
    }
  }
  flight.dangerFor = 0;
  model.state.dialogue = null;
  return target;
}

/** Test support: presses Use beside Sunflower's place `id` (besideSunflowerPlace). */
export function useAtSunflowerPlace(model: GameModel, id: string): void {
  besideSunflowerPlace(model, id);
  model.step(0.01, { ...idle, use: true });
}

/** Test support: takes each open card's Continue until none is open. */
export function readCards(model: GameModel): void {
  for (let card = 0; card < 8 && model.state.dialogue; card++) {
    model.choose("continue");
  }
}

/**
 * Test support: plays Sunflower's story from its first flight through the holodisk moment, so
 * its chapter is complete with Ada beside the workshop in flight.
 */
export function completeSunflowerChapter(model: GameModel): void {
  for (const id of ["growers", "workshop", "salvagers", "workshop", "workshop"]) {
    useAtSunflowerPlace(model, id);
    readCards(model);
  }
  for (let page = 0; page < 12 && model.screen === "story"; page++) {
    model.storyNext();
  }
}
