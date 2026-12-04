import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { distance, magnitude } from "../lib/index.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureStation, syncFlightRegion } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { HeldJob } from "./types.ts";

const CHARTS = chartsQuestId(1);
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A calm Sunflower flight with every lesson heard, nothing loaded and no station discovered. */
function flying(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust");
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(1);
  playOpening(model);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  flight.shots = [];
  flight.dangerFor = 0;
  model.state.progress[1].stations = [];
  return model;
}

/** Places Ada at rest at a point, out of danger. */
function at(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: point.x, y: point.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  model.state.dialogue = null;
}

/** Charts Sunflower's first landmark, unsold, without the Scan that would track the row. */
function unsold(model: GameModel): void {
  const id = landmarkSites(1)[0]!.id;
  const progress = model.state.progress[1];
  progress.charted.push(id);
  progress.unsoldCharts = [id];
}

/** Scans a Sunflower landmark by explicit Use. */
function scan(model: GameModel, index: number): string {
  const site = landmarkSites(1)[index]!;
  at(model, site);
  model.step(0.01, idle);
  expect(model.useTarget).toEqual({ action: "scan", id: site.id });
  model.interact();
  expect(model.state.progress[1].charted).toContain(site.id);
  return site.id;
}

/** Sunflower's two stations nearest its origin. */
function twoStations(model: GameModel) {
  const flight = model.state.flight!;
  const near = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
    x: 0,
    y: 0,
  }).sort((a, b) => magnitude(a) - magnitude(b));
  return [near[0]!, near[1]!] as const;
}

/** A delivery between two stations, its item aboard. */
function delivery(from: string, to: Vec & { id: string }): HeldJob {
  return {
    carrying: true,
    id: "delivery",
    item: "seeds",
    kind: "job",
    reward: 17,
    station: from,
    target: { id: to.id, x: to.x, y: to.y },
    type: "delivery",
  };
}

const marker = (model: GameModel, id: string) =>
  model.targetMarkers(GAME_AREA).find((entry) => entry.id === id);
const mapPlace = (model: GameModel, id: string) =>
  model.map?.places.find((entry) => entry.id === id);

describe("chart sale tracking", () => {
  it("offers Track quest and Stop tracking on the charts row, on the job track", () => {
    const model = flying();
    const [near] = twoStations(model);
    model.state.progress[1].stations.push(near.id);
    unsold(model);
    expect(model.canTrackQuest(CHARTS)).toBe(true);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(model.isTrackedQuest(CHARTS)).toBe(true);
    expect(model.canTrackQuest(CHARTS)).toBe(false);
    expect(model.trackedQuestIds.at(-1)).toBe(CHARTS);
    expect(model.stopTrackingQuest(CHARTS)).toBe(true);
    expect(model.isTrackedQuest(CHARTS)).toBe(false);
    expect(model.state.flight!.trackedJob).toBeNull();
    expect(model.state.flight!.chartStation).toBeUndefined();
    // A job taken from a board replaces the row on the job track.
    model.state.tasks[1] = delivery(near.id, near);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.trackedQuestIds).not.toContain(CHARTS);
    expect(model.state.flight!.chartStation).toBeUndefined();
  });

  it("guides to the nearest discovered station and holds it while Ada flies", () => {
    const model = flying();
    const flight = model.state.flight!;
    const [a, b] = twoStations(model);
    model.state.progress[1].stations.push(a.id, b.id);
    unsold(model);
    at(model, { x: a.x + 2000, y: a.y });
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(flight.chartStation).toBe(a.id);
    expect(marker(model, a.id)).toMatchObject({ taskCategory: "job" });
    expect(marker(model, a.id)?.trackedLabel).toBeDefined();
    // Flown beside the other station, the track keeps the one it chose.
    at(model, { x: b.x + 2000, y: b.y });
    model.step(0.01, idle);
    expect(flight.chartStation).toBe(a.id);
    expect(marker(model, a.id)?.trackedLabel).toBeDefined();
    expect(marker(model, b.id)?.trackedLabel).toBeUndefined();
    // The held station survives a save.
    expect(restoreSave(model.save())?.flight).toMatchObject({
      chartStation: a.id,
      trackedJob: CHARTS,
    });
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.isTrackedQuest(CHARTS)).toBe(true);
    expect(resumed.state.flight!.chartStation).toBe(a.id);
    const bad = JSON.parse(model.save()) as { flight: Record<string, unknown> };
    bad.flight.chartStation = 3;
    expect(restoreSave(bad)).toBeNull();
    // Tracking again chooses afresh, from where Ada is now.
    expect(model.stopTrackingQuest(CHARTS)).toBe(true);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(flight.chartStation).toBe(b.id);
  });

  it("reveals the nearest station with none discovered, its marker matching its chip", () => {
    const model = flying();
    const flight = model.state.flight!;
    unsold(model);
    const [nearest] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      60_000,
      flight.player,
    ).sort((a, b) => distance(a, flight.player) - distance(b, flight.player));
    expect(mapPlace(model, nearest!.id)).toBeUndefined();
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(flight.chartStation).toBe(nearest!.id);
    expect(model.state.progress[1].stations).not.toContain(nearest!.id);
    // Far from it, the station shows on the fog and by its edge marker, both job-tinted.
    flight.player = { x: nearest!.x + 30_000, y: nearest!.y };
    syncFlightRegion(CONTENT, flight);
    const chip = mapPlace(model, nearest!.id);
    expect(chip).toMatchObject({
      identified: true,
      kind: "station",
      objective: true,
      symbol: "station",
      taskCategory: "job",
    });
    const edge = marker(model, nearest!.id);
    expect(edge).toMatchObject({ identified: true, onScreen: false, symbol: "station" });
    expect(edge?.trackedLabel).toBeDefined();
    expect(edge?.taskCategory).toBe(chip?.taskCategory);
    expect(edge?.symbol).toBe(chip?.symbol);
    // Discovery stays Ada's: the reveal adds no station.
    expect(model.state.progress[1].stations).not.toContain(nearest!.id);
  });

  it("tracks the row on the first chart with an empty job track", () => {
    const model = flying();
    expect(model.isTrackedQuest(CHARTS)).toBe(false);
    scan(model, 0);
    expect(model.isTrackedQuest(CHARTS)).toBe(true);
    expect(model.state.flight!.chartStation).toBeDefined();
  });

  it("takes the job track from a held activity's default guidance, not from a tracked one", () => {
    const supply = "activity:1:supplyRun";
    const activity = () =>
      ({ id: "supplyRun", kind: "activity", place: "growers", reward: 30 }) as const;
    const guided = flying();
    guided.state.tasks[1] = activity();
    expect(guided.trackedQuestIds).toContain(supply);
    scan(guided, 0);
    expect(guided.trackedQuestIds).toContain(CHARTS);
    expect(guided.trackedQuestIds).not.toContain(supply);

    const tracked = flying();
    tracked.state.tasks[1] = activity();
    expect(tracked.stopTrackingQuest(supply)).toBe(true);
    expect(tracked.trackQuest(supply)).toBe(true);
    scan(tracked, 0);
    expect(tracked.trackedQuestIds).toContain(supply);
    expect(tracked.trackedQuestIds).not.toContain(CHARTS);
  });

  it("highlights a revealed station that is already loaded near Ada", () => {
    const model = flying();
    const flight = model.state.flight!;
    unsold(model);
    expect(model.trackQuest(CHARTS)).toBe(true);
    const id = flight.chartStation!;
    const station = ensureStation(CONTENT, id, flight)!;
    at(model, { x: station.x + 600, y: station.y });
    expect(model.state.progress[1].stations).not.toContain(id);
    expect(marker(model, id)).toMatchObject({ symbol: "station", taskCategory: "job" });
    expect(marker(model, id)?.trackedLabel).toBeDefined();
    expect(mapPlace(model, id)).toMatchObject({
      identified: true,
      objective: true,
      taskCategory: "job",
    });
  });

  it("leaves another tracked job, a stopped track and a later chart alone", () => {
    const tracking = flying();
    const [a, b] = twoStations(tracking);
    tracking.state.tasks[1] = delivery(a.id, b);
    expect(tracking.trackQuest("job:1:delivery")).toBe(true);
    scan(tracking, 0);
    expect(tracking.trackedQuestIds).toContain("job:1:delivery");
    expect(tracking.trackedQuestIds).not.toContain(CHARTS);
    expect(tracking.canTrackQuest(CHARTS)).toBe(true);
    // Only the first unsold chart tracks the row: a later one leaves the emptied track.
    expect(tracking.dropJob()).toBe(true);
    expect(tracking.state.flight!.trackedJob).toBeUndefined();
    scan(tracking, 1);
    expect(tracking.trackedQuestIds).not.toContain(CHARTS);

    const stopped = flying();
    stopped.state.tasks[1] = delivery(a.id, b);
    expect(stopped.trackQuest("job:1:delivery")).toBe(true);
    expect(stopped.stopTrackingQuest("job:1:delivery")).toBe(true);
    delete stopped.state.tasks[1];
    expect(stopped.state.flight!.trackedJob).toBeNull();
    scan(stopped, 0);
    expect(stopped.trackedQuestIds).not.toContain(CHARTS);
    expect(stopped.canTrackQuest(CHARTS)).toBe(true);
  });

  it("sells at any station, which ends the track", () => {
    const model = flying();
    const flight = model.state.flight!;
    const [a, b] = twoStations(model);
    const progress = model.state.progress[1];
    progress.stations.push(a.id, b.id);
    unsold(model);
    at(model, { x: a.x + 2000, y: a.y });
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(flight.chartStation).toBe(a.id);
    const stardust = model.state.economy.stardust;
    ensureStation(CONTENT, b.id, flight);
    at(model, b);
    model.interact();
    expect(model.state.docked).toBe(b.id);
    expect(progress.unsoldCharts).toBeUndefined();
    expect(model.state.economy.stardust).toBeGreaterThan(stardust);
    expect(flight.trackedJob).toBeUndefined();
    expect(flight.chartStation).toBeUndefined();
    expect(model.isTrackedQuest(CHARTS)).toBe(false);
  });
});
