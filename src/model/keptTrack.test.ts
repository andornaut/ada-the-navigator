import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { chartsQuestId } from "./chartSales.ts";
import { GameModel } from "./game/index.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightTrack, HeldJob } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const STORY: FlightTrack = { kind: "story" };
const JOB = "job:1:delivery";

/** A calm flight with two of its galaxy's stations discovered. */
function flying(galaxy: GalaxyNumber = 1) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  settle(model);
  const flight = model.state.flight!;
  const [from, to] = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40_000, {
    x: 0,
    y: 0,
  });
  model.state.progress[galaxy].stations = [from!.id, to!.id];
  return { from: from!, model, to: to! };
}

/** Clears whatever would refuse to end the flight. */
function settle(model: GameModel): void {
  const flight = model.state.flight!;
  flight.objects = flight.objects.filter(({ kind }) => kind === "destination");
  flight.dangerFor = 0;
  model.state.dialogue = null;
}

/** A delivery between the galaxy's two discovered stations, its item aboard. */
function holdDelivery({ from, model, to }: ReturnType<typeof flying>): void {
  const job: HeldJob = {
    carrying: true,
    id: "delivery",
    item: "seeds",
    kind: "job",
    reward: 17,
    rewardIsFinal: true,
    station: from.id,
    target: { id: to.id, x: to.x, y: to.y },
    type: "delivery",
  };
  model.state.tasks[1] = job;
}

function goHome(model: GameModel): void {
  settle(model);
  model.returnHome();
  expect(model.state.flight).toBeNull();
}

function loseShield(model: GameModel): void {
  settle(model);
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  flight.shield = 1;
  flight.shots.push({
    ...flight.player,
    damage: 1,
    enemy: true,
    hitIds: [],
    id: "hit",
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
  });
  model.step(0.01, idle);
  expect(model.state.flight).toBeNull();
}

function jumpBy(model: GameModel, step: 1 | -1): void {
  settle(model);
  expect(model.openGalaxyMap()).toBe(true);
  model.stepGalaxy(step);
  expect(model.jump()).toBe(true);
  settle(model);
}

const track = (model: GameModel) => model.state.flight!.track;

describe("each galaxy's track across flights (quests.md)", () => {
  it.each([
    ["Earth", goHome],
    ["a shield failure", loseShield],
  ])("resumes a tracked job and a tracked station after %s", (_name, leave) => {
    const start = flying();
    const { model, to } = start;
    holdDelivery(start);
    expect(track(model)).toEqual(STORY);
    expect(model.trackQuest(JOB)).toBe(true);
    leave(model);
    model.startGalaxy(1);
    expect(track(model)).toEqual({ id: JOB, kind: "quest" });
    expect(model.trackedQuest).toBe(JOB);

    const point: FlightTrack = { id: to.id, kind: "point" };
    model.state.flight!.track = point;
    leave(model);
    model.startGalaxy(1);
    expect(track(model)).toEqual(point);
    model.state.dialogue = null;
    model.step(0.01, idle);
    expect(track(model)).toEqual(point);
  });

  it("keeps each galaxy's own choice through jumps, and the quest on a first visit", () => {
    const start = flying();
    const { model } = start;
    holdDelivery(start);
    expect(model.trackQuest(JOB)).toBe(true);
    jumpBy(model, 1);
    const other = model.state.flight!.galaxy;
    expect(other).not.toBe(1);
    expect(track(model)).toEqual(STORY);
    const [site] = landmarkSites({}, other);
    const point: FlightTrack = { id: site!.id, kind: "point" };
    model.state.progress[other].charted.push(site!.id);
    model.state.flight!.track = point;
    jumpBy(model, -1);
    expect(model.state.flight!.galaxy).toBe(1);
    expect(track(model)).toEqual({ id: JOB, kind: "quest" });
    jumpBy(model, 1);
    expect(track(model)).toEqual(point);
  });

  it("keeps a chart sale's held station", () => {
    const { model } = flying();
    const [site] = landmarkSites({}, 1);
    model.state.progress[1].charted.push(site!.id);
    model.state.progress[1].unsoldCharts = [site!.id];
    expect(model.trackQuest(chartsQuestId(1))).toBe(true);
    const held = structuredClone(track(model));
    expect(held).toHaveProperty("station");
    goHome(model);
    model.startGalaxy(1);
    expect(track(model)).toEqual(held);
  });

  it.each<[string, FlightTrack]>([
    ["a job that ended", { id: JOB, kind: "quest" }],
    ["a place that is not there", { id: "nowhere", kind: "point" }],
    ["a Map waypoint that is not there", { id: "nowhere", kind: "point", waypoint: true }],
  ])("tracks the story quest instead of %s", (_name, gone) => {
    const { model } = flying();
    goHome(model);
    model.state.progress[1].leftTrack = gone;
    model.startGalaxy(1);
    expect(track(model)).toEqual(STORY);
    expect(model.state.progress[1]).not.toHaveProperty("leftTrack");
  });

  it("tracks the story quest after a flight that ended with nothing tracked", () => {
    const { model } = flying();
    delete model.state.flight!.track;
    goHome(model);
    model.startGalaxy(1);
    expect(track(model)).toEqual(STORY);
  });

  it("survives a save on Earth; an older save tracks the quest and a malformed track is refused", () => {
    const start = flying();
    const { model } = start;
    holdDelivery(start);
    expect(model.trackQuest(JOB)).toBe(true);
    goHome(model);
    const saved = JSON.parse(model.save()) as ReturnType<GameModel["saveDocument"]>;
    const reloaded = relaunch(CONTENT, structuredClone(saved));
    reloaded.startGalaxy(1);
    expect(track(reloaded)).toEqual({ id: JOB, kind: "quest" });

    const older = structuredClone(saved);
    delete older.progress[1].leftTrack;
    const next = relaunch(CONTENT, older);
    next.startGalaxy(1);
    expect(track(next)).toEqual(STORY);
    expect(next.state.tasks[1]).toEqual(model.state.tasks[1]);

    Object.assign(saved.progress[1], { leftTrack: { kind: "point" } });
    expect(restoreSave(saved)).toBeNull();
  });
});
