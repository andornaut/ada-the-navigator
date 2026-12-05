import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { questReward } from "../data/questRewards.ts";
import type { GameContent } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { hit } from "./flight/hitResolution.ts";
import { activateRequiredRoute, ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldRecordObjectRemoval } from "./geography.ts";
import { stationKeeperPersonalName } from "./keepers.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

/** Clears the actual required guard so the fixture can reach the story choice. */
function defeatStoryGuard(content: GameContent, flight: FlightState, id: string): void {
  const encounter = activateRequiredRoute(content, id, flight);
  if (encounter.status === "resolved") {
    return;
  }
  if (encounter.status !== "created" && encounter.status !== "existing") {
    throw new Error(`Expected the saved required guard for ${id}, got ${encounter.status}`);
  }
  const guard = encounter.guard;
  if (guard.routeId !== id || guard.enemy?.archetype !== "frigate") {
    throw new Error(`Expected the actual required frigate for ${id}`);
  }
  hit(content, guard.hp, null, guard, flight, []);
  worldRecordObjectRemoval(flightWorldContext(flight), content, guard, flight);
  flight.objects = flight.objects.filter((object) => object !== guard);
}

function offer() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  model.startGalaxy(1);
  Object.assign(model.state.progress[1], {
    holodisk: true,
    introduced: true,
    known: ["growers"],
    questComplete: true,
    resolved: true,
    stage: 4,
  });
  const flight = model.state.flight!;
  flight.objects = [];
  const place = ensureDestination(CONTENT, "growers", flight);
  flight.player = { x: place.x, y: place.y };
  model.state.progress[1].stations = [
    worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, place).find(
      (site) => Math.hypot(site.x - place.x, site.y - place.y) >= 3000,
    )!.id,
  ];
  defeatStoryGuard(CONTENT, flight, "growers");
  model.interact();
  expect(model.state.dialogue).not.toBeNull();
  expect(model.state.dialogue?.choices.map(({ id }) => id)).toEqual(["take", "skip"]);
  return model;
}

describe("Use card suspension", () => {
  it("Close and repeated Use preserve the exact pending question without choosing or repeating its outcome", () => {
    const model = offer();
    const panel = model.state.dialogue;
    const before = structuredClone(model.state.economy);
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    model.closeInteraction();
    expect(model.state.dialogue).toBeNull();
    expect(model.contextAction).toBe("use");
    expect(model.state.tasks[1]).toBeUndefined();
    model.interact();
    expect(model.state.dialogue).toBe(panel);
    expect(model.state.economy).toEqual(before);
    expect(model.state.dialogue).not.toBeNull();
    model.choose("unknown");
    expect(model.state.dialogue).toBe(panel);
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    expect(model.state.tasks[1]).toMatchObject({ kind: "activity", place: "growers" });
  });

  it("saves a suspended question and reopens it after Continue without inferring an answer", () => {
    const model = offer();
    const panel = structuredClone(model.state.dialogue);
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    const save = model.save();
    expect(restoreSave(save)).not.toBeNull();
    const loaded = relaunch(CONTENT, save);
    expect(loaded.state.tasks[1]).toBeUndefined();
    loaded.interact();
    expect(loaded.state.dialogue).toEqual(panel);
    expect(loaded.state.dialogue).not.toBeNull();
    loaded.choose("skip");
    expect(loaded.state.tasks[1]).toBeUndefined();
  });

  it("refuses a disabled decision and reopens before a competing departure", () => {
    const model = offer();
    const panel = model.state.dialogue!;
    panel.choices[0]!.refused = true;
    expect(model.state.dialogue).not.toBeNull();
    model.choose("take");
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    expect(model.openGalaxyMap()).toBe(false);
    expect(model.state.dialogue).toBe(panel);
    expect(model.galaxyMapOpen).toBe(false);
  });

  it("Deposit opens Astra's card and Close/reopen never credits the same ore twice", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2, 3];
    model.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, model);
    completeCartwheelHubIntroductionFixture(model);
    const flight = model.state.flight!;
    flight.objects = [];
    const hub = ensureDestination(CONTENT, "hub", flight);
    flight.player = { x: hub.x, y: hub.y };
    flight.cargo = 5;
    model.interact();
    expect(model.state.dialogue).toMatchObject({ context: "deposit", title: "Astra" });
    const deposited = model.state.progress[2].deposited;
    const balance = model.state.economy.stardust;
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    model.interact();
    expect(model.state.progress[2].deposited).toBe(deposited);
    expect(model.state.economy.stardust).toBe(balance);
    expect(flight.cargo).toBe(0);
    expect(model.state.dialogue).not.toBeNull();
    model.choose("continue");
    expect(model.state.dialogue).toBeNull();
  });
});

describe("mechanical outcome retention", () => {
  it("credits one delivery while Close and Use reopen the original outcome card", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const [issuer, target] = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, {
      x: 0,
      y: 0,
    });
    flight.objects = [];
    ensureStation(CONTENT, target!.id, flight);
    flight.player = { x: target!.x, y: target!.y };
    model.state.progress[1].stations = [issuer!.id, target!.id];
    const reward = 17;
    model.state.tasks[1] = {
      carrying: true,
      id: "delivery-fixture",
      item: "seeds",
      kind: "job",
      reward,
      station: issuer!.id,
      target: { id: target!.id, x: target!.x, y: target!.y },
      type: "delivery",
    };
    expect(model.useTarget).toEqual({ action: "deliver", id: target!.id });
    const before = model.state.economy.stardust;
    model.interact();
    const panel = model.state.dialogue;
    const keeperName = stationKeeperPersonalName(1, issuer!.id);
    expect(panel).toMatchObject({
      context: "deliver",
      presentation: {
        category: "job",
        speaker: { displayName: keeperName, portraitName: expect.any(String) },
      },
      title: keeperName,
    });
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBe(before + questReward(reward));
    model.closeInteraction();
    expect(model.state.dialogue).toBeNull();
    model.interact();
    expect(model.state.dialogue).toBe(panel);
    expect(model.state.economy.stardust).toBe(before + questReward(reward));
    expect(model.state.tasks[1]).toBeUndefined();
    model.choose("continue");
    model.interact();
    expect(model.state.docked).toBe(target!.id);
    expect(model.state.economy.stardust).toBe(before + questReward(reward));
  });

  it("drops a closed pending choice on an emergency return without answering it", () => {
    const model = offer();
    expect(model.state.dialogue).not.toBeNull();
    model.closeInteraction();
    const flight = model.state.flight!;
    flight.objects = [];
    flight.shield = 1;
    endArrivalGrace(flight);
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: `hit:${flight.nextId++}`,
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(model.state.mode).toBe("home");
    const saved = model.save();
    expect(JSON.parse(saved).pendingInteraction).toBeUndefined();
    const loaded = relaunch(CONTENT, saved);
    loaded.startGalaxy(1);
    expect(loaded.state.mode).toBe("space");
    expect(loaded.state.dialogue).toBeNull();
    expect(loaded.state.tasks[1]).toBeUndefined();
  });
});
