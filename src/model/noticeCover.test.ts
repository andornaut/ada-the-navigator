import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { hit } from "./flight/hitResolution.ts";
import {
  activateRequiredRoute,
  ensureDestination,
  routeGuardPlanResult,
  syncFlightRegion,
} from "./flight/index.ts";
import { GameModel } from "./game.ts";
import { collectWeapon } from "./weapons.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

/** Sunflower with Ada beside `id`, its required guard defeated, and Use pressed there. */
function useAt(model: GameModel, id: string): void {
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
  model.step(0.01, { ...idle, use: true });
}

/** Takes each card's Continue until no card is open. */
function readCards(model: GameModel): void {
  for (let card = 0; card < 8 && model.state.dialogue; card++) {
    model.choose("continue");
  }
}

describe("game notices under cards and story moments", () => {
  it("hold Sunflower's chapter notice hidden through the holodisk moment, then show it", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    model.state.dialogue = null;
    for (const id of ["growers", "workshop", "salvagers", "workshop"]) {
      useAt(model, id);
      readCards(model);
    }
    expect(model.state.progress[1].questComplete).toBe(true);
    useAt(model, "workshop");
    const card = (): GameModel["state"]["dialogue"] => model.state.dialogue;
    expect(card()?.context).toBe("holodiskHandover");
    readCards(model);
    expect(model.state.notice).toBe(CONTENT.labels.chapterComplete);
    expect(model.screen).toBe("story");
    expect(model.noticeOpacity).toBe(0);
    for (let page = 0; page < 12 && model.screen === "story"; page++) {
      model.step(0.05, idle);
      expect(model.noticeOpacity).toBe(0);
      model.storyNext();
    }
    expect(model.screen).toBe("space");
    expect(model.state.dialogue).toBeNull();
    // The held clock starts only now: the notice shows at full opacity for its whole hold.
    expect(model.noticeOpacity).toBe(1);
    model.step(0.05, idle);
    expect(model.state.notice).toBe(CONTENT.labels.chapterComplete);
    expect(model.noticeOpacity).toBe(1);
  });

  /** Sunflower's first flight after the prologue, with nothing near that could start a fight. */
  function flying(): GameModel {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.state.achievements.unlocked.push("newNavigator");
    model.startGalaxy(1);
    playOpening(model);
    model.state.dialogue = null;
    const flight = model.state.flight!;
    for (const object of flight.objects.filter(({ kind }) => kind === "enemy")) {
      flight.world.notables[object.id] = null;
    }
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.dangerFor = 0;
    return model;
  }
  function cover(model: GameModel, surface: "dialogue" | "docked"): void {
    if (surface === "dialogue") {
      model.state.dialogue = { choices: [], context: "test", text: "Covered", title: "Ada" };
    } else {
      model.state.docked = "growers";
    }
  }

  it.each(["dialogue", "docked"] as const)(
    "hide a notice under a %s and keep its time",
    (surface) => {
      const model = flying();
      const flight = model.state.flight!;
      collectWeapon("rapidMissile", flight);
      flight.ammo.rapidMissile = 1;
      model.step(0.05, { ...idle, aim: { x: 0, y: -1 }, fire: true });
      expect(model.state.notice).toBe(CONTENT.labels.outOfAmmo);
      expect(model.noticeOpacity).toBe(1);
      cover(model, surface);
      expect(model.noticeOpacity).toBe(0);
      for (let i = 0; i < 200; i++) {
        model.step(0.05, idle);
      }
      model.state.dialogue = null;
      model.state.docked = null;
      expect(model.state.notice).toBe(CONTENT.labels.outOfAmmo);
      expect(model.noticeOpacity).toBe(1);
    },
  );

  it.each(["dialogue", "docked"] as const)("show a press refusal over a %s", (surface) => {
    const model = flying();
    const flight = model.state.flight!;
    flight.dangerFor = 3;
    model.returnHome();
    flight.dangerFor = 0;
    expect(model.state.notice).toBe(CONTENT.labels.travelUnavailable);
    cover(model, surface);
    expect(model.noticeOpacity).toBe(1);
  });
});
