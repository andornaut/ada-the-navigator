import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import { awaitStoryCall } from "../testing/storyCalls.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { spawnChapterEnemy } from "./flight/index.ts";
import { flightSpawnRules } from "./flight/placement.ts";
import { GameModel } from "./game/gameModel.ts";
import type { SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const WARNING = "warning:rogueDrones";

/** Phantom with its flagship surrendered: the talks still to end, or ended in an earlier save. */
function surrendered(finished = false): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const progress = model.state.progress[6];
  Object.assign(progress, {
    holodisk: true,
    introduced: true,
    opened: true,
    questComplete: true,
  });
  progress.phantom = {
    broken: [...PHANTOM_DESTINATIONS],
    flagshipKnown: true,
    freed: [...PHANTOM_DESTINATIONS],
    ...(finished ? { aftermathComplete: true } : { surrenderAftermathDue: true }),
  };
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 3, 4, 5, 2, 6] });
  launch(model, 6);
  return model;
}
/** Starts a flight in `galaxy`, by way of Earth when Ada is already flying. */
function launch(model: GameModel, galaxy: GalaxyNumber): void {
  const flown = model.state.flight;
  if (flown) {
    flown.objects = flown.objects.filter(({ kind }) => kind !== "enemy");
    flown.dangerFor = 0;
    model.state.dialogue = null;
    model.returnHome();
    readStory(model);
  }
  model.startGalaxy(galaxy);
  expect(model.state.flight).not.toBe(flown);
  expect(model.state.flight?.galaxy).toBe(galaxy);
  endArrivalGrace(model.state.flight!);
}
const flagship = (model: GameModel): SpaceObject | null | undefined =>
  model.state.flight!.objects.find(({ id }) => id === PHANTOM_FLAGSHIP) ??
  model.state.flight!.world.notables[PHANTOM_FLAGSHIP];

/** Puts Ada beside the flagship she has just beaten, with nothing else near. */
function besideFlagship(model: GameModel): void {
  const flight = model.state.flight!;
  const phantom = flight.phantom!;
  const { waypoint } = phantom;
  delete flight.world.notables[PHANTOM_FLAGSHIP];
  const ship = spawnChapterEnemy(CONTENT, "capital", PHANTOM_FLAGSHIP, waypoint, flight)!;
  Object.assign(ship.enemy!, { disabled: true, hp: 8, surrendered: true });
  ship.hp = 8;
  phantom.enemyIds = [PHANTOM_FLAGSHIP];
  flight.player = { x: waypoint.x - 300, y: waypoint.y };
  flight.velocity = { x: 0, y: 0 };
  model.step(0.01, idle);
  flight.objects = flight.objects.filter(
    ({ id, kind }) => kind !== "enemy" || id === PHANTOM_FLAGSHIP,
  );
}
function openTalk(model: GameModel): void {
  model.state.dialogue = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "phantom.aftermath",
    text: "",
    title: "",
  };
}
function fly(model: GameModel, seconds: number, each: () => void = () => {}): void {
  for (let time = 0; time < seconds; time += 0.05) {
    model.state.flight!.shield = model.shieldMax;
    model.step(0.05, idle);
    each();
  }
}
/** No object, waypoint, marker, map entry or boss meter names the flagship. */
function expectNoFlagship(model: GameModel): void {
  expect(flagship(model) ?? null).toBeNull();
  expect(model.bossHud()).toBeNull();
  const shown = JSON.stringify([model.map, model.targetMarkers(GAME_AREA)]);
  expect(shown).not.toContain(PHANTOM_FLAGSHIP);
}
function addDrone(
  model: GameModel,
  id: string,
  at: Vec,
  archetype: "fighter" | "swarm" = "fighter",
): SpaceObject {
  const enemy = createEnemy(enemyCatalog[archetype], { archetype, id, packId: null, phase: 0 }, at);
  enemy.engaged = true;
  const drone = { ...at, enemy, hp: enemy.hp, id, kind: "enemy", radius: 30 } as SpaceObject;
  model.state.flight!.objects.push(drone);
  return drone;
}

describe("Archie's departure", () => {
  it.each(["continue", "close"] as const)("flies off after the talk ends by %s", (exit) => {
    const model = surrendered();
    besideFlagship(model);
    expect(flagship(model)).toBeTruthy();
    openTalk(model);
    if (exit === "close") {
      model.closeInteraction();
    } else {
      model.converse("continue");
      // The optional topics may stay open; closing them starts the departure.
      model.closeInteraction();
    }
    expect(model.state.dialogue).toBeNull();
    expect(model.state.progress[6].phantom).toMatchObject({ aftermathComplete: true });
    expect(model.state.progress[6].phantom).not.toHaveProperty("surrenderAftermathDue");
    const start = { ...flagship(model)! };
    model.step(0.05, idle);
    model.step(0.05, idle);
    const leaving = flagship(model)!;
    expect(Math.hypot(leaving.x - start.x, leaving.y - start.y)).toBeGreaterThan(0);
    expectNoFlagship(relaunch(CONTENT, model.save()));
    fly(model, 12);
    expectNoFlagship(model);
    expectNoFlagship(relaunch(CONTENT, model.save()));
    launch(model, 6);
    expectNoFlagship(model);
  });

  it("resumes an unfinished talk with the flagship still there", () => {
    const model = surrendered();
    besideFlagship(model);
    openTalk(model);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.dialogue?.context).toBe("phantom.aftermath");
    expect(flagship(resumed)).toBeTruthy();
    resumed.closeInteraction();
    fly(resumed, 12);
    expectNoFlagship(resumed);
  });

  it("keeps an unfinished talk of a save that recorded it only in its dialogue", () => {
    const model = surrendered();
    besideFlagship(model);
    openTalk(model);
    delete model.state.progress[6].phantom!.surrenderAftermathDue;
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.dialogue?.context).toBe("phantom.aftermath");
    expect(flagship(resumed)).toBeTruthy();
    expect(resumed.state.progress[6].phantom!.surrenderAftermathDue).toBe(true);
  });

  it("offers the surrender call again on a later flight until the talk ends", () => {
    const model = surrendered();
    launch(model, 6);
    expect(awaitStoryCall(model)).toBe("call:flagshipSurrender");
  });

  it("removes the hulk from a save that already finished the talk", () => {
    const model = surrendered();
    besideFlagship(model);
    const old = model.saveDocument();
    old.progress[6].phantom!.aftermathComplete = true;
    delete old.progress[6].phantom!.surrenderAftermathDue;
    expect(old.flight!.phantom!.phase).toBe("salvaged");
    expect(old.flight!.objects.some(({ id }) => id === PHANTOM_FLAGSHIP)).toBe(true);
    const resumed = relaunch(CONTENT, JSON.stringify(old));
    expect(resumed.state.flight!.phantom!.phase).toBe("departed");
    expect(resumed.state.progress[6]).toEqual(old.progress[6]);
    expectNoFlagship(resumed);
    expectNoFlagship(surrendered(true));
  });
});

describe("Phantom's drones", () => {
  it("leave the battle without firing at the surrender", () => {
    const model = surrendered();
    besideFlagship(model);
    const flight = model.state.flight!;
    const { x, y } = flight.player;
    addDrone(model, "phantom:wave:3:0:0", { x: x + 250, y: y + 100 });
    addDrone(model, "stray", { x: x + 200, y: y - 150 }, "swarm");
    flight.phantom!.enemyIds.push("phantom:wave:3:0:0");
    // No call holds the flight while the drones leave.
    fly(model, 8, () => {
      model.state.dialogue = null;
      expect(flight.shots.some(({ enemy }) => enemy)).toBe(false);
    });
    expect(flight.objects.some(({ id }) => id === "stray" || id.startsWith("phantom:wave"))).toBe(
      false,
    );
    expect(flagship(model)).toBeTruthy();
  });

  it("come as ambient encounters again only once the talk ends", () => {
    const model = surrendered();
    const flight = model.state.flight!;
    const enemies = () => flightSpawnRules(flight).bands.flatMap((band) => band.enemies);
    expect(enemies()).toEqual([]);
    openTalk(model);
    model.closeInteraction();
    expect(enemies().length).toBeGreaterThan(0);
    const drone = addDrone(model, "ambient", { x: flight.player.x + 250, y: flight.player.y });
    fly(model, 1);
    expect(drone.enemy!.engaged).toBe(true);
    expect(model.state.progress[6].phantom!.broken).toEqual([...PHANTOM_DESTINATIONS]);
  });
});

describe("Astra's rogue drones warning", () => {
  /** Whether the warning plays in the flight's next half minute: a due one plays within ten seconds. */
  function warned(model: GameModel): boolean {
    const flight = model.state.flight!;
    for (let second = 0; second < 30; second++) {
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      flight.shots = [];
      flight.shield = model.shieldMax;
      flight.dangerFor = 0;
      model.step(1, idle);
      model.state.dialogue = null;
      model.dismissNotice();
      if (model.conversation?.key.startsWith(WARNING)) {
        return true;
      }
      if (model.conversation) {
        closeConversation(model);
      }
    }
    return false;
  }

  it.each([1, 6] as const)("plays once on the next flight, in galaxy %i", (galaxy) => {
    const model = surrendered();
    besideFlagship(model);
    openTalk(model);
    model.closeInteraction();
    const resumed = relaunch(CONTENT, model.save());
    expect(warned(resumed)).toBe(false);
    launch(resumed, galaxy);
    expect(warned(resumed)).toBe(true);
    closeConversation(resumed);
    launch(resumed, galaxy);
    expect(warned(resumed)).toBe(false);
  });

  it("plays for a save that finished the chapter earlier, and not before the talk ends", () => {
    expect(warned(surrendered(true))).toBe(true);
    const pending = surrendered();
    launch(pending, 1);
    expect(warned(pending)).toBe(false);
  });
});
