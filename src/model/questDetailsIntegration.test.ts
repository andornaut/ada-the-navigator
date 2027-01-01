import { describe, expect, it } from "vitest";

import { SUPPLY_ITEMS } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { STATION_SENTENCE } from "../data/destinations.ts";
import { ECONOMY } from "../data/economy.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  beatCarrierFixture,
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch } from "../testing/launch.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { questRoute } from "../ui/quests/questsScreen.ts";
import { ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { fill } from "./shop.ts";
import { flightStationContext, stationDisplayName, worldStationsNear } from "./stations/index.ts";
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
      nextStep: fill(CONTENT.labels.questCollect, { item: "the food" }),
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
      nextStep: fill(CONTENT.labels.questCollect, { item: task.item }),
      reward: fill(CONTENT.labels.jobReward, { amount: task.reward }),
    });
    expect(task).toEqual(before);
    task.carrying = true;
    task.reward += 1;
    model.state.progress[1].known.push(task.target.id);
    expect(model.map!.quests.find((quest) => quest.kind === "job")).toMatchObject({
      destination: task.target.id,
      nextStep: fill(CONTENT.labels.questDeliver, { item: task.item }),
      reward: fill(CONTENT.labels.jobReward, { amount: task.reward }),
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
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    beatCarrierFixture(CONTENT, model);

    const name = CONTENT.chapters[2]!.name;
    const map = model.map!;
    const place = map.places.find(({ id }) => id === hub.id)!;
    const quest = model.quests.find(({ galaxy, line }) => galaxy === 2 && line.kind === "story")!;
    expect(place).toMatchObject({ label: name, objective: true, symbol: "miningHub" });
    expect(quest.locations).toContainEqual({ id: hub.id, label: name, symbol: "miningHub" });
    expect(questRoute(quest, map.places)).toEqual([
      { kind: "target", location: { id: hub.id, label: name, symbol: "miningHub" }, place },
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
      nextStep: fill(CONTENT.labels.questDeliver, { item: `${flight.cargo} ore` }),
      progress: fill(CONTENT.labels.questProgress, {
        current: progress.deposited,
        required: CONTENT.tuning.miningMilestones[0]!,
      }),
    });
    flight.cargo = 0;
    expect(model.map!.quests.find((quest) => quest.kind === "story")).toMatchObject({
      nextStep: fill(CONTENT.labels.questCollect, { item: "ore" }),
    });
  });
});

describe("Known station names in job and quest details", () => {
  /** Two distinct galaxy one stations near Ada: the issuer and the delivery's destination. */
  function stations(model: GameModel) {
    const flight = model.state.flight!;
    const [source, target] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      20_000,
      flight.player,
    );
    expect(source && target).toBeTruthy();
    return { source: source!, target: target! };
  }
  function holdDelivery(model: GameModel, source: string, target: string, carrying: boolean) {
    const task: HeldJob = {
      carrying,
      id: "named-delivery",
      item: "seeds",
      kind: "job",
      reward: 40,
      rewardIsFinal: true,
      station: source,
      target: { id: target, x: 0, y: 0 },
      type: "delivery",
    };
    model.state.tasks[1] = task;
    return task;
  }
  const jobEntry = (model: GameModel) =>
    model.quests.find(({ galaxy, line }) => galaxy === 1 && line.kind === "job")!;
  const endpoints = (model: GameModel) =>
    questRoute(jobEntry(model), model.map!.places).map(({ kind, location }) => [
      kind,
      location?.label ?? null,
    ]);

  it("names both known stations in the title, description, map details and route", () => {
    const model = modelAt(1);
    const { source, target } = stations(model);
    model.state.progress[1].stations = [source.id, target.id];
    holdDelivery(model, source.id, target.id, true);
    const name = stationDisplayName(target.id);
    const entry = jobEntry(model);
    expect(entry.line.text).toBe(`Deliver seeds to ${name}`);
    expect(entry.line.description).toBe(`Take seeds to ${name}.`);
    expect(model.jobObjective).toBe(`Deliver seeds to ${name}`);
    expect(model.map!.quests.find(({ kind }) => kind === "job")).toMatchObject({
      description: `Take seeds to ${name}.`,
      text: `Deliver seeds to ${name}`,
    });
    expect(endpoints(model)).toEqual([
      ["source", stationDisplayName(source.id)],
      ["target", name],
    ]);
  });

  it("keeps an unknown destination generic beside a known issuer, then names it once discovered", () => {
    const model = modelAt(1);
    const { source, target } = stations(model);
    model.state.progress[1].stations = [source.id];
    // Without the item, Ada heads back to the issuer, so no quest step reveals the destination.
    holdDelivery(model, source.id, target.id, false);
    expect(jobEntry(model).line).toMatchObject({
      description: `Take seeds to ${STATION_SENTENCE}.`,
      text: `Deliver seeds to ${STATION_SENTENCE}`,
    });
    expect(endpoints(model)).toEqual([
      ["source", stationDisplayName(source.id)],
      ["target", null],
    ]);
    model.state.progress[1].stations.push(target.id);
    const name = stationDisplayName(target.id);
    expect(jobEntry(model).line).toMatchObject({
      description: `Take seeds to ${name}.`,
      text: `Deliver seeds to ${name}`,
    });
    expect(endpoints(model)).toEqual([
      ["source", stationDisplayName(source.id)],
      ["target", name],
    ]);
  });

  it("names a known supply-run destination and keeps an unknown one generic", () => {
    const model = modelAt(1);
    const { target } = stations(model);
    model.state.progress[1].stations = [];
    model.state.tasks[1] = {
      carrying: false,
      id: "supplyRun",
      kind: "activity",
      place: "workshop",
      reward: 50,
      rewardIsFinal: true,
      target: { id: target.id, x: target.x, y: target.y },
    };
    const item = SUPPLY_ITEMS.workshop!;
    expect(jobEntry(model).line.text).toBe(`Carry ${item} to ${STATION_SENTENCE}`);
    model.state.progress[1].stations = [target.id];
    const name = stationDisplayName(target.id);
    expect(jobEntry(model).line).toMatchObject({
      description: `Carry ${item} from The Workshop to ${name}.`,
      text: `Carry ${item} to ${name}`,
    });
  });

  it("titles the Jobs board's held row and offers by what the galaxy knows", () => {
    const model = modelAt(1);
    const { source, target } = stations(model);
    const flight = model.state.flight!;
    ensureStation(CONTENT, source.id, flight);
    flight.player = { x: source.x, y: source.y };
    model.state.docked = source.id;
    model.state.progress[1].stations = [source.id];
    const held = holdDelivery(model, source.id, target.id, false);
    const row = () => model.jobBoard().find(({ id }) => id === held.id);
    expect(row()?.title).toBe(`Deliver seeds to ${STATION_SENTENCE}`);
    model.state.progress[1].stations.push(target.id);
    expect(row()?.title).toBe(`Deliver seeds to ${stationDisplayName(target.id)}`);
    const offer = { ...held, id: "offer", target: { id: source.id, x: 0, y: 0 } };
    expect(model.jobText(offer).title).toBe(`Deliver seeds to ${stationDisplayName(source.id)}`);
  });

  it("resolves the current canonical name from a saved station ID after relaunch", () => {
    const model = modelAt(1);
    const { source, target } = stations(model);
    model.state.progress[1].stations = [source.id, target.id];
    holdDelivery(model, source.id, target.id, true);
    const resumed = relaunch(CONTENT, model.save());
    const name = stationDisplayName(target.id);
    expect(jobEntry(resumed).line.text).toBe(`Deliver seeds to ${name}`);
    expect(endpoints(resumed)).toEqual([
      ["source", stationDisplayName(source.id)],
      ["target", name],
    ]);
  });

  it("uses a renamed station's current label for its unchanged ID", () => {
    const model = modelAt(1);
    // The equal-index cell's station is Rook Station, formerly Haven Station.
    const renamed = "station:-1,-1";
    model.state.progress[1].stations = [renamed];
    const offer = {
      id: "renamed",
      item: "seeds",
      reward: 40,
      rewardIsFinal: true,
      station: renamed,
      target: { id: renamed, x: 0, y: 0 },
      type: "delivery",
    } as const;
    expect(stationDisplayName(renamed)).toBe("Rook Station");
    expect(model.jobText(offer).title).toBe("Deliver seeds to Rook Station");
  });
});
