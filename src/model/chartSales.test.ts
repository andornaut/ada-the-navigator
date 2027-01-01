import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { CHART_PRICE_RANGE } from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { STATION_KEEPER_COPY } from "../data/stationCopy.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { exploreAround } from "../testing/explored.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { markdownTable } from "../testing/markdownTable.ts";
import { chartPrice, chartsPrice, chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { postExplorationLead } from "./jobs.ts";
import { landmarkLabel, landmarkSites } from "./landmarks.ts";
import {
  flightStationContext,
  stationDisplayName,
  worldStationById,
  worldStationsNear,
} from "./stations/index.ts";

const QUESTS = readFileSync(new URL("../../gameplay/quests.md", import.meta.url), "utf8");
const COPY = readFileSync(new URL("../../gameplay/player-copy.md", import.meta.url), "utf8");
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const ORIGIN = { x: 0, y: 0 };
const label = (key: string) => CONTENT.labels[labelKey(key)];

/** A calm flight in a galaxy with every lesson heard, nothing in reach. */
function flying(galaxy: GalaxyNumber = 1): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust");
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  flight.shots = [];
  flight.dangerFor = 0;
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

/** Scans a landmark of the flight's galaxy by explicit Use. */
function scan(model: GameModel, id: string): void {
  const galaxy = model.state.flight!.galaxy;
  const site = landmarkSites({}, galaxy).find((landmark) => landmark.id === id)!;
  at(model, site);
  model.step(0.01, idle);
  expect(model.useTarget).toEqual({ action: "scan", id });
  model.interact();
  expect(model.state.progress[galaxy].charted).toContain(id);
}

/** The galaxy's discovered station nearest its origin, with a keeper. */
function nearestStation(model: GameModel) {
  const flight = model.state.flight!;
  const { galaxy } = flight;
  const near = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40_000, ORIGIN);
  const [station] = near.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  ensureStation(CONTENT, station!.id, flight);
  const stations = model.state.progress[flight.galaxy].stations;
  if (!stations.includes(station!.id)) {
    stations.push(station!.id);
  }
  return station!;
}

/** Galaxy one's first station, placed in the flight; every station has a job board. */
function jobsStation(model: GameModel) {
  const flight = model.state.flight!;
  const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, ORIGIN)[0]!;
  ensureStation(CONTENT, station.id, flight);
  return station;
}

/** Docks at the galaxy's nearest station by Use. */
function dock(model: GameModel): string {
  const station = nearestStation(model);
  at(model, station);
  model.interact();
  expect(model.state.docked).toBe(station.id);
  return station.id;
}

/**
 * Holds Ada still, tapping through each line, and returns the instances heard in order. Lines
 * play the conversation gap apart, so one-second steps suffice. No line depends on scenery, so
 * each step first clears the rocks, debris and threats the previous step generated.
 */
function listen(model: GameModel, seconds: number, terminal: string): string[] {
  const flight = model.state.flight!;
  const point = { ...flight.player };
  const heard: string[] = [];
  const step = 1;
  for (let waited = 0; waited < seconds; waited += step) {
    flight.objects = flight.objects.filter(
      (object) => !["debris", "enemy", "hazard", "rock"].includes(object.kind),
    );
    flight.shots = [];
    at(model, point);
    model.step(step, idle);
    model.dismissNotice();
    const line = model.conversation;
    if (line) {
      const instance = line.key.slice(0, line.key.lastIndexOf(":"));
      if (!heard.includes(instance)) {
        heard.push(instance);
      }
      closeConversation(model);
      if (instance === terminal) {
        break;
      }
    }
  }
  return heard;
}

/** Leaves Sunflower's first landmark charted and unsold. */
function unsoldChart(model: GameModel): void {
  const id = landmarkSites({}, 1)[0]!.id;
  model.state.progress[1].charted.push(id);
  model.state.progress[1].unsoldCharts = [id];
}

describe("in-world Use marker details", () => {
  it("tracks a discovered station from Dock artwork and untracks the same station at the edge", () => {
    const model = flying();
    const station = nearestStation(model);
    at(model, station);
    expect(model.useTarget).toEqual({ action: "dock", id: station.id });
    expect(model.targetMarkers(GAME_AREA).some(({ id }) => id === station.id)).toBe(false);
    const projected = () =>
      model
        .targetMarkers(GAME_AREA, { useCalloutId: station.id })
        .filter(({ id }) => id === station.id);
    const [marker] = projected();
    expect(marker).toMatchObject({ identified: true, useCalloutOnly: true });
    const dock = model.markerUse(marker!);
    expect(dock?.label()).toBe("Dock");
    const balance = model.state.economy.stardust;
    model.state.flight!.dangerFor = 2;
    // A refused Dock stays offered, and Astra answers its press.
    expect(dock?.label()).toBe("Dock");
    dock!.run();
    expect(model.state.docked).toBeNull();
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    model.state.flight!.dangerFor = 0;
    model.dismissNotice();
    const details = model.markerDetails(marker!);
    expect(details).toMatchObject({ kind: "point", point: { label: expect.any(String) } });
    expect(model.markerPointTracking(marker!)).toEqual({ kind: "station", tracked: false });
    expect(model.toggleMarkerPointTracking(marker!)).toBe(true);
    expect(projected()).toHaveLength(1);
    expect(model.state.docked).toBeNull();
    at(model, { x: station.x + 2000, y: station.y });
    expect(model.markerDetails(marker!)).toBeNull();
    const [edge] = projected();
    expect(edge?.trackedLabel).toBeDefined();
    const distant = model.markerUse(edge!);
    expect(distant?.label()).toBe("Dock");
    expect(dock?.label()).toBe("Dock");
    expect(distant?.reason?.()).toBe("Fly closer to dock.");
    expect(dock?.reason?.()).toBe("Fly closer to dock.");
    const refusals = model.useRefusals;
    model.state.flight!.dangerFor = 2;
    distant!.run();
    dock!.run();
    expect(model.state.economy.stardust).toBe(balance);
    expect(model.state.docked).toBeNull();
    expect(model.useRefusals).toBe(refusals);
    expect(model.markerDetails(edge!)).toMatchObject({
      kind: "point",
      point: { label: details?.kind === "point" && details.point.label },
    });
    expect(model.markerPointTracking(edge!)).toEqual({ kind: "station", tracked: true });
    expect(model.toggleMarkerPointTracking(edge!)).toBe(true);
    at(model, station);
    expect(model.toggleMarkerPointTracking(projected()[0]!)).toBe(true);
    const tracker = model.targetMarkers(GAME_AREA).find(({ id }) => id === station.id)!;
    expect(tracker).toMatchObject({ identified: true, onScreen: true });
    const trackerDock = model.markerUse(tracker)!;
    expect(trackerDock.label()).toBe("Dock");
    const range = CONTENT.tuning.talkRange;
    at(model, { x: station.x + range + 1, y: station.y });
    expect(trackerDock.reason?.()).toBe("Fly closer to dock.");
    at(model, { x: station.x + range, y: station.y });
    expect(trackerDock.reason?.()).toBeNull();
    trackerDock.run();
    expect(model.state.docked).toBe(station.id);
  });

  it("opens an undisclosed Scan point without scanning and rejects stale and fabricated markers", () => {
    const model = flying();
    const site = landmarkSites({}, 1)[0]!;
    at(model, site);
    expect(model.useTarget).toEqual({ action: "scan", id: site.id });
    const [marker] = model
      .targetMarkers(GAME_AREA, { useCalloutId: site.id })
      .filter(({ id }) => id === site.id);
    const before = structuredClone(model.state);
    expect(model.markerDetails(marker!)).toEqual({
      kind: "point",
      point: { category: "discovery", distance: 0, identified: false, symbol: site.kind },
    });
    expect(model.markerDetails({ ...marker!, identified: true })).toBeNull();
    expect(model.markerUse({ ...marker!, identified: true })).toBeUndefined();
    const scan = model.markerUse(marker!)!;
    expect(scan.label()).toBe("Scan");
    expect(model.state).toEqual(before);
    model.state.docked = "station:0,0";
    expect(model.markerDetails(marker!)).toBeNull();
    model.state.docked = null;
    const other = landmarkSites({}, 1)[1]!;
    at(model, other);
    expect(model.useTarget).toEqual({ action: "scan", id: other.id });
    expect(scan.label()).toBeNull();
    scan.run();
    expect(model.state.progress[1].charted).toEqual([]);
    at(model, site);
    scan.run();
    expect(model.state.progress[1].charted).toContain(site.id);
    expect(model.markerDetails(marker!)).toBeNull();
  });
});

describe("chart sales", () => {
  it("draws each chart's price from quests.md's range in steps of 5, the same per chart", () => {
    const [row] = markdownTable(QUESTS, "Chart price (Stardust)").rows;
    expect(row?.[0]?.split("–").map(Number)).toEqual([...CHART_PRICE_RANGE]);
    expect(CHART_PRICE_RANGE).toEqual([20, 30]);
    for (const galaxy of GALAXY_NUMBERS) {
      const prices = landmarkSites({}, galaxy).map(({ id }) => chartPrice({}, galaxy, id));
      for (const [index, price] of prices.entries()) {
        expect([20, 25, 30]).toContain(price);
        expect(chartPrice({}, galaxy, landmarkSites({}, galaxy)[index]!.id)).toBe(price);
      }
    }
    const counts = new Map<number, number>();
    const samples = 3000;
    for (let index = 0; index < samples; index++) {
      const price = chartPrice({}, 1, `sample:${index}`);
      counts.set(price, (counts.get(price) ?? 0) + 1);
    }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual([20, 25, 30]);
    for (const count of counts.values()) {
      expect(Math.abs(count / samples - 1 / 3)).toBeLessThan(0.03);
    }
  });

  it("uses quests.md's and player-copy.md's strings", () => {
    const table = QUESTS.replace(/ +/gu, " ");
    for (const key of ["chartsTitle", "chartTitle", "chartsAbout", "chartsSold"]) {
      expect(table).toContain(`| \`${key}\` | ${label(key)} |`);
    }
    const copy = COPY.replace(/\s+/gu, " ");
    expect(copy).toContain(`- One chart: "${STATION_KEEPER_COPY.charts.one}"`);
    expect(copy).toContain(`- Several: "${STATION_KEEPER_COPY.charts.several}"`);
  });

  it("adds an unsold chart on Scan, lists it in Quests and keeps it across a save", () => {
    const model = flying();
    const [first, second] = landmarkSites({}, 1);
    scan(model, first!.id);
    expect(model.state.progress[1].unsoldCharts).toEqual([first!.id]);
    const row = () => model.quests.find(({ id }) => id === chartsQuestId(1));
    expect(row()).toMatchObject({
      galaxy: 1,
      jobType: "survey",
      line: {
        description: "Any station here will buy them.",
        kind: "job",
        reward: `${chartPrice({}, 1, first!.id)} Stardust`,
        target: null,
        text: "Sell 1 chart in Sunflower",
      },
      locations: [],
    });
    expect(row()?.line.objectives).toEqual([
      { checked: false, label: "Sell 1 chart in Sunflower" },
    ]);
    // The row has no single location, but the scanned landmark links to its sale instruction.
    expect(model.useTarget).toEqual({ action: "scan", id: first!.id });
    expect(model.contextQuestDetails).toBeNull();
    scan(model, second!.id);
    expect(model.state.progress[1].unsoldCharts).toEqual([first!.id, second!.id]);
    expect(row()?.line).toMatchObject({
      reward: `${chartsPrice({}, 1, [first!.id, second!.id])} Stardust`,
      text: "Sell 2 charts in Sunflower",
    });
    // One row per galaxy, which takes no task slot; charting leaves the track alone.
    expect(model.quests.filter(({ id }) => id.startsWith("charts:"))).toHaveLength(1);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.isTrackedQuest(chartsQuestId(1))).toBe(false);
    expect(model.trackQuest(chartsQuestId(1))).toBe(true);

    const restored = restoreSave(model.save())!;
    expect(restored.progress[1].unsoldCharts).toEqual([first!.id, second!.id]);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.quests.find(({ id }) => id === chartsQuestId(1))?.line.text).toBe(
      "Sell 2 charts in Sunflower",
    );
  });

  it.each(["discovered", "chart-only"] as const)(
    "stops and restores the %s Flint chart target from the same edge modal",
    (visibility) => {
      const model = flying();
      const flight = model.state.flight!;
      const progress = model.state.progress[1];
      const flint = worldStationById(flightStationContext(flight), ECONOMY, 1, "station:0,0")!;
      const chart = chartsQuestId(1);
      const chartSite = landmarkSites({}, 1)[0]!;
      if (visibility === "discovered") {
        progress.stations.push(flint.id);
        exploreAround(progress, [flint]);
      }
      scan(model, chartSite.id);
      expect(model.isTrackedQuest(chart)).toBe(false);
      expect(model.trackQuest(chart)).toBe(true);
      if (visibility === "chart-only") {
        // Choose the chart station from beside Flint with the actual Quest track action.
        expect(model.stopTrackingQuest(chart)).toBe(true);
        at(model, flint);
        expect(model.trackQuest(chart)).toBe(true);
        expect(progress.stations).not.toContain(flint.id);
      }
      expect(flight.track).toEqual({ id: chart, kind: "quest", station: flint.id });
      at(model, { x: flint.x + 8600, y: flint.y });
      const markerAtFlint = () =>
        model.targetMarkers(GAME_AREA, { readOnly: true }).find(({ id }) => id === flint.id);
      const marker = markerAtFlint()!;
      expect(marker.trackedLabel).toBe("Flint Station");
      expect(model.markerDetails(marker)).toMatchObject({
        kind: "point",
        point: { identified: true, label: "Flint Station" },
      });
      expect(model.markerPointTracking(marker)).toEqual({ kind: "station", tracked: true });
      const stale = markerAtFlint()!;
      const place = model.map!.places.find(({ id }) => id === flint.id)!;
      expect(place.label).toBe(marker.trackedLabel);
      expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: true });
      expect(model.mapPlaceQuests(place).some(({ id }) => id === chart)).toBe(false);
      const knowledge = structuredClone(progress.markerKnowledge);
      expect(model.toggleMarkerPointTracking(marker)).toBe(true);
      expect(flight.track).toBeUndefined();
      expect(model.trackedQuest).toBeNull();
      expect(markerAtFlint()?.trackedLabel).toBeUndefined();
      expect(model.markerPointTracking(stale)).toBeNull();
      expect(model.toggleMarkerPointTracking(stale)).toBe(false);
      expect(model.mapPlaceQuests(place)).toEqual([]);
      const resumed = relaunch(CONTENT, model.save());
      expect(resumed.isTrackedQuest(chart)).toBe(false);

      const otherStation = worldStationsNear(
        flightStationContext(flight),
        ECONOMY,
        1,
        40_000,
        flight.player,
      ).find(
        ({ id, x, y }) =>
          id !== flint.id && Math.hypot(x - flight.player.x, y - flight.player.y) < 8600,
      )!;
      expect(otherStation).toBeDefined();
      if (!progress.stations.includes(otherStation.id)) {
        progress.stations.push(otherStation.id);
      }
      expect(model.markerPointTracking(marker)).toEqual({ kind: "station", tracked: false });
      expect(model.toggleMarkerPointTracking(marker)).toBe(true);
      expect(model.isTrackedQuest(chart)).toBe(true);
      expect(flight.track).toEqual({ id: chart, kind: "quest", station: flint.id });
      expect(restoreSave(model.save())?.flight?.track).toEqual(flight.track);
      expect(markerAtFlint()?.trackedLabel).toBe("Flint Station");
      const restored = relaunch(CONTENT, model.save());
      expect(restored.state.flight?.track).toEqual(flight.track);
      expect(restored.map?.places.find(({ id }) => id === flint.id)?.label).toBe("Flint Station");
      expect(progress.stations.includes(flint.id)).toBe(visibility === "discovered");
      expect(progress.markerKnowledge).toEqual(knowledge);
      expect(progress.unsoldCharts).toEqual([chartSite.id]);
    },
  );

  it("repeats the docking instruction at an unsold Petal Seed Trail Acorn after Continue", () => {
    const model = flying();
    const station = nearestStation(model);
    const acorn = landmarkSites({}, 1).find(
      (site) => landmarkLabel(label, site) === "Petal Seed Trail Acorn",
    )!;
    scan(model, acorn.id);
    expect(model.trackQuest(chartsQuestId(1))).toBe(true);
    expect(model.state.flight!.track).toEqual({
      id: chartsQuestId(1),
      kind: "quest",
      station: station.id,
    });
    expect(model.state.flight!.taskGuidance?.completed ?? []).toEqual([]);

    const resumed = relaunch(CONTENT, model.save());
    const scanOffer = () => {
      at(resumed, acorn);
      expect(resumed.useTarget).toEqual({ action: "scan", id: acorn.id });
      const marker = resumed
        .targetMarkers(GAME_AREA, { useCalloutId: acorn.id })
        .find(({ id }) => id === acorn.id)!;
      const offer = resumed.markerUse(marker)!;
      expect(offer.label()).toBe("Scan");
      return offer;
    };
    const unsold = scanOffer();
    const before = structuredClone(resumed.state.progress[1]);
    const economy = structuredClone(resumed.state.economy);
    expect(resumed.contextLabel).toBe("Scan");
    unsold.run();
    expect(resumed.state.progress[1]).toEqual(before);
    expect(resumed.state.economy).toEqual(economy);
    resumed.step(0.05, idle);
    expect(resumed.conversation).toMatchObject({
      quest: { category: "job" },
      speaker: "astra",
      text: `We’ve already scanned this spot. Let’s dock at ${stationDisplayName(station.id)} to sell our charts.`,
    });

    closeConversation(resumed);
    dock(resumed);
    resumed.undock();
    resumed.dismissNotice();
    scanOffer().run();
    expect(resumed.state.notice).toBe("");
    expect(resumed.conversation).toMatchObject({
      speaker: "astra",
      text: "We’ve already scanned this spot. Let’s keep exploring.",
    });
    expect(resumed.drainScanOutcomes()).toEqual([]);
    closeConversation(resumed);
    Object.assign(resumed.state.progress[1], { introduced: true, stage: 1 });
    scanOffer().run();
    expect(resumed.conversation).toMatchObject({
      speaker: "astra",
      text: "We’ve already scanned this spot. Take the growers' food to the workshop.",
    });
    expect(resumed.drainScanOutcomes()).toEqual([]);
  });

  it("keeps chart guidance and ignores an unaccepted posted job when revisiting landmarks", () => {
    const model = flying();
    const station = nearestStation(model);
    const sold = landmarkSites({}, 1)[0]!;
    const unsold = landmarkSites({}, 1)[1]!;
    scan(model, sold.id);
    dock(model);
    model.undock();
    expect(model.state.progress[1].unsoldCharts).toBeUndefined();
    scan(model, unsold.id);
    expect(model.trackQuest(chartsQuestId(1))).toBe(true);
    const resumed = relaunch(CONTENT, model.save());
    postExplorationLead(1, resumed.state, {
      id: "lead:poi:1:0,0:0",
      item: "an ore pod",
      reward: 35,
      rewardIsFinal: true,
      station: station.id,
      target: { id: "", x: station.x + 1800, y: station.y },
      type: "rescue",
    });
    const name = stationDisplayName(station.id);
    const checkScan = (site: typeof sold, expected: string) => {
      at(resumed, site);
      expect(resumed.useTarget).toEqual({ action: "scan", id: site.id });
      const before = resumed.save();
      resumed.interact();
      expect(resumed.conversation?.text).toBe(`We’ve already scanned this spot. ${expected}`);
      expect(resumed.save()).toBe(before);
      expect(resumed.drainScanOutcomes()).toEqual([]);
      closeConversation(resumed);
    };

    expect(resumed.isTrackedQuest(chartsQuestId(1))).toBe(true);
    checkScan(sold, `Let’s dock at ${name} to sell our charts.`);
    expect(resumed.trackQuest(`lead:1:${station.id}`)).toBe(false);
    expect(resumed.stopTrackingQuest(chartsQuestId(1))).toBe(true);
    checkScan(sold, "Let’s keep exploring.");

    at(resumed, unsold);
    const before = resumed.save();
    resumed.interact();
    expect(resumed.save()).toBe(before);
    for (let tick = 0; tick < 100 && !resumed.conversation; tick++) {
      resumed.step(0.05, idle);
    }
    expect(resumed.conversation).toMatchObject({
      quest: { category: "job" },
      text: "We’ve already scanned this spot. Let’s dock at a station to sell our charts.",
    });
  });

  it("guides to a station after Continue when the active chart track has no saved station", () => {
    const model = flying();
    const sold = landmarkSites({}, 1)[0]!;
    const unsold = landmarkSites({}, 1)[1]!;
    model.state.progress[1].charted.push(sold.id);
    scan(model, unsold.id);
    model.state.flight!.track = { id: chartsQuestId(1), kind: "quest" };
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.progress[1].stations).toEqual([]);
    expect(resumed.isTrackedQuest(chartsQuestId(1))).toBe(true);
    expect(resumed.state.flight!.track).toEqual({ id: chartsQuestId(1), kind: "quest" });
    at(resumed, sold);
    const before = resumed.save();
    resumed.interact();
    expect(resumed.conversation?.text).toBe(
      "We’ve already scanned this spot. Let’s dock at a station to sell our charts.",
    );
    expect(resumed.save()).toBe(before);
    expect(resumed.drainScanOutcomes()).toEqual([]);
  });

  it("never sells a chart that completes the held survey", () => {
    const model = flying();
    const station = jobsStation(model);
    model.state.docked = station.id;
    const offer = model.jobBoard().find(({ type }) => type === "survey")!;
    expect(model.acceptJob(offer.id)).toBe("accepted");
    const held = structuredClone(model.state.tasks[1]!);
    model.undock();
    if (held.kind !== "job") {
      throw new Error("Expected a survey");
    }
    const other = landmarkSites({}, 1).find(({ id }) => id !== held.target.id)!;
    scan(model, other.id);
    expect(model.state.progress[1].unsoldCharts).toEqual([other.id]);
    scan(model, held.target.id);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.progress[1].unsoldCharts).toEqual([other.id]);
    expect(model.state.achievements.saleableCharts).toEqual({ 1: [other.id] });
  });

  it("withdraws an unsold chart that a later survey of its landmark pays", () => {
    const model = flying();
    const station = jobsStation(model);
    model.state.docked = station.id;
    model.jobBoard();
    const board = model.state.jobs.boards[1]![station.id]!;
    const offer = board.find(({ type }) => type === "survey")!;
    model.undock();
    scan(model, offer.target.id);
    expect(model.state.progress[1].unsoldCharts).toEqual([offer.target.id]);
    const before = model.state.economy.stardust;
    model.state.docked = station.id;
    expect(model.acceptJob(offer.id)).toBe("accepted");
    model.undock();
    model.step(0.01, idle);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBeGreaterThan(before);
    expect(model.state.progress[1].unsoldCharts).toBeUndefined();
    expect(model.state.progress[1].chartSaleReminder).toBeUndefined();
    expect(model.state.achievements.saleableCharts).toEqual({ 1: [offer.target.id] });
  });

  it("replaces a survey offer for a landmark whose chart has sold, so it never pays twice", () => {
    const model = flying();
    const station = jobsStation(model);
    model.state.docked = station.id;
    model.jobBoard();
    const offer = model.state.jobs.boards[1]![station.id]!.find(({ type }) => type === "survey")!;
    model.undock();
    scan(model, offer.target.id);
    // Unsold, the chart leaves the offer valid.
    model.state.docked = station.id;
    expect(model.jobBoard().some(({ id }) => id === offer.id)).toBe(true);
    model.undock();
    dock(model);
    expect(model.state.progress[1].unsoldCharts).toBeUndefined();
    model.undock();
    model.state.docked = station.id;
    expect(model.jobBoard().some(({ id }) => id === offer.id)).toBe(false);
    const surveys = Object.values(model.state.jobs.boards[1]!)
      .flat()
      .filter(({ type }) => type === "survey");
    expect(surveys.some(({ target }) => target.id === offer.target.id)).toBe(false);
  });

  it("sells only the docked galaxy's charts on Dock: keeper line first, then the notice", () => {
    const model = flying();
    const [first, second] = landmarkSites({}, 1);
    const whirlpool = landmarkSites({}, 3)[0]!;
    model.state.progress[1].charted.push(first!.id, second!.id);
    model.state.progress[1].unsoldCharts = [first!.id, second!.id];
    model.state.progress[3].charted.push(whirlpool.id);
    model.state.progress[3].unsoldCharts = [whirlpool.id];
    const stardust = model.state.economy.stardust;
    const paid = chartsPrice({}, 1, [first!.id, second!.id]);
    dock(model);
    expect(model.state.economy.stardust).toBe(stardust + paid);
    expect(model.state.progress[1].unsoldCharts).toBeUndefined();
    expect(model.state.progress[1].charted).toEqual([first!.id, second!.id]);
    expect(model.state.progress[3].unsoldCharts).toEqual([whirlpool.id]);
    const greeting = model.stationGreeting!;
    expect(greeting.count).toBe(2);
    const receipt = `You've been busy! Here's ${paid} Stardust for your 2 new charts.`;
    const plural = model.dockWelcome()!;
    expect(plural.line).toBe(`Come on in! We hum while we work. ${receipt}`);
    expect(plural.line.slice(...plural.chartPayout!)).toBe(`${paid} Stardust`);
    expect(relaunch(CONTENT, model.save()).dockWelcome()).toEqual(plural);
    expect(model.state.notice).toBe(`Charts sold: +${paid} Stardust`);
    // The notice shows over the Station page, not in flight's slot, and Undock ends it.
    expect(model.noticeOpacity).toBe(0);
    expect(model.dockedNotice).toEqual({
      opacity: 1,
      text: expect.objectContaining({ text: `Charts sold: +${paid} Stardust` }) as unknown,
    });
    expect(model.quests.some(({ id }) => id === chartsQuestId(1))).toBe(false);
    expect(model.quests.some(({ id }) => id === chartsQuestId(3))).toBe(true);
    model.undock();
    expect(model.state.notice).toBe("");
    expect(model.dockedNotice).toBeNull();
    expect(model.noticeOpacity).toBe(0);

    // A chart sells once; a later docking with one new chart names its landmark.
    scan(model, landmarkSites({}, 1)[2]!.id);
    const before = model.state.economy.stardust;
    const price = chartPrice({}, 1, landmarkSites({}, 1)[2]!.id);
    dock(model);
    expect(model.state.economy.stardust).toBe(before + price);
    const name = landmarkLabel(label, landmarkSites({}, 1)[2]!);
    const singular = model.dockWelcome()!;
    expect(singular.line).toContain(
      `Hear that hum? That's us at work. A chart of ${name}! Here's your ${price} Stardust.`,
    );
    expect(singular.line.slice(...singular.chartPayout!)).toBe(`${price} Stardust`);
    expect(relaunch(CONTENT, model.save()).dockWelcome()).toEqual(singular);
    model.undock();
    const after = model.state.economy.stardust;
    dock(model);
    expect(model.state.economy.stardust).toBe(after);
    expect(model.dockWelcome()!.line).toMatch(/^We see a lot of tool kits coming through here\./u);
    expect(model.dockWelcome()!.chartPayout).toBeUndefined();
  });

  it("gives a Phantom chart receipt priority over the stage's second line", () => {
    const model = flying(6);
    const progress = model.state.progress[6];
    progress.phantom = {
      broken: PHANTOM_DESTINATIONS.slice(0, 1),
      flagshipKnown: false,
      freed: [],
    };
    const chart = landmarkSites({}, 6)[0]!;
    progress.charted.push(chart.id);
    progress.unsoldCharts = [chart.id];
    const before = model.state.economy.stardust;
    const price = chartPrice({}, 6, chart.id);
    const station = dock(model);
    const welcome = model.dockWelcome()!;
    const name = landmarkLabel(label, chart);
    expect(welcome.line).toBe(
      `Is it true? You broke a blockade? A chart of ${name}! Here's your ${price} Stardust.`,
    );
    expect(welcome.line.slice(...welcome.chartPayout!)).toBe(`${price} Stardust`);
    expect(model.state.economy.stardust).toBe(before + price);
    expect(progress.unsoldCharts).toBeUndefined();

    const continued = relaunch(CONTENT, model.save());
    expect(continued.dockWelcome()).toEqual(welcome);
    continued.undock();
    expect(dock(continued)).toBe(station);
    expect(continued.dockWelcome()!.line).toBe("The Admiral won't like this. But we do.");
    expect(continued.state.economy.stardust).toBe(before + price);
  });

  it("sells each chart at its own drawn price", () => {
    const model = flying(3);
    const charts = landmarkSites({}, 3)
      .slice(0, 3)
      .map(({ id }) => id);
    model.state.progress[3].charted.push(...charts);
    model.state.progress[3].unsoldCharts = [...charts];
    const stardust = model.state.economy.stardust;
    const paid = charts.reduce((sum, id) => sum + chartPrice({}, 3, id), 0);
    dock(model);
    expect(model.state.economy.stardust).toBe(stardust + paid);
    expect(model.state.notice).toBe(`Charts sold: +${paid} Stardust`);
  });

  it("shows the sale's notice once for its time while docked, and not after Undock", () => {
    const model = flying();
    unsoldChart(model);
    dock(model);
    model.tickHeldFlight(1.9);
    expect(model.dockedNotice?.opacity).toBe(1);
    model.tickHeldFlight(0.35);
    expect(model.dockedNotice?.opacity).toBeCloseTo(0.5);
    model.tickHeldFlight(0.3);
    expect(model.dockedNotice).toBeNull();
    model.undock();
    expect(model.state.notice).toBe("");
    // Nothing sells at the next docking, so nothing shows.
    dock(model);
    expect(model.dockedNotice).toBeNull();
  });

  it("shows a docked save's sale notice on the Station page, and not after Undock", () => {
    const model = flying();
    unsoldChart(model);
    dock(model);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.dockedNotice).toEqual(model.dockedNotice);
    resumed.undock();
    expect(resumed.state.notice).toBe("");
  });

  it("restores charts saved before chart sales as sold, and rejects stray charts", () => {
    const model = flying();
    const [first, second] = landmarkSites({}, 1);
    model.state.progress[1].charted.push(first!.id, second!.id);
    type Saved = { progress: Record<string, { unsoldCharts?: unknown }> };
    const saved = JSON.parse(model.save()) as Saved;
    expect(saved.progress[1]).not.toHaveProperty("unsoldCharts");
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.progress[1].charted).toEqual([first!.id, second!.id]);
    expect(resumed.quests.some(({ id }) => id === chartsQuestId(1))).toBe(false);
    const stardust = resumed.state.economy.stardust;
    dock(resumed);
    expect(resumed.state.economy.stardust).toBe(stardust);
    expect(resumed.state.notice).toBe("");

    for (const unsoldCharts of [[landmarkSites({}, 1)[3]!.id], [first!.id, first!.id], "x"]) {
      const galaxy = { ...saved.progress[1], unsoldCharts };
      expect(restoreSave({ ...saved, progress: { ...saved.progress, 1: galaxy } })).toBeNull();
    }
  });

  it("unlocks Cartographer on the fiftieth actual saleable chart, once", () => {
    const model = flying();
    const prior = landmarkSites({}, 2)
      .slice(0, 49)
      .map(({ id }) => id);
    expect(prior).toHaveLength(49);
    model.state.achievements.saleableCharts = { 2: prior };
    const first = landmarkSites({}, 1)[0]!;
    const entry = () => model.achievements.find(({ id }) => id === "chartCollector");
    expect(entry()?.progress).toEqual({ have: 49, need: 50 });
    scan(model, first.id);
    expect(entry()?.unlocked).toBe(true);
    expect(model.state.achievements.saleableCharts[1]).toEqual([first.id]);
    expect(listen(model, 180, "achievement:chartCollector")).toContain(
      "achievement:chartCollector",
    );
    dock(model);
    expect(model.state.progress[1].unsoldCharts).toBeUndefined();
    expect(model.state.achievements.saleableCharts[1]).toEqual([first.id]);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.achievements.saleableCharts).toEqual({ 1: [first.id], 2: prior });
    expect(resumed.achievements.find(({ id }) => id === "chartCollector")?.unlocked).toBe(true);
    resumed.undock();
    expect(listen(resumed, 90, "unused")).not.toContain("achievement:chartCollector");
  });

  it("coalesces chart acquisitions into one delayed reminder and persists its playback", () => {
    const model = flying();
    const [first, second, third] = landmarkSites({}, 1);
    scan(model, first!.id);
    expect(model.drainScanOutcomes()).toMatchObject([{ chartAcquired: true, targetId: first!.id }]);
    const progress = model.state.progress[1];
    expect(progress.chartSaleReminder?.remaining).toBe(60);
    listen(model, 10, "unused");
    const pending = progress.chartSaleReminder!;
    expect(pending.remaining).toBeLessThan(60);
    scan(model, second!.id);
    expect(progress.chartSaleReminder).toBe(pending);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.progress[1].chartSaleReminder).toEqual(pending);
    expect(listen(resumed, 180, "guidance:chart-sale:1")).toContain("guidance:chart-sale:1");
    expect(resumed.state.progress[1].chartSaleReminder).toEqual({ played: true, remaining: 0 });
    expect(listen(resumed, 90, "unused")).not.toContain("guidance:chart-sale:1");
    scan(resumed, third!.id);
    expect(resumed.state.progress[1].chartSaleReminder).toEqual({ remaining: 60 });
    dock(resumed);
    expect(resumed.state.progress[1].chartSaleReminder).toBeUndefined();
  });

  it("suspends the pending reminder during flight in another galaxy", () => {
    const model = flying();
    scan(model, landmarkSites({}, 1)[0]!.id);
    listen(model, 10, "unused");
    const pending = { ...model.state.progress[1].chartSaleReminder! };
    model.returnHome();
    model.startGalaxy(3);
    expect(model.state.flight?.galaxy).toBe(3);
    expect(listen(model, 75, "unused")).not.toContain("guidance:chart-sale:1");
    expect(model.state.progress[1].chartSaleReminder).toEqual(pending);
    expect(restoreSave(model.save())?.progress[1].chartSaleReminder).toEqual(pending);
  });

  it("plays Astra's chart hint once a save, after the first chart's mapped line", () => {
    const model = flying();
    const [first, second] = landmarkSites({}, 1);
    scan(model, first!.id);
    // The scan's lines play the conversation gap apart, the hint after the mapped line.
    const heard = listen(model, 120, "hint:chart");
    expect(heard).toContain("hint:chart");
    const mapped = heard.findIndex((instance) =>
      /^(?:poi:1:(?:namedLandmark|generatedLandmark):|reaction:mapped)/u.test(instance),
    );
    expect(mapped).toBeGreaterThanOrEqual(0);
    expect(mapped).toBeLessThan(heard.indexOf("hint:chart"));
    expect(model.state.seenConversations).toContain("hint:chart");
    scan(model, second!.id);
    expect(listen(model, 60, "hint:chart")).not.toContain("hint:chart");
  });
});
