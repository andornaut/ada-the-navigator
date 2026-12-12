import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { galaxyProjects } from "../data/projects.ts";
import { TARGET_MARKER_RANGE } from "../data/targetMarkers.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createFlight, ensureDestinationAt, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import type { MapPlace } from "./map.ts";
import { markerKnowledgeStore } from "./markerBindings.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, HeldJob } from "./types.ts";
import { flightWorldContext, worldPoint } from "./world/index.ts";

/**
 * A Sunflower flight on the food step, the workshop it names known and far to the west, and a
 * known salvagers' yard far to the east that a delivery names.
 */
function fixture() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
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

  it("keeps the track through a save, and each arrival tracks the story step or nothing", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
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
    // Leaving the galaxy clears the track: a new visit tracks the story step.
    resumed.returnHome();
    expect(resumed.trackedQuest).toBeNull();
    resumed.startGalaxy(1);
    expect(resumed.state.tasks[1]).toBeDefined();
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
    growers.y = TARGET_MARKER_RANGE + 1;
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
      TARGET_MARKER_RANGE,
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

    // Identified as the job's pickup, it stays a neutral point track.
    model.markerTargetDisplayed(growers.id);
    const identified = mapPlace(model, growers.id);
    expect(identified).toMatchObject({ identified: true, symbol: "growers", tracked: "manual" });
    expect(identified.questLinks?.map(({ id }) => id)).toEqual(["job:1:delivery"]);
    expect(model.mapTracking(identified)).toEqual({ kind: "other", tracked: true });
    expect(model.toggleMapTracking(unknown)).toBe(false);
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "generic" }]);

    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
    expect(model.toggleMapTracking(mapPlace(model, salvagers.id))).toBe(true);
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
    // The pickup's Map Track is now its job's, already tracked: it untracks to nothing.
    expect(model.mapTracking(mapPlace(model, growers.id))).toMatchObject({
      kind: "job",
      tracked: true,
    });
    expect(model.toggleMapTracking(mapPlace(model, growers.id))).toBe(true);
    expect(flight.track).toBeUndefined();
    expect(tracked(model)).toEqual([]);
    expect(model.state.tasks[1]).toMatchObject({ id: "delivery" });
  });

  it("keeps a point that becomes a quest target a neutral point track until Ada tracks the quest", () => {
    const { model, progress, workshop } = fixture();
    // Before the story is introduced, this is an ordinary unknown signal.
    progress.introduced = false;
    progress.known = progress.known.filter((id) => id !== workshop.id);
    exploreAround(progress, [workshop]);
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    progress.introduced = true;
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "generic" }]);
    expect(mapPlace(model, workshop.id).tracked).toBe("manual");
    expect(model.mapTracking(mapPlace(model, workshop.id))).toEqual({
      kind: "other",
      tracked: true,
    });
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(tracked(model)).toEqual([]);
    expect(model.state.flight?.track).toBeUndefined();
    expect(model.mapTracking(mapPlace(model, workshop.id))).toEqual({
      kind: "story",
      questIds: ["story:1:1"],
      tracked: false,
    });
    expect(model.toggleMapTracking(mapPlace(model, workshop.id))).toBe(true);
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
  });

  it("keeps a wrapped selection through Continue, clears a tombstone and starts a new visit on the story", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const progress = model.state.progress[1];
    const side = flightWorldContext(flight).worldSide!;
    const site = landmarkSites(1)[0]!;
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
    expect(departing.state.flight?.track).toEqual({ kind: "story" });
    const bad = JSON.parse(original);
    bad.flight.track = { id: "", kind: "point" };
    expect(restoreSave(bad)).toBeNull();
  });

  it("offers known projects through the filtered choices, each Track replacing the track", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    const project = galaxyProjects(1).find(({ site }) => site === growers.id)!;
    progress.resolved = true;
    exploreAround(progress, [growers, salvagers]);
    model.state.tasks[1] = delivery(salvagers);
    expect(model.mapTracking(mapPlace(model, growers.id))).toEqual({
      kind: "other",
      questIds: ["job:1:delivery", project.id],
      tracked: false,
    });
    expect(mapPlace(model, growers.id).questLinks?.map(({ id }) => id)).toEqual([
      "job:1:delivery",
      project.id,
    ]);
    expect(model.toggleMapTracking(mapPlace(model, growers.id))).toBe(false);
    expect(model.quests).toContainEqual(expect.objectContaining({ id: project.id, project: true }));
    expect(model.canTrackQuest(project.id)).toBe(true);
    expect(model.toggleMapTracking(mapPlace(model, growers.id), "workshopCrane")).toBe(false);
    expect(model.toggleMapTracking(mapPlace(model, growers.id), project.id)).toBe(true);
    expect(model.isTrackedQuest(project.id)).toBe(true);
    expect(flight.track).toEqual({ id: project.id, kind: "quest" });
    expect(tracked(model)).toEqual([{ id: growers.id, taskCategory: "project" }]);
    const chooser = mapPlace(model, growers.id);
    expect(model.mapTracking(chooser)).toEqual({
      kind: "other",
      questIds: ["job:1:delivery", project.id],
      tracked: false,
    });
    expect(model.toggleMapTracking(chooser, project.id)).toBe(true);
    expect(model.isTrackedQuest(project.id)).toBe(false);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(tracked(model)).toEqual([{ id: salvagers.id, taskCategory: "job" }]);
    expect(model.canTrackQuest(project.id)).toBe(true);
    expect(model.trackQuest(project.id)).toBe(true);
    expect(model.stopTrackingQuest(project.id)).toBe(true);
    progress.donated[project.id] = project.cost;
    expect(model.canTrackQuest(project.id)).toBe(false);
  });

  it("tracks only on request from Station Projects and clears on replacement, funding and exit", () => {
    const { flight, growers, model, progress, salvagers } = fixture();
    const project = galaxyProjects(1).find(({ site }) => site === growers.id)!;
    const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
      x: 0,
      y: 0,
    })[0]!;
    ensureStation(CONTENT, station.id, flight);
    model.state.docked = station.id;
    progress.known = progress.known.filter((id) => id !== growers.id);
    expect(model.stationProjectTracked(project.id)).toBeUndefined();
    progress.resolved = true;
    expect(model.stationProjectTracked(project.id)).toBeUndefined();
    expect(model.toggleStationProjectTrack(project.id)).toBe(false);
    progress.known.push(growers.id);
    exploreAround(progress, [growers, salvagers]);
    expect(model.stationProjectTracked(project.id)).toBe(false);
    expect(model.trackedQuest).toBeNull();

    model.state.economy.stardust = 1;
    expect(model.donate(project.id)).toMatchObject({ funded: false, kind: "paid" });
    expect(model.trackedQuest).toBeNull();
    expect(model.toggleStationProjectTrack(project.id)).toBe(true);
    expect(model.stationProjectTracked(project.id)).toBe(true);
    expect(model.toggleStationProjectTrack(project.id)).toBe(true);
    expect(flight.track).toBeUndefined();

    model.state.tasks[1] = delivery(salvagers);
    expect(model.toggleStationProjectTrack(project.id)).toBe(true);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.stationProjectTracked(project.id)).toBe(false);
    expect(model.toggleStationProjectTrack(project.id)).toBe(true);
    model.state.economy.stardust = project.cost;
    expect(model.donate(project.id)).toMatchObject({ funded: true, kind: "paid" });
    expect(flight.track).toBeUndefined();

    const other = galaxyProjects(1).find(({ id }) => id !== project.id)!;
    model.state.dialogue = null;
    model.state.docked = station.id;
    expect(model.toggleStationProjectTrack(other.id)).toBe(true);
    model.undock();
    expect(model.toggleStationProjectTrack(other.id)).toBe(false);
    model.returnHome();
    expect(model.state.flight).toBeNull();
    model.startGalaxy(1);
    expect(model.trackedQuest).toBeNull();
  });

  it("uses the selected known station for a project without adding a generic Quest link", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const flight = createFlight(CONTENT, 4, 7, { known: [] });
    Object.assign(model.state, { flight, mode: "space", selectedGalaxy: 4 });
    const progress = model.state.progress[4];
    const [near, far] = worldStationsNear(flightStationContext(flight), ECONOMY, 4, 40_000, {
      x: 0,
      y: 0,
    });
    const project = "loomHall";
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
    expect(selected.questLinks).toBeUndefined();
    expect(model.mapTracking(selected)).toEqual({
      kind: "project",
      questIds: [project],
      tracked: false,
    });
    expect(model.quests).toContainEqual(expect.objectContaining({ id: project }));
    expect(model.toggleMapTracking(selected, project)).toBe(true);
    expect(flight.track).toEqual({ id: project, kind: "quest", station: far!.id });
    expect(tracked(model)).toEqual([{ id: far!.id, taskCategory: "project" }]);

    progress.donated[project] = galaxyProjects(4).find(({ id }) => id === project)!.cost;
    expect(model.toggleMapTracking(selected, project)).toBe(false);
    expect(model.isTrackedQuest(project)).toBe(false);
    expect(model.trackedQuest).toBeNull();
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

  it("marks a tracked project's site in the project face", () => {
    const { growers, model, progress, salvagers } = fixture();
    const project = galaxyProjects(1).find(({ site }) => site === growers.id)!;
    progress.resolved = true;
    exploreAround(progress, [growers, salvagers]);
    expect(faces(model)).toEqual({});
    expect(model.trackQuest(project.id)).toBe(true);
    expect(faces(model)).toEqual({ [growers.id]: "project" });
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
