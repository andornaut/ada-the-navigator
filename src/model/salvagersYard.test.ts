import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import { activateRequiredRoute, ensureDestination, syncFlightRegion } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { readRequiredPlan } from "./requiredEncounterPlans.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

// Sunflower's third objective, "Take the workshop's tool kit to the salvagers": the yard exists
// at its one saved site and stays findable through every lifecycle path into that step.

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function arrive(model: GameModel, id: string): void {
  const flight = model.state.flight!;
  const place = ensureDestination(CONTENT, id, flight);
  flight.player = { x: place.x, y: place.y };
  syncFlightRegion(CONTENT, flight);
  const encounter = activateRequiredRoute(CONTENT, id, flight);
  if (encounter.status === "created" || encounter.status === "existing") {
    hit(CONTENT, encounter.guard.enemy!.hp, null, encounter.guard, flight, []);
  }
  if (!model.state.progress[1].known.includes(id)) {
    model.state.progress[1].known.push(id);
  }
  flight.dangerFor = 0;
}

function talk(model: GameModel, id: string): void {
  arrive(model, id);
  model.interact();
  expect(model.state.dialogue).not.toBeNull();
  model.choose("continue");
}

/** Sunflower at the growers' hand-off, the food aboard and the yard not yet placed. */
function carryingFood(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  playOpening(model);
  model.state.dialogue = null;
  model.state.flight!.freshDistance = CONTENT.tuning.introFreshDistance;
  model.step(1 / 60, idle);
  talk(model, "growers");
  expect(model.state.progress[1]).toMatchObject({ questItem: "food", stage: 1 });
  return model;
}

function takeToolKit(model: GameModel): void {
  talk(model, "workshop");
  expect(model.state.progress[1]).toMatchObject({ questItem: "toolkit", stage: 2 });
  model.step(1 / 60, idle);
}

const yardOf = (flight: FlightState) =>
  flight.objects.find(({ id, kind }) => kind === "destination" && id === "salvagers");

function flyTo(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { ...point };
  flight.velocity = { x: 0, y: 0 };
  syncFlightRegion(CONTENT, flight);
  model.step(1 / 60, idle);
}

/** The yard stands at its saved site, on the map as the objective and marked from afar. */
function expectFindable(model: GameModel): void {
  const flight = model.state.flight!;
  const site = model.state.progress[1].requiredSites!.salvagers!;
  const yard = yardOf(flight);
  expect(yard).toMatchObject({ x: site.x, y: site.y });
  expect(model.map?.places.find(({ id }) => id === "salvagers")).toMatchObject({
    objective: true,
    symbol: "salvagers",
    travel: false,
    x: site.x,
    y: site.y,
  });
  flyTo(model, { x: site.x + 25000, y: site.y + 25000 });
  expect(yardOf(flight)).toMatchObject({ x: site.x, y: site.y });
  expect(model.targetMarkers(GAME_AREA).find(({ id }) => id === "salvagers")).toMatchObject({
    identified: true,
    symbol: "salvagers",
  });
  flyTo(model, { x: site.x + 300, y: site.y });
  const rocks = flight.objects.filter(
    (object) =>
      (object.kind === "rock" || object.kind === "debris") &&
      worldDistance(flightWorldContext(flight), object, site) <
        CONTENT.tuning.exclusionRadius + object.radius,
  );
  expect(rocks).toEqual([]);
}

describe("Sunflower's salvagers' yard through each lifecycle path", () => {
  it("places the yard at its saved site as soon as the tool kit is taken", () => {
    const model = carryingFood();
    const site = model.state.progress[1].requiredSites!.salvagers!;
    takeToolKit(model);
    expect(model.state.flight!.freshDistance).toBeLessThan(
      CONTENT.tuning.introFreshDistance + 2 * CONTENT.tuning.encounterFreshDistance,
    );
    expect(model.state.progress[1].requiredSites!.salvagers).toEqual(site);
    expectFindable(model);
  });

  it("keeps the yard through a save and Continue during the step", () => {
    const model = carryingFood();
    takeToolKit(model);
    const resumed = relaunch(CONTENT, model.save());
    resumed.step(1 / 60, idle);
    expectFindable(resumed);
  });

  it("places the yard again on a new flight after Earth and back", () => {
    const model = carryingFood();
    takeToolKit(model);
    const site = { ...model.state.progress[1].requiredSites!.salvagers! };
    model.returnHome();
    readStory(model);
    model.startGalaxy(1);
    playOpening(model);
    model.state.dialogue = null;
    const flight = model.state.flight!;
    expect(flight.freshDistance).toBe(0);
    model.step(1 / 60, idle);
    expect(model.state.progress[1].requiredSites!.salvagers).toEqual(site);
    expectFindable(model);
  });

  it("keeps the yard when its region streams out and back in", () => {
    const model = carryingFood();
    takeToolKit(model);
    const site = model.state.progress[1].requiredSites!.salvagers!;
    for (const offset of [60000, -45000, 90000]) {
      flyTo(model, { x: site.x + offset, y: site.y - offset });
    }
    expectFindable(model);
  });

  it("clears the yard's site when its chunks were generated before the step", () => {
    const model = carryingFood();
    const site = model.state.progress[1].requiredSites!.salvagers!;
    expect(yardOf(model.state.flight!)).toBeUndefined();
    flyTo(model, site);
    flyTo(model, { x: site.x + 4000, y: site.y });
    takeToolKit(model);
    expectFindable(model);
  });

  it("places the yard with its guard while capitals and ambient ships crowd the guard's spot", () => {
    const model = carryingFood();
    const flight = model.state.flight!;
    const site = model.state.progress[1].requiredSites!.salvagers!;
    talk(model, "workshop");
    // Capitals hold the reserved guard's neighbourhood beyond its local budget, and an ambient
    // fighter sits on its spot.
    const leader = readRequiredPlan(flight, "salvagers")!.leader;
    for (let index = 0; index < 3; index++) {
      const angle = (index * Math.PI * 2) / 3;
      const at = { x: leader.x + Math.cos(angle) * 400, y: leader.y + Math.sin(angle) * 400 };
      const enemy = createEnemy(
        enemyDefinition(1, "capital"),
        { archetype: "capital", id: `crowd:${index}`, packId: null, phase: 0 },
        at,
      );
      const radius = 40;
      flight.objects.push({ ...at, enemy, hp: enemy.hp, id: enemy.id, kind: "enemy", radius });
    }
    const spot = { x: leader.x + 10, y: leader.y };
    const fighter = createEnemy(
      enemyDefinition(1, "fighter"),
      { archetype: "fighter", id: "crowd:fighter", packId: "pack:crowd", phase: 0 },
      spot,
    );
    flight.objects.push({
      ...spot,
      enemy: fighter,
      hp: fighter.hp,
      id: fighter.id,
      kind: "enemy",
      persistent: false,
      radius: 40,
    });
    model.step(1 / 60, idle);
    expect(readRequiredPlan(flight, "salvagers")).toBeNull();
    expect(yardOf(flight)).toMatchObject({ x: site.x, y: site.y });
    expect(flight.objects.some(({ id }) => id === "route:salvagers")).toBe(true);
    expect(flight.objects.some(({ id }) => id === fighter.id)).toBe(false);
    expectFindable(model);
  });
});
