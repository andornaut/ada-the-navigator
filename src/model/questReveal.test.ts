import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { UNNAMED_OBJECTIVES } from "../data/questReveal.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { magnitude } from "../lib/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { inspectAdaSave } from "../saving/integrity.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import {
  activateRequiredRoute,
  ensureDestination,
  ensureStation,
  syncFlightRegion,
  teleport as teleportFlight,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { taskQuestId } from "./questDetails.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { HeldActivity, HeldJob } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function flying(galaxy: GalaxyNumber = 1): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4, 5];
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  return model;
}

/** Ada at the place, its required guard defeated and the place discovered, as arriving does. */
function arrive(model: GameModel, id: string): void {
  const flight = model.state.flight!;
  const place = ensureDestination(CONTENT, id, flight);
  flight.player = { x: place.x, y: place.y };
  syncFlightRegion(CONTENT, flight);
  const encounter = activateRequiredRoute(CONTENT, id, flight);
  if (encounter.status === "created" || encounter.status === "existing") {
    hit(CONTENT, encounter.guard.enemy!.hp, null, encounter.guard, flight, []);
  }
  const progress = model.state.progress[flight.galaxy];
  if (!progress.known.includes(id)) {
    progress.known.push(id);
  }
  flight.dangerFor = 0;
}

function talk(model: GameModel, id: string): void {
  arrive(model, id);
  model.interact();
  expect(model.state.dialogue).not.toBeNull();
  model.choose("continue");
}

const place = (model: GameModel, id: string) => model.map?.places.find((entry) => entry.id === id);
const marker = (model: GameModel, id: string) =>
  model.targetMarkers(GAME_AREA).find((entry) => entry.id === id);

/** Sunflower with the tool kit just taken at the workshop, Ada still there. */
function toolKitTaken(): GameModel {
  const model = flying();
  model.state.flight!.freshDistance = CONTENT.tuning.introFreshDistance;
  model.step(1 / 60, idle);
  talk(model, "growers");
  talk(model, "workshop");
  expect(model.state.progress[1]).toMatchObject({ questItem: "toolkit", stage: 2 });
  model.step(1 / 60, idle);
  return model;
}

describe("a quest step reveals its destination when it becomes current", () => {
  it("leaves the opening exploration's outpost undisclosed, then reveals each named outpost", () => {
    const model = flying();
    const flight = model.state.flight!;
    ensureDestination(CONTENT, "growers", flight);
    expect(UNNAMED_OBJECTIVES[1]).toEqual([0]);
    expect(place(model, "growers")).toBeUndefined();

    talk(model, "growers");
    expect(model.state.progress[1].known).not.toContain("workshop");
    expect(place(model, "workshop")).toMatchObject({
      kind: "destination",
      objective: true,
      symbol: "workshop",
      travel: false,
    });
    expect(place(model, "salvagers")).toBeUndefined();

    talk(model, "workshop");
    model.step(1 / 60, idle);
    const progress = model.state.progress[1];
    expect(progress.known).not.toContain("salvagers");
    expect(
      flight.objects.some(({ id, kind }) => kind === "destination" && id === "salvagers"),
    ).toBe(true);
    const yard = place(model, "salvagers")!;
    expect(yard).toMatchObject({
      kind: "destination",
      label: "Salvagers' Yard",
      objective: true,
      symbol: "salvagers",
      travel: false,
    });
    expect(yard).toMatchObject(progress.requiredSites!.salvagers!);
    expect(model.map?.quests.find(({ kind }) => kind === "story")).toMatchObject({
      target: "salvagers",
    });
  });

  it("marks the revealed yard at any distance as the tracked objective, with its real icon", () => {
    const model = toolKitTaken();
    const flight = model.state.flight!;
    const yard = flight.objects.find(
      ({ id, kind }) => kind === "destination" && id === "salvagers",
    )!;
    flight.player = { x: yard.x + 40000, y: yard.y };
    syncFlightRegion(CONTENT, flight);
    expect(marker(model, "salvagers")).toMatchObject({
      identified: true,
      symbol: "salvagers",
      trackedLabel: "Salvagers' Yard",
    });
    expect(model.state.progress[1].known).not.toContain("salvagers");
  });

  it("reveals the current step's destination from a save made mid-step", () => {
    const model = toolKitTaken();
    const flight = model.state.flight!;
    const yard = flight.objects.find(
      ({ id, kind }) => kind === "destination" && id === "salvagers",
    )!;
    flight.player = { x: yard.x + 30000, y: yard.y - 30000 };
    syncFlightRegion(CONTENT, flight);
    const resumed = relaunch(CONTENT, model.save());
    expect(place(resumed, "salvagers")).toMatchObject({ objective: true, symbol: "salvagers" });
    resumed.step(1 / 60, idle);
    expect(marker(resumed, "salvagers")).toMatchObject({ identified: true, symbol: "salvagers" });
  });

  it("places a revealed site with its guard beside an arrival and keeps the save valid", () => {
    // The browser smoke's friendly fixture: food aboard at the growers, their guard salvaged.
    const model = flying();
    Object.assign(model.state.progress[1], {
      discoveries: 1,
      introduced: true,
      known: ["growers"],
      questItem: "food",
      stage: 1,
    });
    const flight = model.state.flight!;
    ensureDestination(CONTENT, "growers", flight);
    expect(teleportFlight(CONTENT, "growers", flight)).toBe(true);
    for (const guard of flight.objects) {
      if (guard.kind === "enemy" && guard.routeId === "growers") {
        guard.enemy!.salvaged = true;
      }
    }
    const site = model.state.progress[1].requiredSites!.workshop!;
    // A quantum jump arrival beside the workshop does not hold back its required guard.
    flight.arrivals = [...(flight.arrivals ?? []), { x: site.x, y: site.y }];
    for (let frame = 0; frame < 30; frame++) {
      model.step(1 / 60, idle);
    }
    expect(flight.requiredPlans?.workshop).toBeUndefined();
    expect(flight.objects.find(({ id }) => id === "workshop")).toMatchObject({
      x: site.x,
      y: site.y,
    });
    // Ada waits at the growers, so the guard is stored beyond her simulation radius.
    expect(stationPopulationObjects(flight).some(({ id }) => id === "route:workshop")).toBe(true);
    expect(marker(model, "workshop")).toMatchObject({
      identified: true,
      symbol: "workshop",
      trackedLabel: "The Workshop",
      x: site.x,
      y: site.y,
    });
    expect(place(model, "workshop")).toMatchObject({ objective: true, x: site.x, y: site.y });
    expect(flight.markerActors?.knowledge.workshop).toBeUndefined();
    expect(model.state.progress[1].markerKnowledge?.workshop).toBe("identified");
    expect(inspectAdaSave(model.save()).status).toBe("valid");
  });

  it("marks Andromeda's dark beacon once the settlers have told Ada about it", () => {
    const model = flying(5);
    const flight = model.state.flight!;
    const beacon = ensureDestination(CONTENT, "darkBeacon", flight);
    flight.player = { x: beacon.x + 20000, y: beacon.y };
    syncFlightRegion(CONTENT, flight);
    expect(place(model, "darkBeacon")).toBeUndefined();

    Object.assign(model.state.progress[5], { introduced: true, stage: 1 });
    expect(model.objective).toBe("Check the dark guide beacon");
    expect(place(model, "darkBeacon")).toMatchObject({ objective: true, x: beacon.x, y: beacon.y });
    expect(model.map?.quests.find(({ kind }) => kind === "story")).toMatchObject({
      target: "darkBeacon",
    });
    model.step(1 / 60, idle);
    expect(marker(model, "darkBeacon")).toMatchObject({
      identified: true,
      trackedLabel: "Dark beacon",
    });
  });

  it("keeps a search step's destination undisclosed", () => {
    const model = flying(3);
    Object.assign(model.state.progress[3], { introduced: true, known: ["whale"], stage: 3 });
    expect(model.objective).toBe("Explore to find Marlo's family");
    const flight = model.state.flight!;
    const family = ensureDestination(CONTENT, "family", flight);
    flight.player = { x: family.x + 20000, y: family.y };
    syncFlightRegion(CONTENT, flight);
    expect(place(model, "family")).toBeUndefined();
    expect(marker(model, "family")).toBeUndefined();
  });

  it("reveals a station job's and a supply run's undiscovered station, not the search's item", () => {
    const model = flying();
    const flight = model.state.flight!;
    const [issuer, target] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40000,
      flight.player,
    ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    const job: HeldJob = {
      carrying: true,
      id: "reveal-delivery",
      item: "Toolbox",
      kind: "job",
      reward: 40,
      rewardIsFinal: true,
      station: issuer!.id,
      target: { id: target!.id, x: target!.x, y: target!.y },
      type: "delivery",
    };
    model.state.tasks[1] = job;
    expect(model.state.progress[1].stations).not.toContain(target!.id);
    expect(place(model, target!.id)).toMatchObject({
      job: true,
      kind: "station",
      symbol: "station",
      travel: false,
    });
    expect(model.trackQuest(taskQuestId(1, job))).toBe(true);
    flight.player = { x: target!.x + 30000, y: target!.y };
    syncFlightRegion(CONTENT, flight);
    expect(marker(model, target!.id)).toMatchObject({ identified: true, symbol: "station" });

    const supply: HeldActivity = {
      carrying: true,
      id: "supplyRun",
      kind: "activity",
      place: "growers",
      reward: 20,
      rewardIsFinal: true,
      target: { id: target!.id, x: target!.x, y: target!.y },
    };
    model.state.tasks[1] = supply;
    expect(place(model, target!.id)).toMatchObject({ job: true, kind: "station" });

    delete model.state.tasks[1];
    const before = model.map!.places;
    expect(before.some(({ id }) => id === target!.id)).toBe(false);
    model.state.tasks[1] = {
      id: "reveal-search",
      item: "Locket",
      kind: "job",
      reward: 40,
      rewardIsFinal: true,
      spot: { x: target!.x + 100, y: target!.y },
      station: issuer!.id,
      target: { id: "", x: target!.x, y: target!.y },
      type: "search",
    };
    expect(model.map!.searchArea).toMatchObject({ x: target!.x, y: target!.y });
    expect(model.map!.places.filter(({ kind }) => kind !== "job")).toEqual(before);
  });

  it("highlights a tracked delivery's undiscovered station while it is loaded near Ada", () => {
    const model = flying();
    const flight = model.state.flight!;
    const [issuer, target] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40000,
      flight.player,
    ).sort((a, b) => magnitude(a) - magnitude(b));
    const job: HeldJob = {
      carrying: true,
      id: "loaded-delivery",
      item: "Toolbox",
      kind: "job",
      reward: 40,
      rewardIsFinal: true,
      station: issuer!.id,
      target: { id: target!.id, x: target!.x, y: target!.y },
      type: "delivery",
    };
    model.state.tasks[1] = job;
    expect(model.trackQuest(taskQuestId(1, job))).toBe(true);
    const station = ensureStation(CONTENT, target!.id, flight)!;
    flight.player = { x: station.x + 600, y: station.y };
    expect(model.state.progress[1].stations).not.toContain(target!.id);
    expect(marker(model, target!.id)).toMatchObject({ symbol: "station", taskCategory: "job" });
    expect(marker(model, target!.id)?.trackedLabel).toBeDefined();
  });
});
