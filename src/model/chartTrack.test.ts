import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { Vec } from "../data/types.ts";
import { distance, magnitude } from "../lib/index.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureStation, syncFlightRegion } from "./flight/index.ts";
import { chartTrackStation } from "./game/chartTrack.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { HeldJob } from "./types.ts";

const CHARTS = chartsQuestId(1);
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A calm Sunflower flight with every lesson heard, nothing loaded and no station discovered. */
function flying(): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust");
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(1);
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

/** Charts Sunflower's first landmark, unsold, without a Scan. */
function unsold(model: GameModel): void {
  const id = landmarkSites({}, 1)[0]!.id;
  const progress = model.state.progress[1];
  progress.charted.push(id);
  progress.unsoldCharts = [id];
}

/** Scans a Sunflower landmark by explicit Use. */
function scan(model: GameModel, index: number): string {
  const site = landmarkSites({}, 1)[index]!;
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
    rewardIsFinal: true,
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
  it("offers tracking and untracking on the charts row, replacing the track", () => {
    const model = flying();
    const [near] = twoStations(model);
    model.state.progress[1].stations.push(near.id);
    unsold(model);
    expect(model.canTrackQuest(CHARTS)).toBe(true);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(model.isTrackedQuest(CHARTS)).toBe(true);
    expect(model.canTrackQuest(CHARTS)).toBe(false);
    expect(model.trackedQuest).toBe(CHARTS);
    expect(model.stopTrackingQuest(CHARTS)).toBe(true);
    expect(model.isTrackedQuest(CHARTS)).toBe(false);
    expect(model.state.flight!.track).toBeUndefined();
    // Tracking a job replaces the row.
    model.state.tasks[1] = delivery(near.id, near);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.trackedQuest).toBe("job:1:delivery");
    expect(chartTrackStation(model.state.flight!)).toBeNull();
  });

  it("guides to the nearest discovered station and holds it while Ada flies", () => {
    const model = flying();
    const flight = model.state.flight!;
    const [a, b] = twoStations(model);
    model.state.progress[1].stations.push(a.id, b.id);
    unsold(model);
    at(model, { x: a.x + 2000, y: a.y });
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(chartTrackStation(flight)).toBe(a.id);
    expect(marker(model, a.id)).toMatchObject({ taskCategory: "job" });
    expect(marker(model, a.id)?.trackedLabel).toBeDefined();
    // Flown beside the other station, the track keeps the one it chose.
    at(model, { x: b.x + 2000, y: b.y });
    model.step(0.01, idle);
    expect(chartTrackStation(flight)).toBe(a.id);
    expect(marker(model, a.id)?.trackedLabel).toBeDefined();
    expect(marker(model, b.id)?.trackedLabel).toBeUndefined();
    // The held station survives a save.
    expect(restoreSave(model.save())?.flight?.track).toEqual({
      id: CHARTS,
      kind: "quest",
      station: a.id,
    });
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.isTrackedQuest(CHARTS)).toBe(true);
    expect(chartTrackStation(resumed.state.flight!)).toBe(a.id);
    for (const track of [
      { id: CHARTS, kind: "quest", station: 3 },
      { id: "", kind: "quest" },
      { id: CHARTS, kind: "story" },
      { id: "growers", kind: "point", waypoint: false },
      { id: CHARTS, kind: "job" },
    ]) {
      const bad = JSON.parse(model.save()) as { flight: Record<string, unknown> };
      bad.flight.track = track;
      expect(restoreSave(bad), JSON.stringify(track)).toBeNull();
    }
    // Tracking again chooses afresh, from where Ada is now.
    expect(model.stopTrackingQuest(CHARTS)).toBe(true);
    expect(model.trackQuest(CHARTS)).toBe(true);
    expect(chartTrackStation(flight)).toBe(b.id);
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
    expect(chartTrackStation(flight)).toBe(nearest!.id);
    expect(model.state.progress[1].stations).not.toContain(nearest!.id);
    // Far from it, the station shows on the fog and by its edge marker, both job-tinted.
    flight.player = { x: nearest!.x + 30_000, y: nearest!.y };
    syncFlightRegion(CONTENT, flight);
    const chip = mapPlace(model, nearest!.id);
    expect(chip).toMatchObject({
      identified: true,
      kind: "station",
      symbol: "station",
      taskCategory: "job",
      tracked: "job",
    });
    const edge = marker(model, nearest!.id);
    expect(edge).toMatchObject({ identified: true, onScreen: false, symbol: "station" });
    expect(edge?.trackedLabel).toBeDefined();
    expect(edge?.taskCategory).toBe(chip?.taskCategory);
    expect(edge?.symbol).toBe(chip?.symbol);
    // Discovery stays Ada's: the reveal adds no station.
    expect(model.state.progress[1].stations).not.toContain(nearest!.id);
  });

  it("leaves the track as it is when charting adds the row", () => {
    const model = flying();
    const before = model.state.flight!.track;
    scan(model, 0);
    expect(model.isTrackedQuest(CHARTS)).toBe(false);
    expect(model.canTrackQuest(CHARTS)).toBe(true);
    expect(model.state.flight!.track).toEqual(before);
    expect(chartTrackStation(model.state.flight!)).toBeNull();

    const tracking = flying();
    const [a, b] = twoStations(tracking);
    tracking.state.tasks[1] = delivery(a.id, b);
    expect(tracking.trackQuest("job:1:delivery")).toBe(true);
    scan(tracking, 0);
    expect(tracking.trackedQuest).toBe("job:1:delivery");
  });

  it("highlights a revealed station that is already loaded near Ada", () => {
    const model = flying();
    const flight = model.state.flight!;
    unsold(model);
    expect(model.trackQuest(CHARTS)).toBe(true);
    const id = chartTrackStation(flight)!;
    const station = ensureStation(CONTENT, id, flight)!;
    at(model, { x: station.x + 600, y: station.y });
    expect(model.state.progress[1].stations).not.toContain(id);
    expect(marker(model, id)).toMatchObject({ symbol: "station", taskCategory: "job" });
    expect(marker(model, id)?.trackedLabel).toBeDefined();
    expect(mapPlace(model, id)).toMatchObject({
      identified: true,
      taskCategory: "job",
      tracked: "job",
    });
  });

  it("untracks a chart quest from its revealed station and preserves a saved legacy pin", () => {
    const model = flying();
    const flight = model.state.flight!;
    unsold(model);
    expect(model.trackQuest(CHARTS)).toBe(true);
    const id = chartTrackStation(flight)!;
    const station = mapPlace(model, id)!;
    expect(model.mapPlaceQuests(station).map((entry) => entry.id)).not.toContain(CHARTS);
    expect(model.mapTracking(station)).toEqual({ kind: "station", tracked: true });
    expect(model.toggleMapTracking(station)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.toggleMapTracking(station)).toBe(false);
    expect(model.state.progress[1].stations).not.toContain(id);

    flight.track = { id, kind: "point", waypoint: true };
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.state.flight?.track).toEqual(flight.track);
    const pinned = mapPlace(resumed, id)!;
    expect(resumed.mapTracking(pinned)).toEqual({ kind: "station", tracked: true });
    expect(resumed.mapPlaceQuests(pinned).map((entry) => entry.id)).not.toContain(CHARTS);
    expect(resumed.toggleMapTracking(pinned)).toBe(true);
    expect(resumed.state.flight?.track).toBeUndefined();
    expect(resumed.mapPlaceQuests(pinned)).toEqual([]);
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
    expect(chartTrackStation(flight)).toBe(a.id);
    const stardust = model.state.economy.stardust;
    ensureStation(CONTENT, b.id, flight);
    at(model, b);
    model.interact();
    expect(model.state.docked).toBe(b.id);
    expect(progress.unsoldCharts).toBeUndefined();
    expect(model.state.economy.stardust).toBeGreaterThan(stardust);
    // The tracked sale ended with no next objective: nothing is tracked.
    expect(flight.track).toBeUndefined();
    expect(model.trackedQuest).toBeNull();
  });
});
