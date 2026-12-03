import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createFlight, ensureDestinationAt, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game.ts";
import { stationSpecialty } from "./stations/commerce/index.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, HeldJob } from "./types.ts";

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
    station: "growers",
    target: { id: target.id, x: target.x, y: target.y },
    type: "delivery",
  };
}

/** Accepts a job from the galaxy's first jobs board and undocks; returns its quest id. */
function acceptJob(model: GameModel, flight: FlightState): string {
  const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
    x: 0,
    y: 0,
  }).find(({ id }) => stationSpecialty(1, id) === "jobs")!;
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

describe("quest tracking", () => {
  it("tracks the story step and a job at once, each in its own tint", () => {
    const { model, salvagers, workshop } = fixture();
    expect(model.trackedQuestIds).toEqual(["story:1:1"]);
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
    model.state.tasks[1] = delivery(salvagers);
    // A job set aside without accepting it is not tracked until Ada tracks it.
    expect(model.canTrackQuest("job:1:delivery")).toBe(true);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1", "job:1:delivery"]);
    expect(model.isTrackedQuest("job:1:delivery")).toBe(true);
    expect(model.canTrackQuest("job:1:delivery")).toBe(false);
    expect(tracked(model)).toEqual([
      { id: workshop.id, taskCategory: "story" },
      { id: salvagers.id, taskCategory: "job" },
    ]);
    // Chart sales rows take no track.
    expect(model.canTrackQuest(chartsQuestId(1))).toBe(false);
    expect(model.trackQuest(chartsQuestId(1))).toBe(false);
  });

  it("draws one story-tinted highlight when both tracks target one place", () => {
    const { model, workshop } = fixture();
    model.state.tasks[1] = delivery(workshop);
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1", "job:1:delivery"]);
    expect(tracked(model)).toEqual([{ id: workshop.id, taskCategory: "story" }]);
  });

  it("tracks an accepted job, and a stop holds until Ada tracks that track again", () => {
    const { flight, model } = fixture();
    const job = acceptJob(model, flight);
    expect(model.trackedQuestIds).toEqual(["story:1:1", job]);

    expect(model.stopTrackingQuest(job)).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1"]);
    expect(model.stopTrackingQuest("story:1:1")).toBe(true);
    expect(model.trackedQuestIds).toEqual([]);
    expect(tracked(model)).toEqual([]);
    // The story stop holds as its step moves on, and the job stop until Ada tracks it again.
    model.state.progress[1].questItem = null;
    expect(model.trackedQuestIds).toEqual([]);
    expect(model.canTrackQuest("story:1:1")).toBe(true);
    expect(model.trackQuest(job)).toBe(true);
    expect(model.trackedQuestIds).toEqual([job]);
    expect(model.trackQuest("story:1:1")).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1", job]);
    // Dropping the job ends its track.
    expect(model.dropJob()).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1"]);
    expect(flight.trackedJob).toBeUndefined();
  });

  it("lets a held activity guide an empty job track, and accepting a job ends a stop", () => {
    const { flight, model } = fixture();
    const supply = "activity:1:supplyRun";
    model.state.tasks[1] = { id: "supplyRun", kind: "activity", place: "growers", reward: 30 };
    expect(model.trackedQuestIds).toEqual(["story:1:1", supply]);
    expect(model.stopTrackingQuest(supply)).toBe(true);
    expect(model.trackedQuestIds).toEqual(["story:1:1"]);
    expect(model.canTrackQuest(supply)).toBe(true);
    delete model.state.tasks[1];
    // The job track's stop holds with no job, until Ada accepts one.
    expect(flight.trackedJob).toBeNull();
    const job = acceptJob(model, flight);
    expect(model.trackedQuestIds).toEqual(["story:1:1", job]);
  });

  it("keeps both tracks and a stop through a save, and starts afresh on a new visit", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    Object.assign(model.state.progress[1], { introduced: true, questItem: "food", stage: 1 });
    const job = acceptJob(model, model.state.flight!);
    expect(model.stopTrackingQuest("story:1:1")).toBe(true);
    expect(restoreSave(model.save())?.flight).toMatchObject({
      storyUntracked: true,
      trackedJob: job,
    });
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.trackedQuestIds).toEqual([job]);

    expect(model.stopTrackingQuest(job)).toBe(true);
    expect(restoreSave(model.save())?.flight?.trackedJob).toBeNull();
    for (const [key, value] of [
      ["trackedJob", 3],
      ["storyUntracked", false],
    ] as const) {
      const bad = JSON.parse(model.save()) as { flight: Record<string, unknown> };
      bad.flight[key] = value;
      expect(restoreSave(bad)).toBeNull();
    }
    // Leaving the galaxy ends both tracks' choices: a new visit tracks the story step alone.
    resumed.returnHome();
    resumed.startGalaxy(1);
    expect(resumed.state.tasks[1]).toBeDefined();
    expect(resumed.trackedQuestIds).toEqual(["story:1:1"]);
  });
});
