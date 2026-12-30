import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { galaxyProjects } from "../data/projects.ts";
import { radarRanges } from "../data/ranges.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createFlight, ensureDestinationAt, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkLabel, landmarkSites } from "./landmarks.ts";
import type { MapPlace } from "./map.ts";
import { markerKnowledgeStore } from "./markerBindings.ts";
import { flightStationContext, stationDisplayName, worldStationsNear } from "./stations/index.ts";
import type { FlightState, HeldJob } from "./types.ts";
import { flightWorldContext, worldPoint } from "./world/index.ts";

/** The level 1 radar's points of interest range. */
const PLACES_RANGE = radarRanges(1).places;

/**
 * A Sunflower flight on the food step, the workshop it names known and far to the west, and a
 * known salvagers' yard far to the east that a delivery names.
 */
function fixture() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  const flight = createFlight(CONTENT, 1, 7, { known: [] });
  flight.player = { x: 0, y: 0 };
  flight.objects = [];
  Object.assign(model.state, {
    flight,
    mode: "space",
    prologueSeen: true,
    selectedGalaxy: 1,
    started: true,
    unlocked: [1],
  });
  const progress = model.state.progress[1];
  exploreAround(progress, [flight.player]);
  Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
  const workshop = ensureDestinationAt(CONTENT, "workshop", { x: -6000, y: 0 }, flight);
  const growers = ensureDestinationAt(CONTENT, "growers", { x: 0, y: 6000 }, flight);
  const salvagers = ensureDestinationAt(CONTENT, "salvagers", { x: 6000, y: 0 }, flight);
  progress.known.push(workshop.id, growers.id, salvagers.id);
  return { flight, growers, model, progress, salvagers, workshop };
}

/** A delivery from the growers, its seeds aboard, bound for `target`. */
function delivery(target: { id: string; x: number; y: number }): HeldJob {
  return {
    carrying: true,
    id: "delivery",
    item: "seeds",
    kind: "job",
    reward: 17,
    rewardIsFinal: true,
    station: "growers",
    target: { id: target.id, x: target.x, y: target.y },
    type: "delivery",
  };
}

/** Accepts a job from the galaxy's first station's board and undocks; returns its quest id. */
function acceptJob(model: GameModel, flight: FlightState): string {
  const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
    x: 0,
    y: 0,
  })[0]!;
  ensureStation(CONTENT, station.id, flight);
  model.state.docked = station.id;
  const offer = model.jobBoard().find(({ kind }) => kind === "job")!;
  expect(model.acceptJob(offer.id)).toBe("accepted");
  model.undock();
  return `job:1:${offer.id}`;
}

const tracked = (model: GameModel) =>
  model
    .targetMarkers(GAME_AREA)
    .filter(({ trackedLabel }) => trackedLabel !== undefined)
    .map(({ id, taskCategory }) => ({ id, taskCategory }));

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
/** One frame: the model looks at the quests' steps, as it does every frame in flight. */
const look = (model: GameModel) => model.step(0.001, idle);

describe("quest tracking", () => {
  it("tracks one thing at a time: each new track replaces the last", () => {
    const { flight, growers, model, progress, salvagers, workshop } = fixture();
    exploreAround(progress, [growers, salvagers, workshop]);
    expect(model.trackedQuest).toBe("story:1:1");
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
    model.state.tasks[1] = delivery(salvagers);
    expect(model.canTrackQuest("job:1:delivery")).toBe(true);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.trackedQuest).toBe("job:1:delivery");
    expect(model.isTrackedQuest("story:1:1")).toBe(false);
    expect(model.canTrackQuest("story:1:1")).toBe(true);
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
    // A point replaces the quest, and a quest the point.
    flight.track = { id: growers.id, kind: "point" };
    expect(model.trackedQuest).toBeNull();
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "generic" }]);
    expect(model.trackQuest("story:1:1")).toBe(true);
    expect(flight.track).toEqual({ kind: "story" });
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
    // With no unsold charts there is no chart sale row to track.
    expect(model.canTrackQuest(chartsQuestId(1))).toBe(false);
    expect(model.trackQuest(chartsQuestId(1))).toBe(false);
  });

  it("offers the Galaxy shortcut for the current tracked story or accepted job only", () => {
    const { flight, model, progress } = fixture();
    model.state.unlocked.push(3);
    expect(model.galaxyMapQuest).toBeNull();
    expect(model.openGalaxyMap()).toBe(true);
    expect(model.galaxyMapQuest).toEqual({ id: "story:1:1", kind: "story" });
    Object.assign(progress, { questItem: "toolkit", stage: 2 });
    expect(model.galaxyMapQuest).toEqual({ id: "story:1:2", kind: "story" });
    model.stepGalaxy(1);
    expect(model.galaxyMapQuest).toBeNull();
    model.stepGalaxy(-1);
    expect(model.galaxyMapQuest).toEqual({ id: "story:1:2", kind: "story" });
    progress.resolved = true;
    expect(model.galaxyMapQuest).toBeNull();
    model.closeGalaxyMap();

    const job = acceptJob(model, flight);
    expect(model.openGalaxyMap()).toBe(true);
    expect(model.galaxyMapQuest).toEqual({ id: job, kind: "job" });
    expect(model.stopTrackingQuest(job)).toBe(true);
    expect(model.galaxyMapQuest).toBeNull();
    expect(model.trackQuest(job)).toBe(true);
    expect(model.galaxyMapQuest).toEqual({ id: job, kind: "job" });
  });

  it("rejects tracking a posted lead and keeps it out of the Galaxy footer", () => {
    const { growers, model } = fixture();
    model.state.jobs.boards[1] = {
      [growers.id]: [
        {
          id: "lead:poi:search",
          item: "a watering can",
          reward: 17,
          rewardIsFinal: true,
          station: growers.id,
          target: { id: "search", x: 200, y: 200 },
          type: "search",
        },
      ],
    };
    expect(model.stopTrackingQuest("story:1:1")).toBe(true);
    expect(model.openGalaxyMap()).toBe(true);
    expect(model.trackQuest(`lead:1:${growers.id}`)).toBe(false);
    expect(model.trackedQuest).toBeNull();
    expect(model.galaxyMapQuest).toBeNull();
  });

  it("keeps tracked unsold charts out of the Galaxy footer", () => {
    const { model, progress } = fixture();
    progress.unsoldCharts = ["charted"];
    expect(model.openGalaxyMap()).toBe(true);
    const charts = chartsQuestId(1);
    expect(model.trackQuest(charts)).toBe(true);
    expect(model.trackedQuest).toBe(charts);
    expect(model.galaxyMapQuest).toBeNull();
  });

  it("tracks an accepted job, replacing the story", () => {
    const { flight, model } = fixture();
    expect(model.trackedQuest).toBe("story:1:1");
    const job = acceptJob(model, flight);
    expect(model.trackedQuest).toBe(job);
  });

  it("untracks to nothing, with no fallback to the story or a held activity", () => {
    const { flight, model } = fixture();
    const job = acceptJob(model, flight);
    expect(model.stopTrackingQuest(job)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.trackedQuest).toBeNull();
    expect(tracked(model)).toEqual([]);
    expect(model.canTrackQuest(job)).toBe(true);
    expect(model.canTrackQuest("story:1:1")).toBe(true);
    expect(model.stopTrackingQuest(job)).toBe(false);
    expect(model.trackQuest("story:1:1")).toBe(true);
    expect(model.stopTrackingQuest("story:1:1")).toBe(true);
    expect(model.trackedQuest).toBeNull();
    // A held activity does not take over the empty track.
    expect(model.dropJob()).toBe(true);
    model.state.tasks[1] = {
      id: "supplyRun",
      kind: "activity",
      place: "growers",
      reward: 30,
      rewardIsFinal: true,
    };
    look(model);
    expect(model.trackedQuest).toBeNull();
    expect(model.canTrackQuest("activity:1:supplyRun")).toBe(true);
  });

  it("follows a tracked quest to its next objective and leaves nothing once it ends", () => {
    const { model, progress, salvagers } = fixture();
    look(model);
    progress.questItem = null;
    progress.stage = 2;
    look(model);
    expect(model.trackedQuest).toBe("story:1:2");
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false };
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    look(model);
    model.state.tasks[1] = delivery(salvagers);
    look(model);
    expect(model.trackedQuest).toBe("job:1:delivery");
    expect(model.dropJob()).toBe(true);
    look(model);
    expect(model.trackedQuest).toBeNull();
    expect(model.state.flight!.track).toBeUndefined();
  });

  it("tracks a quest whose objective Ada completes only while nothing is tracked", () => {
    const { flight, model, progress, salvagers } = fixture();
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false };
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    look(model);
    // The untracked story's next step leaves the tracked job.
    progress.questItem = null;
    progress.stage = 2;
    look(model);
    expect(model.trackedQuest).toBe("job:1:delivery");
    // With nothing tracked, the job's completed pickup makes it the track.
    expect(model.stopTrackingQuest("job:1:delivery")).toBe(true);
    look(model);
    model.state.tasks[1] = delivery(salvagers);
    look(model);
    expect(model.trackedQuest).toBe("job:1:delivery");
    // With nothing tracked, the story's next step makes it the track.
    expect(model.stopTrackingQuest("job:1:delivery")).toBe(true);
    progress.stage = 3;
    look(model);
    expect(model.trackedQuest).toBe("story:1:3");
    // A tracked point stays when an untracked quest ends.
    flight.track = { id: salvagers.id, kind: "point" };
    look(model);
    expect(model.dropJob()).toBe(true);
    look(model);
    expect(flight.track).toEqual({ id: salvagers.id, kind: "point" });
  });

  it("tracks the story Ada takes on in dialogue, replacing the track", () => {
    const { flight, growers, model, progress } = fixture();
    Object.assign(progress, { introduced: false, questItem: null, stage: 0 });
    const job = acceptJob(model, flight);
    look(model);
    flight.player = { x: growers.x, y: growers.y - 40 };
    flight.velocity = { x: 0, y: 0 };
    look(model);
    expect(model.trackedQuest).toBe(job);
    model.interact();
    expect(progress.introduced).toBe(true);
    expect(model.trackedQuest).toBe("story:1:1");
  });

  it("keeps the track through a save and a new visit; once its quest ends, the story step or nothing", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    Object.assign(model.state.progress[1], { introduced: true, questItem: "food", stage: 1 });
    expect(model.trackedQuest).toBe("story:1:1");
    const job = acceptJob(model, model.state.flight!);
    expect(restoreSave(model.save())?.flight?.track).toEqual({ id: job, kind: "quest" });
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.trackedQuest).toBe(job);
    expect(model.stopTrackingQuest(job)).toBe(true);
    expect(restoreSave(model.save())?.flight?.track).toBeUndefined();
    // A new visit resumes the track.
    resumed.returnHome();
    expect(resumed.trackedQuest).toBeNull();
    resumed.startGalaxy(1);
    expect(resumed.trackedQuest).toBe(job);
    resumed.returnHome();
    delete resumed.state.tasks[1];
    resumed.startGalaxy(1);
    expect(resumed.trackedQuest).toBe("story:1:1");
    // With the story complete, arriving tracks nothing.
    resumed.returnHome();
    resumed.state.progress[1].resolved = true;
    resumed.startGalaxy(1);
    expect(resumed.trackedQuest).toBeNull();
    expect(tracked(resumed)).toEqual([]);
  });
});

function mapPlace(model: GameModel, id: string): MapPlace {
  const place = model.map?.places.find((entry) => entry.id === id);
  expect(place, id).toBeDefined();
  return place!;
}

describe("edge marker point tracking", () => {
  it("stops the survey already tracked at Wave Light from its open marker Details", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const flight = createFlight(CONTENT, 3, 7, { known: [] });
    Object.assign(model.state, {
      flight,
      mode: "space",
      prologueSeen: true,
      selectedGalaxy: 3,
      started: true,
      unlocked: [1, 2, 3],
    });
    const progress = model.state.progress[3];
    Object.assign(progress, { introduced: true, resolved: true });
    const beacon = landmarkSites({}, 3).find(
      (site) => landmarkLabel((key) => CONTENT.labels[key], site) === "Wave Light",
    )!;
    flight.player = { x: beacon.x, y: beacon.y - 600 };
    exploreAround(progress, [beacon]);
    markerKnowledgeStore(progress, flight, () => true).set(beacon.id, "identified");
    model.state.tasks[3] = {
      ...delivery(beacon),
      id: "wave-light-survey",
      item: "chart",
      type: "survey",
    };
    const survey = "job:3:wave-light-survey";
    expect(model.trackQuest(survey)).toBe(true);

    const marker = model
      .targetMarkers(GAME_AREA, { readOnly: true })
      .find(({ id }) => id === beacon.id)!;
    expect(marker).toMatchObject({ identified: true, trackedLabel: "Wave Light" });
    const details = model.markerDetails(marker);
    if (details?.kind !== "quest") {
      throw new Error("Wave Light should offer Quest Details");
    }
    const actions = model.markerQuestActions(marker, details.details);
    expect(actions.details()?.quests.map(({ id }) => id)).toEqual([survey]);
    expect(model.mapTracking(mapPlace(model, beacon.id))?.tracked).toBe(true);
    const knowledge = structuredClone(progress.markerKnowledge);
    expect(actions.tracking()?.tracked).toBe(true);
    expect(actions.toggle()).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.mapTracking(mapPlace(model, beacon.id))?.tracked).toBe(false);
    expect(actions.tracking()?.tracked).toBe(false);
    expect(actions.details()?.quests.map(({ id }) => id)).toEqual([survey]);
    expect(actions.toggle()).toBe(true);
    expect(model.trackedQuest).toBe(survey);
    expect(progress.markerKnowledge).toEqual(knowledge);
  });

  it("uses one disclosed name across Local Map, tracked HUD and marker Details", () => {
    const { flight, growers, model, progress } = fixture();
    progress.resolved = true;
    const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
      x: 0,
      y: 0,
    })[0]!;
    ensureStation(CONTENT, station.id, flight);
    progress.stations.push(station.id);
    const site = landmarkSites({}, 1).find(({ nameWords }) => nameWords !== undefined)!;
    progress.charted.push(site.id);
    exploreAround(progress, [station, site, growers]);

    for (const [point, name] of [
      [growers, "Growers' Outpost"],
      [station, stationDisplayName(station.id)],
      [site, landmarkLabel((key) => CONTENT.labels[key], site)],
    ] as const) {
      flight.player = { x: point.x, y: point.y + 1000 };
      expect(mapPlace(model, point.id)).toMatchObject({ identified: true, label: name });
      expect(model.toggleMapTracking(mapPlace(model, point.id))).toBe(true);
      const marker = model
        .targetMarkers(GAME_AREA, { readOnly: true })
        .find(({ id }) => id === point.id);
      expect(marker).toMatchObject({ identified: true, trackedLabel: name });
      expect(model.markerDetails(marker!)).toMatchObject({ point: { label: name } });
      expect(model.toggleMapTracking(mapPlace(model, point.id))).toBe(true);
    }

    model.state.docked = station.id;
    expect(model.dockedStationName).toBe(stationDisplayName(station.id));
  });

  it("toggles the same unknown marker twice outside the explored map, replacing the quest track", () => {
    const { flight, growers, model, progress, salvagers, workshop } = fixture();
    progress.known = progress.known.filter((id) => id !== growers.id);
    progress.explored = "";
    growers.y = 2000;
    const knowledge = markerKnowledgeStore(progress, flight, (id) => id === growers.id);
    knowledge.set(growers.id, "sensed");
    model.state.tasks[1] = delivery(salvagers);
    expect(model.trackQuest("job:1:delivery")).toBe(true);

    const markers = () => model.targetMarkers(GAME_AREA, { readOnly: true });
    const marker = markers().find(({ id }) => id === growers.id)!;
    expect(marker).toMatchObject({ identified: false });
    expect(model.markerDetails(marker)).toMatchObject({ point: { identified: false } });
    expect(model.markerDetails(marker)?.point).not.toHaveProperty("label");
    expect(model.map?.places.some(({ id }) => id === growers.id)).toBe(false);
    expect(model.markerPointTracking(marker)).toEqual({ kind: "other", tracked: false });
    expect(model.markerPointTracking({ ...marker })).toBeNull();
    expect(model.toggleMarkerPointTracking({ ...marker })).toBe(false);
    const before = structuredClone(progress);
    expect(model.toggleMarkerPointTracking(marker)).toBe(true);
    expect(flight.track).toEqual({ id: growers.id, kind: "point" });
    expect(model.trackedQuest).toBeNull();
    expect(model.markerPointTracking(marker)).toEqual({ kind: "other", tracked: true });
    expect(markers().find(({ id }) => id === growers.id)).toMatchObject({
      identified: false,
      symbol: "destination",
      trackedLabel: "Unknown signal",
    });

    flight.player = { x: growers.x, y: growers.y - 5 };
    expect(markers().find(({ id }) => id === growers.id)).toMatchObject({
      identified: false,
      onScreen: true,
      trackedLabel: "Unknown signal",
    });
    expect(model.toggleMarkerPointTracking(marker)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(markers().some(({ id }) => id === growers.id)).toBe(false);
    expect(markers().some(({ id }) => id === workshop.id)).toBe(false);
    expect(model.trackedQuest).toBeNull();
    expect(progress).toEqual(before);
  });

  it("tracks a retained unknown point again from the same modal after stopping it at 8600", () => {
    const { flight, growers, model, progress } = fixture();
    progress.known = progress.known.filter((id) => id !== growers.id);
    const knowledge = markerKnowledgeStore(progress, flight, (id) => id === growers.id);
    knowledge.set(growers.id, "sensed");
    growers.y = 2000;
    const findMarker = () =>
      model.targetMarkers(GAME_AREA, { readOnly: true }).find(({ id }) => id === growers.id);
    expect(model.toggleMarkerPointTracking(findMarker()!)).toBe(true);

    growers.y = 8600;
    flight.world.notables[growers.id] = growers;
    flight.objects = flight.objects.filter(({ id }) => id !== growers.id);
    const far = findMarker()!;
    const otherView = findMarker()!;
    expect(model.markerDetails(far)).toMatchObject({
      kind: "point",
      point: { distance: 8600, identified: false },
    });
    expect(model.markerPointTracking(far)).toEqual({ kind: "other", tracked: true });
    expect(model.toggleMarkerPointTracking(far)).toBe(true);
    expect(findMarker()).toBeUndefined();
    expect(model.markerPointTracking(otherView)).toBeNull();
    expect(model.markerPointTracking(far)).toEqual({ kind: "other", tracked: false });
    expect(model.toggleMarkerPointTracking(far)).toBe(true);
    expect(findMarker()).toMatchObject({
      id: growers.id,
      identified: false,
      trackedLabel: "Unknown signal",
    });
    expect(knowledge.get(growers.id)).toBe("sensed");
    expect(progress.charted).toEqual([]);

    expect(model.toggleMarkerPointTracking(far)).toBe(true);
    flight.world.notables[growers.id] = null;
    expect(model.markerPointTracking(far)).toBeNull();
    expect(model.toggleMarkerPointTracking(far)).toBe(false);
    flight.world.notables[growers.id] = growers;
    knowledge.set(growers.id, "identified");
    expect(model.markerPointTracking(far)).toBeNull();
    expect(model.toggleMarkerPointTracking(far)).toBe(false);
    expect(flight.track).toBeUndefined();
  });

  it("revalidates the flight, marker disclosure, quests and live target before changing the track", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    progress.known = progress.known.filter((id) => id !== growers.id);
    growers.y = 2000;
    markerKnowledgeStore(progress, flight, (id) => id === growers.id).set(growers.id, "sensed");
    const findMarker = () =>
      model.targetMarkers(GAME_AREA, { readOnly: true }).find(({ id }) => id === growers.id)!;
    const original = findMarker();
    expect(model.markerPointTracking(original)).toEqual({ kind: "other", tracked: false });
    growers.y = PLACES_RANGE + 1;
    expect(model.toggleMarkerPointTracking(original)).toBe(false);
    growers.y = 2000;
    expect(model.toggleMarkerPointTracking(original)).toBe(true);
    growers.hp = 0;
    expect(model.markerPointTracking(original)).toBeNull();
    expect(model.toggleMarkerPointTracking(original)).toBe(false);
    growers.hp = 1;

    model.markerTargetDisplayed(growers.id);
    expect(model.toggleMarkerPointTracking(original)).toBe(false);
    const identified = findMarker();
    expect(model.markerPointTracking(identified)).toEqual({ kind: "other", tracked: true });
    model.state.tasks[1] = delivery(salvagers);
    expect(model.markerDetails(identified)).toMatchObject({ kind: "quest" });
    expect(model.markerPointTracking(identified)).toBeNull();
    expect(model.toggleMarkerPointTracking(identified)).toBe(false);
    expect(flight.track).toEqual({ id: growers.id, kind: "point" });

    delete model.state.tasks[1];
    model.returnHome();
    model.startGalaxy(1);
    expect(model.state.flight).not.toBe(flight);
    expect(model.state.flight?.track).toEqual({ kind: "story" });
    expect(model.toggleMarkerPointTracking(identified)).toBe(false);
  });
});

describe("Map tracking", () => {
  it("tracks the held Whirlpool whistle Search from its Map search marker, inside or outside", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const flight = createFlight(CONTENT, 3, 7, { known: [] });
    Object.assign(model.state, { flight, mode: "space", selectedGalaxy: 3 });
    const search = "whistle";
    const id = "job:3:whistle";
    const target = { id: "", x: 5000, y: 0 };
    model.state.tasks[3] = {
      id: search,
      item: "whale-call whistle",
      kind: "job",
      reward: 35,
      rewardIsFinal: true,
      spot: { x: 5100, y: 0 },
      station: "station:0,0",
      target,
      type: "search",
    };

    for (const point of [{ x: target.x - 2000, y: target.y }, target]) {
      flight.player = { x: point.x, y: point.y };
      expect(model.indicatorTargets.some(({ kind }) => kind === "job")).toBe(point !== target);
      const place = mapPlace(model, "job:whistle");
      expect(place).toMatchObject({ identified: true, jobType: "search", kind: "job" });
      const [details] = model.mapPlaceQuests(place);
      expect(details?.id).toBe(id);
      expect(model.mapTracking(place)).toEqual({ kind: "other", tracked: false });
      expect(model.toggleMapTracking(place)).toBe(true);
      expect(flight.track).toEqual({ id, kind: "quest" });
      expect(model.isTrackedQuest(details!.id)).toBe(true);
      expect(model.mapTracking(place)).toEqual({ kind: "other", tracked: true });
      expect(model.toggleMapTracking(place)).toBe(true);
      expect(flight.track).toBeUndefined();
      expect(model.isTrackedQuest(details!.id)).toBe(false);
    }
  });

  it("keeps a signal a point track after identification, and each Map Track replaces the track", () => {
    const { flight, growers, model, progress, salvagers, workshop } = fixture();
    progress.known = progress.known.filter((id) => id !== growers.id);
    exploreAround(progress, [growers, salvagers, workshop]);
    model.state.tasks[1] = delivery(salvagers);
    expect(model.trackQuest("job:1:delivery")).toBe(true);

    const unknown = mapPlace(model, growers.id);
    expect(unknown.identified).toBe(false);
    expect(model.mapTracking(unknown)).toEqual({ kind: "other", tracked: false });
    const before = model.saveDocument();
    expect(model.toggleMapTracking(unknown)).toBe(true);
    expect(model.state.progress[1].markerKnowledge).toEqual(before.progress[1].markerKnowledge);
    expect(Math.hypot(growers.x - flight.player.x, growers.y - flight.player.y)).toBeGreaterThan(
      PLACES_RANGE,
    );
    expect(model.targetMarkers(GAME_AREA, { readOnly: true })).toContainEqual(
      expect.objectContaining({
        id: growers.id,
        identified: false,
        onScreen: false,
        symbol: "destination",
        taskCategory: "generic",
        trackedLabel: "Unknown signal",
      }),
    );
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "generic" }]);

    // Identified as the job's pickup, it stays a point track.
    model.markerTargetDisplayed(growers.id);
    const identified = mapPlace(model, growers.id);
    expect(identified).toMatchObject({ identified: true, symbol: "growers", tracked: "manual" });
    expect(identified.questLinks?.map(({ id }) => id)).toEqual(["job:1:delivery"]);
    expect(model.mapTracking(identified)).toEqual({ kind: "other", tracked: true });
    expect(model.toggleMapTracking(unknown)).toBe(false);
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "generic" }]);

    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(flight.track).toEqual({ kind: "story" });
    expect(model.toggleMapTracking(mapPlace(model, salvagers.id))).toBe(true);
    expect(flight.track).toEqual({ id: "job:1:delivery", kind: "quest" });
    expect(model.mapTracking(mapPlace(model, growers.id))).toEqual({
      kind: "other",
      tracked: false,
    });
    expect(model.toggleMapTracking(mapPlace(model, growers.id))).toBe(true);
    expect(flight.track).toMatchObject({ id: growers.id, kind: "point" });
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "generic" }]);
    expect(model.state.tasks[1]).toMatchObject({ id: "delivery" });
  });

  it("keeps a point that becomes a quest target a point until the existing pin is cleared", () => {
    const { model, progress, workshop } = fixture();
    // Before the story is introduced, this is an ordinary unknown signal.
    progress.introduced = false;
    progress.known = progress.known.filter((id) => id !== workshop.id);
    exploreAround(progress, [workshop]);
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    progress.introduced = true;
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
    expect(mapPlace(model, workshop.id).tracked).toBe("manual");
    expect(model.mapTracking(mapPlace(model, workshop.id))).toEqual({
      kind: "other",
      tracked: true,
    });
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(tracked(model)).toEqual([]);
    expect(model.state.flight?.track).toBeUndefined();
    expect(model.mapTracking(mapPlace(model, workshop.id))).toEqual({
      kind: "other",
      tracked: false,
    });
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
  });

  it("keeps a wrapped selection through Continue, clears a tombstone and resumes on a new visit", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const progress = model.state.progress[1];
    const side = flightWorldContext(flight).worldSide!;
    const site = landmarkSites({}, 1)[0]!;
    flight.player = { x: site.x - side + 8000, y: site.y };
    exploreAround(progress, [site]);
    expect(model.toggleMapTracking(mapPlace(model, site.id))).toBe(true);
    const original = model.save();
    const stored = restoreSave(original);
    expect(stored?.flight?.track).toEqual({ id: site.id, kind: "point" });
    const continued = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, original);
    continued.continueGame();
    const resumed = continued.state.flight!;
    const image = worldPoint(flightWorldContext(resumed), resumed.player, site);
    expect(continued.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: site.id, trackedLabel: "Unknown signal", ...image }),
    );
    resumed.player = { x: image.x + 10, y: image.y };
    expect(continued.targetMarkers(GAME_AREA, { readOnly: true })).toContainEqual(
      expect.objectContaining({ id: site.id, onScreen: true, trackedLabel: "Unknown signal" }),
    );
    resumed.world.notables[site.id] = null;
    continued.step(0.05, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(continued.state.flight?.track).toBeUndefined();
    expect(continued.targetMarkers(GAME_AREA)).not.toContainEqual(
      expect.objectContaining({ id: site.id, trackedLabel: "Unknown signal" }),
    );

    const departing = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, original);
    departing.continueGame();
    departing.returnHome();
    departing.startGalaxy(1);
    expect(departing.state.flight?.track).toEqual({ id: site.id, kind: "point" });
    const bad = JSON.parse(original);
    bad.flight.track = { id: "", kind: "point" };
    expect(restoreSave(bad)).toBeNull();
  });

  it("shares an off-hop delivery link with Job Details while rejecting copied places", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    const project = galaxyProjects(1).find(({ site }) => site === growers.id)!;
    progress.resolved = true;
    exploreAround(progress, [growers, salvagers]);
    model.state.tasks[1] = delivery(salvagers);
    const place = mapPlace(model, growers.id);
    expect(model.mapTracking(place)).toEqual({ kind: "other", tracked: false });
    expect(model.mapPlaceQuests(place).map(({ id }) => id)).toEqual(["job:1:delivery"]);
    expect(model.mapPlaceQuests({ ...place })).toEqual([]);
    expect(model.toggleMapTracking({ ...place })).toBe(false);
    expect(model.trackQuest(project.id)).toBe(false);
    expect(model.quests.map(({ id }) => id)).not.toContain(project.id);
    const job = "job:1:delivery";
    expect(model.trackQuest(job)).toBe(true);
    expect(model.mapTracking(place)?.tracked).toBe(false);
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toMatchObject({ id: growers.id, kind: "point" });
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toBeUndefined();
  });

  it("keeps the story Details link while only untracking at the exact current stop", () => {
    const { flight, growers, model, progress, salvagers, workshop } = fixture();
    exploreAround(progress, [growers, salvagers, workshop]);
    const source = mapPlace(model, growers.id);
    const current = mapPlace(model, workshop.id);
    expect(model.mapPlaceQuests(source).map(({ id }) => id)).toEqual(["story:1:1"]);
    expect(model.mapTracking(source)?.tracked).toBe(false);
    expect(model.mapTracking(current)?.tracked).toBe(true);
    expect(model.toggleMapTracking(source)).toBe(true);
    expect(flight.track).toMatchObject({ id: growers.id, kind: "point" });

    expect(model.trackQuest("story:1:1")).toBe(true);
    Object.assign(progress, { questItem: "toolkit", stage: 2 });
    look(model);
    const next = mapPlace(model, salvagers.id);
    expect(model.mapTracking(mapPlace(model, workshop.id))?.tracked).toBe(false);
    expect(model.mapTracking(next)?.tracked).toBe(true);
    expect(model.toggleMapTracking(next)).toBe(true);
    expect(flight.track).toBeUndefined();
  });

  it("keeps a shared non-station stop neutral until a linked quest is selected", () => {
    const { flight, model, progress, workshop } = fixture();
    exploreAround(progress, [workshop]);
    const story = "story:1:1";
    const job = "job:1:delivery";
    model.state.tasks[1] = delivery(workshop);
    const place = mapPlace(model, workshop.id);
    expect(model.mapPlaceQuests(place).map(({ id }) => id)).toEqual([story, job]);
    expect(model.stopTrackingQuest(story)).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toMatchObject({ id: place.id, kind: "point" });
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.trackQuest(job)).toBe(true);
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toBeUndefined();
  });

  it("follows the job that advances from a pinned pickup location", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    progress.resolved = true;
    exploreAround(progress, [growers, salvagers]);
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false };
    const place = mapPlace(model, growers.id);
    expect(model.mapPlaceQuests(place).map(({ id }) => id)).toEqual(["job:1:delivery"]);
    flight.track = { id: growers.id, kind: "point" };
    look(model);

    model.state.tasks[1] = delivery(salvagers);
    look(model);
    expect(flight.track).toEqual({ id: "job:1:delivery", kind: "quest" });
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
  });

  it("shares flight marker quest tracking with the Map and follows the next objective", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    progress.resolved = true;
    exploreAround(progress, [growers, salvagers]);
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false };
    flight.player = { x: growers.x, y: growers.y - 250 };
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    const marker = model
      .targetMarkers(GAME_AREA, { readOnly: true })
      .find(({ id }) => id === growers.id)!;
    const details = model.markerDetails(marker);
    if (details?.kind !== "quest") {
      throw new Error("Expected the delivery pickup marker");
    }
    const actions = model.markerQuestActions(marker, details.details);
    expect(actions.toggle()).toBe(true);
    expect(model.mapTracking(mapPlace(model, growers.id))?.tracked).toBe(false);
    expect(actions.toggle()).toBe(true);
    expect(model.mapTracking(mapPlace(model, growers.id))?.tracked).toBe(true);
    expect(model.trackedQuest).toBe("job:1:delivery");

    model.state.tasks[1] = delivery(salvagers);
    look(model);
    expect(model.mapTracking(mapPlace(model, growers.id))?.tracked).toBe(false);
    expect(model.mapTracking(mapPlace(model, salvagers.id))?.tracked).toBe(true);
    expect(model.trackedQuest).toBe("job:1:delivery");
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
  });

  it("tracks a station's current delivery quest, follows pickup and clears on delivery", () => {
    const { flight, model, progress, salvagers } = fixture();
    progress.resolved = true;
    const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
      x: 0,
      y: 0,
    })[0]!;
    ensureStation(CONTENT, station.id, flight);
    progress.stations.push(station.id);
    exploreAround(progress, [station, salvagers]);
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false, station: station.id };
    const place = mapPlace(model, station.id);
    const quest = { id: "job:1:delivery", kind: "quest" };
    expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: false });
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toEqual(quest);
    expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: true });
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.trackQuest(quest.id)).toBe(true);
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.toggleMapTracking(place)).toBe(true);

    flight.player = { x: station.x, y: station.y };
    expect(model.contextAction).toBe("dock");
    model.interact();
    expect(model.state.tasks[1]).toMatchObject({ carrying: true });
    expect(flight.track).toEqual(quest);
    const pickup = mapPlace(model, station.id);
    expect(model.mapPlaceQuests(pickup).map(({ id }) => id)).toEqual([quest.id]);
    expect(model.mapTracking(pickup)?.tracked).toBe(false);
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
    expect(model.map?.places.filter(({ tracked }) => tracked).map(({ id }) => id)).toEqual([
      salvagers.id,
    ]);
    expect(model.toggleMapTracking(pickup)).toBe(true);
    expect(flight.track).toMatchObject({ id: station.id, kind: "point" });
    expect(model.mapTracking(pickup)?.tracked).toBe(true);
    expect(model.trackQuest(quest.id)).toBe(true);
    model.undock();
    flight.player = { x: salvagers.x, y: salvagers.y };
    expect(model.contextAction).toBe("deliver");
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(flight.track).toBeUndefined();
  });

  it("untracks the current chart station even when a delivery links to it off-hop", () => {
    const { flight, model, progress } = fixture();
    progress.resolved = true;
    const stations = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
      x: 0,
      y: 0,
    });
    const salvagers = ensureDestinationAt(CONTENT, "salvagers", { x: 6000, y: 0 }, flight);
    const chartStation = stations[0]!;
    const pickup = stations[1]!;
    ensureStation(CONTENT, chartStation.id, flight);
    ensureStation(CONTENT, pickup.id, flight);
    progress.stations.push(chartStation.id, pickup.id);
    exploreAround(progress, [chartStation, pickup]);
    flight.player = { x: chartStation.x, y: chartStation.y };
    progress.unsoldCharts = [landmarkSites({}, 1)[0]!.id];
    model.state.tasks[1] = { ...delivery(salvagers), carrying: false, station: pickup.id };
    const place = mapPlace(model, chartStation.id);
    expect(model.mapTracking(place)).toEqual({ kind: "station", tracked: false });
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toMatchObject({ id: chartStation.id, kind: "point" });
    expect(model.mapTracking(place)?.tracked).toBe(true);
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(flight.track).toBeUndefined();

    expect(model.trackQuest(chartsQuestId(1))).toBe(true);
    expect(model.mapTracking(place)?.tracked).toBe(true);

    // The chart station is also the job's eventual drop-off, while its pickup is elsewhere.
    model.state.tasks[1] = { ...delivery(chartStation), carrying: false, station: pickup.id };
    const linked = mapPlace(model, chartStation.id);
    expect(model.mapPlaceQuests(linked).map(({ id }) => id)).toEqual(["job:1:delivery"]);
    expect(model.mapTracking(linked)?.tracked).toBe(true);
    expect(model.toggleMapTracking(linked)).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(model.toggleMapTracking(linked)).toBe(true);
    expect(flight.track).toMatchObject({ id: chartStation.id, kind: "point" });
  });

  it.each([false, true])(
    "uses the previous hop even when the next stop has the same ID (%s)",
    (same) => {
      const { flight, growers, model, progress, salvagers } = fixture();
      progress.resolved = true;
      exploreAround(progress, [growers, salvagers]);
      const next = same ? growers : salvagers;
      model.state.tasks[1] = { ...delivery(next), carrying: false };
      const pin = same ? growers : salvagers;
      flight.track = { id: pin.id, kind: "point" };
      look(model);

      model.state.tasks[1] = delivery(next);
      look(model);
      expect(flight.track).toEqual(
        same ? { id: "job:1:delivery", kind: "quest" } : { id: pin.id, kind: "point" },
      );
    },
  );

  it.each(["location", "quest"])("keeps terminal delivery behavior for a %s track", (selection) => {
    const { flight, model, progress, salvagers } = fixture();
    progress.resolved = true;
    progress.questItem = null;
    exploreAround(progress, [salvagers]);
    model.state.tasks[1] = delivery(salvagers);
    if (selection === "quest") {
      expect(model.trackQuest("job:1:delivery")).toBe(true);
    } else {
      flight.track = { id: salvagers.id, kind: "point" };
    }
    const before = flight.track;
    flight.player = { x: salvagers.x, y: salvagers.y };
    expect(model.contextAction).toBe("deliver");
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(flight.track).toEqual(selection === "quest" ? undefined : before);
  });

  it("restores an older location pin without inferring a quest from the saved objective", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    const progress = model.state.progress[1];
    Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
    const place = mapPlace(model, "workshop");
    expect(model.mapPlaceQuests(place).map(({ id }) => id)).toContain("story:1:1");
    model.state.flight!.track = { id: place.id, kind: "point" };
    const save = model.save();
    const point = restoreSave(save)?.flight?.track;
    expect(point).toMatchObject({ id: place.id, kind: "point" });

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, save);
    resumed.continueGame();
    look(resumed);
    expect(resumed.state.flight?.track).toEqual(point);
    expect(resumed.trackedQuest).toBeNull();
  });

  it("clears legacy project selections on restore without changing valid tracking or funding", () => {
    const { flight, growers, model, progress } = fixture();
    const project = galaxyProjects(1).find(({ site }) => site === growers.id)!;
    const selections = [
      { id: project.id, kind: "quest" },
      { id: project.id, kind: "quest", station: "station:0,0" },
      { id: growers.id, kind: "point" },
      { id: "station:0,0", kind: "point", waypoint: true },
      { kind: "story" },
      { id: "job:1:delivery", kind: "quest" },
      { id: "charts:1", kind: "quest", station: "station:0,0" },
    ] as const;
    const launched = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    launched.state.prologueSeen = true;
    launched.startGalaxy(1);
    const save = JSON.parse(launched.save());
    for (const track of selections) {
      save.flight.track = track;
      const restored = restoreSave(save);
      expect(restored?.flight).toBeDefined();
      expect(restored?.flight?.track).toEqual(
        track.kind === "quest" && track.id === project.id ? undefined : track,
      );
      expect(save.flight.track).toEqual(track);
    }
    const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
      x: 0,
      y: 0,
    })[0]!;
    ensureStation(CONTENT, station.id, flight);
    model.state.docked = station.id;
    progress.resolved = true;
    flight.track = { id: growers.id, kind: "point" };
    model.state.economy.stardust = project.cost;
    expect(model.donate(project.id)).toMatchObject({ funded: true, kind: "paid" });
    expect(flight.track).toEqual({ id: growers.id, kind: "point" });
  });

  it("pins a known station without offering its project as a quest", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const flight = createFlight(CONTENT, 4, 7, { known: [] });
    Object.assign(model.state, { flight, mode: "space", selectedGalaxy: 4 });
    const progress = model.state.progress[4];
    const [near, far] = worldStationsNear(flightStationContext(flight), ECONOMY, 4, 40_000, {
      x: 0,
      y: 0,
    });
    flight.player = { x: near!.x, y: near!.y };
    exploreAround(progress, [near!, far!]);
    progress.stations.push(near!.id);
    model.markerTargetDisplayed(far!.id);
    expect(model.mapTracking(mapPlace(model, far!.id))).toEqual({
      kind: "station",
      tracked: false,
    });

    progress.resolved = true;
    const selected = mapPlace(model, far!.id);
    expect(model.mapPlaceQuests(selected)).toEqual([]);
    expect(model.mapTracking(selected)).toEqual({ kind: "station", tracked: false });
    expect(model.toggleMapTracking(selected)).toBe(true);
    expect(flight.track).toMatchObject({ id: far!.id, kind: "point" });

    expect(mapPlace(model, far!.id).questLinks).toBeUndefined();
    expect(model.toggleMapTracking(selected)).toBe(true);
    expect(flight.track).toBeUndefined();
  });
});

describe("Local Map tracked indicator", () => {
  /** Each Local Map point carrying the tracked indicator, by id, with its face. */
  const faces = (model: GameModel) =>
    Object.fromEntries(
      model.map!.places.flatMap(({ id, tracked }) => (tracked ? [[id, tracked]] : [])),
    );

  it("marks the one tracked point in its kind's face and leaves the rest bare", () => {
    const { flight, growers, model, progress, salvagers, workshop } = fixture();
    exploreAround(progress, [growers, salvagers, workshop]);
    model.state.tasks[1] = delivery(salvagers);
    expect(faces(model)).toEqual({ [workshop.id]: "story" });
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(faces(model)).toEqual({ [salvagers.id]: "job" });
    flight.track = { id: growers.id, kind: "point" };
    expect(faces(model)).toEqual({ [growers.id]: "manual" });
    delete flight.track;
    expect(faces(model)).toEqual({});
  });

  it("leaves the story objective bare once untracked and clears it once the story completes", () => {
    const { growers, model, progress, salvagers, workshop } = fixture();
    exploreAround(progress, [growers, salvagers, workshop]);
    expect(mapPlace(model, workshop.id)).toMatchObject({ objective: true, tracked: "story" });
    expect(model.stopTrackingQuest("story:1:1")).toBe(true);
    expect(mapPlace(model, workshop.id).objective).toBe(true);
    expect(faces(model)).toEqual({});
    expect(model.trackQuest("story:1:1")).toBe(true);
    expect(faces(model)).toEqual({ [workshop.id]: "story" });
    // The completing conversation handed over the holodisk, so no objective remains.
    Object.assign(progress, {
      holodisk: true,
      questComplete: true,
      questItem: null,
      resolved: true,
    });
    expect(model.trackedQuest).toBeNull();
    expect(mapPlace(model, workshop.id).objective).toBe(false);
    expect(faces(model)).toEqual({});
  });
});
