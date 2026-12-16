import { describe, expect, it } from "vitest";

import { SUPPLY_ITEMS } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { questRoute } from "../ui/quests/questsScreen.ts";
import { ensureDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { fill } from "./shop.ts";
import type { HeldJob } from "./types.ts";

function modelAt(galaxy: 1 | 2) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  model.startGalaxy(galaxy);
  const progress = model.state.progress[galaxy];
  progress.introduced = true;
  progress.stage = 1;
  model.state.flight!.objects = [];
  return model;
}

describe("GameModel map quest detail integration", () => {
  it("uses actual story cargo and locates the step's endpoint before it is discovered", () => {
    const model = modelAt(1);
    const progress = model.state.progress[1];
    progress.questItem = "food";
    progress.known = ["growers"];
    const flight = model.state.flight!;
    ensureDestination(CONTENT, "growers", flight);
    ensureDestination(CONTENT, "workshop", flight);
    const before = structuredClone(model.state);
    const story = model.quests.find(({ galaxy, line }) => galaxy === 1 && line.kind === "story")!;
    const delivering = model.map!.quests.find((quest) => quest.kind === "story")!;
    expect(delivering).toMatchObject({ destination: "workshop", source: "growers" });
    expect(model.map!.places.find(({ id }) => id === "workshop")?.questLinks).toEqual([
      { id: story.id, label: story.line.text },
    ]);
    expect(model.state).toEqual(before);
    expect(progress.known).not.toContain("workshop");
    progress.questItem = null;
    const collecting = model.map!.quests.find((quest) => quest.kind === "story")!;
    expect(collecting).not.toEqual(delivering);
    expect(collecting).toMatchObject({
      nextStep: fill(CONTENT.labels.questCollect!, { item: "the food" }),
    });
  });

  it("reads carried job data and the accepted reward without changing the task", () => {
    const model = modelAt(1);
    const task: HeldJob = {
      carrying: false,
      id: "accepted-delivery",
      item: "toolbox",
      kind: "job",
      reward: 73,
      rewardIsFinal: true,
      station: "growers",
      target: { id: "workshop", x: 1000, y: 0 },
      type: "delivery",
    };
    model.state.tasks[1] = task;
    model.state.progress[1].known = ["growers"];
    const before = structuredClone(task);
    expect(model.map!.quests.find((quest) => quest.kind === "job")).toMatchObject({
      destination: null,
      nextStep: fill(CONTENT.labels.questCollect!, { item: task.item }),
      reward: fill(CONTENT.labels.jobReward!, { amount: task.reward }),
    });
    expect(task).toEqual(before);
    task.carrying = true;
    task.reward += 1;
    model.state.progress[1].known.push(task.target.id);
    expect(model.map!.quests.find((quest) => quest.kind === "job")).toMatchObject({
      destination: task.target.id,
      nextStep: fill(CONTENT.labels.questDeliver!, { item: task.item }),
      reward: fill(CONTENT.labels.jobReward!, { amount: task.reward }),
    });
  });

  it("names an unmapped delivery destination by its canonical name while its To endpoint stays unlocated", () => {
    const model = modelAt(1);
    model.state.tasks[1] = {
      carrying: false,
      id: "unmapped-delivery",
      item: "a crate of seedling trays",
      kind: "job",
      reward: 50,
      rewardIsFinal: true,
      station: "growers",
      target: { id: "workshop", x: 1000, y: 0 },
      type: "delivery",
    };
    model.state.progress[1].known = ["growers"];
    const entry = model.quests.find(({ line }) => line.kind === "job")!;
    expect(entry.line.text).toBe("Deliver a crate of seedling trays to The Workshop");
    expect(entry.line.description).toBe("Take a crate of seedling trays to The Workshop.");
    expect(entry.line.objectives?.map(({ label }) => label)).toEqual([
      "Collect a crate of seedling trays",
      "Deliver a crate of seedling trays",
    ]);
    const [from, to] = questRoute(entry, model.map!.places);
    expect(from?.location).toMatchObject({ id: "growers", label: "Growers' Outpost" });
    expect(to).toEqual({ kind: "target", location: null, place: null });
    expect(CONTENT.labels.questExplore).toBe("Explore to locate");
  });

  it("names an unmapped supply source and destination in generated copy while endpoints stay unlocated", () => {
    const model = modelAt(1);
    model.state.tasks[1] = {
      carrying: true,
      id: "supplyRun",
      kind: "activity",
      place: "workshop",
      reward: 50,
      rewardIsFinal: true,
      target: { id: "station:receiver", x: 6000, y: 7000 },
    };
    model.state.progress[1].known = [];
    model.state.progress[1].stations = [];
    const entry = model.quests.find(({ line }) => line.kind === "job")!;
    expect(entry.line.text).toBe(`Carry ${SUPPLY_ITEMS.workshop} to the station`);
    expect(entry.line.description).toBe(
      `Carry ${SUPPLY_ITEMS.workshop} from The Workshop to the station.`,
    );
    expect(questRoute(entry, model.map!.places)).toEqual([
      { kind: "source", location: null, place: null },
      { kind: "target", location: null, place: null },
    ]);
  });

  it("names Cartwheel's hub on the map and in the linked quest and uses the same name in a delivery title", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    model.state.progress[2].opened = true;
    model.startGalaxy(2);
    const hub = visitCartwheelHubFixture(CONTENT, model);
    completeCartwheelHubIntroductionFixture(model);
    model.state.progress[2].stage = 4;

    const name = CONTENT.chapters[2]!.name;
    const map = model.map!;
    const place = map.places.find(({ id }) => id === hub.id)!;
    const quest = model.quests.find(({ galaxy, line }) => galaxy === 2 && line.kind === "story")!;
    expect(place).toMatchObject({ label: name, objective: true, symbol: "station" });
    expect(quest.locations).toContainEqual({ id: hub.id, label: name, symbol: "station" });
    expect(questRoute(quest, map.places)).toEqual([
      { kind: "target", location: { id: hub.id, label: name, symbol: "station" }, place },
    ]);
    if (model.isTrackedQuest(quest.id)) {
      expect(model.stopTrackingQuest(quest.id)).toBe(true);
    }
    expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: false });
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.state.flight?.track).toEqual({ kind: "story" });
    expect(model.trackedQuest).toBe(quest.id);
    expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: true });
    model.state.tasks[2] = {
      carrying: true,
      id: "hub-delivery",
      item: "a parcel",
      kind: "job",
      reward: 17,
      rewardIsFinal: true,
      station: "station:0,0",
      target: { id: hub.id, x: hub.x, y: hub.y },
      type: "delivery",
    };
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.trackedQuest).toBeNull();
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.state.flight?.track).toMatchObject({ id: hub.id, kind: "point" });
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.trackQuest("job:2:hub-delivery")).toBe(true);
    const sharedStop = model.map!.places.find(({ id }) => id === hub.id)!;
    expect(model.mapTracking(sharedStop)?.tracked).toBe(true);
    expect(model.toggleMapTracking(sharedStop)).toBe(true);
    expect(model.state.flight?.track).toBeUndefined();
    expect(
      model.jobText({
        id: "hub-delivery",
        item: "a parcel",
        reward: 50,
        rewardIsFinal: true,
        station: "station:0,0",
        target: { id: hub.id, x: hub.x, y: hub.y },
        type: "delivery",
      }).title,
    ).toBe("Deliver a parcel to The Mining Hub");
  });

  it("uses current mining cargo and deposits through the public map getter", () => {
    const model = modelAt(2);
    const flight = model.state.flight!;
    const progress = model.state.progress[2];
    progress.deposited = 3;
    flight.cargo = 7;
    expect(model.map!.quests.find((quest) => quest.kind === "story")).toMatchObject({
      nextStep: fill(CONTENT.labels.questDeliver!, { item: `${flight.cargo} ore` }),
      progress: fill(CONTENT.labels.questProgress!, {
        current: progress.deposited,
        required: CONTENT.tuning.miningMilestones[0]!,
      }),
    });
    flight.cargo = 0;
    expect(model.map!.quests.find((quest) => quest.kind === "story")).toMatchObject({
      nextStep: fill(CONTENT.labels.questCollect!, { item: "ore" }),
    });
  });
});
