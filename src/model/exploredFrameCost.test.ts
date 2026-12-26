import { expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { radarRanges } from "../data/ranges.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { supportEntropy } from "../testing/launch.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import * as explored from "./explored.ts";
import { GameModel } from "./game/gameModel.ts";

// The explored area's scans, counted wherever the model and the Map call them.
vi.mock("./explored.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./explored.ts")>();
  return {
    ...actual,
    exploredCells: vi.fn(actual.exploredCells),
    exploredFlownCells: vi.fn(actual.exploredFlownCells),
    insideExplored: vi.fn(actual.insideExplored),
  };
});

const REVEAL_RADIUS = radarRanges(1).places;
const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const PILOT = { ...IDLE, move: { x: 1, y: 0.3 } };

function flying() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.economy.levels.shield = 3;
  model.startGalaxy(1);
  model.state.dialogue = null;
  return model;
}

/** Explores Sunflower's charting circle lane by lane until it is `percent` mapped. */
function exploreTo(model: GameModel, percent: number) {
  const progress = model.state.progress[1];
  for (let y = -22500; y <= 22500; y += 9000) {
    const half = Math.sqrt(25000 ** 2 - y ** 2);
    for (let x = -half; x <= half; x += 250) {
      if (explored.exploredPercent(REVEAL_RADIUS, progress.explored) >= percent) {
        return;
      }
      exploreAround(progress, [{ x, y }]);
    }
  }
}

/** The explored-area scans `frames` frames of flight make: the model's work for each frame. */
function flightScans(model: GameModel, frames: number) {
  const scans = [explored.exploredCells, explored.exploredFlownCells, explored.insideExplored];
  for (const scan of scans) {
    vi.mocked(scan).mockClear();
  }
  for (let frame = 0; frame < frames; frame++) {
    model.state.dialogue = null;
    model.step(1 / 60, PILOT);
    void model.indicatorTargets;
    void model.targetMarkers(GAME_AREA);
    void model.quests;
  }
  return scans.map((scan) => vi.mocked(scan).mock.calls.length);
}

it("flies a frame without scanning the explored area, however much of it there is", () => {
  const model = flying();
  exploreTo(model, 10);
  expect(flightScans(model, 120)).toEqual([0, 0, 0]);
  exploreTo(model, 60);
  expect(
    explored.exploredPercent(REVEAL_RADIUS, model.state.progress[1].explored),
  ).toBeGreaterThanOrEqual(50);
  expect(flightScans(model, 120)).toEqual([0, 0, 0]);
});

it("builds the Map again for an unchanged record without walking its flown cells", () => {
  const model = flying();
  exploreTo(model, 60);
  const first = model.map;
  vi.mocked(explored.exploredFlownCells).mockClear();
  for (let frame = 0; frame < 30; frame++) {
    expect(model.map).toEqual(first);
  }
  expect(vi.mocked(explored.exploredFlownCells)).not.toHaveBeenCalled();
});
