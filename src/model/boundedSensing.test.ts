import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA, gameAreaPoint, inGameArea } from "./edgeMarkers.ts";
import { type Entropy, GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { TargetGrid } from "./targetGrid.ts";
import { TargetMarkerRegistry } from "./targetMarkers.ts";
import { flightWorldContext, worldDistance, worldPoint } from "./world/index.ts";

// Reads every target each frame while `full` is set, as projections did before they were bounded:
// no epoch holds, and every landmark and site counts as near Ada.
const reads = vi.hoisted(() => ({ full: false }));
vi.mock("./targetSensing.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./targetSensing.ts")>();
  return {
    ...actual,
    sameEpoch: (a: readonly unknown[], b: readonly unknown[]) =>
      !reads.full && actual.sameEpoch(a, b),
    siteIndexesNear: (...args: Parameters<typeof actual.siteIndexesNear>) =>
      reads.full ? args[0].list.map((_, at) => at) : actual.siteIndexesNear(...args),
  };
});

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const PILOT = { ...IDLE, move: { x: 1, y: 0.3 } };

/** A seeded entropy stream, so two models fly the same world. */
function seeded(seed: number): Entropy {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
}

function flying(seed = 7) {
  const model = new GameModel(CONTENT, seeded(seed), SAVE_RESTORE);
  model.state.economy.levels.shield = 3;
  model.startGalaxy(1);
  playOpening(model);
  model.state.dialogue = null;
  return model;
}

/**
 * One frame as the scene runs it: a step, the markers, and the drawn destinations, stations and
 * enemies in view, which the scene acknowledges.
 */
function frame(model: GameModel, input = PILOT) {
  model.state.dialogue = null;
  model.step(1 / 60, input);
  const markers = model.targetMarkers(GAME_AREA);
  const f = model.state.flight!;
  const world = flightWorldContext(f);
  for (const marker of markers) {
    model.flightMarkerShown(marker);
    if (worldDistance(world, f.player, marker) < 600) {
      model.markerTargetDisplayed(marker.id);
    }
  }
  for (const object of f.objects) {
    if (
      ["destination", "enemy", "station"].includes(object.kind) &&
      inGameArea(gameAreaPoint(f.player, worldPoint(world, f.player, object)))
    ) {
      model.markerTargetDisplayed(object.id);
    }
  }
  return markers;
}

/** The marker points and targets the registry reads per frame over `frames` idle frames. */
function workPerFrame(model: GameModel, frames: number) {
  const points = vi.spyOn(
    GameModel.prototype as unknown as { markerPoint: () => unknown },
    "markerPoint",
  );
  const evaluate = TargetMarkerRegistry.prototype.evaluate;
  let targets = 0;
  const evaluated = vi
    .spyOn(TargetMarkerRegistry.prototype, "evaluate")
    .mockImplementation(function (this: TargetMarkerRegistry, context, contributions, among) {
      const counted = {
        ...context,
        resolve: (id: string) => {
          targets++;
          return context.resolve(id);
        },
      };
      return evaluate.call(this, counted, contributions, among);
    });
  try {
    for (let index = 0; index < frames; index++) {
      frame(model, IDLE);
    }
    return { points: points.mock.calls.length / frames, targets: targets / frames };
  } finally {
    points.mockRestore();
    evaluated.mockRestore();
  }
}

/** A flight that knows `count` landmarks far beyond the marker range, then settles. */
function knowingFarLandmarks(count: number) {
  const model = flying();
  const f = model.state.flight!;
  const far = landmarkSites(1).filter(
    (site) => worldDistance(flightWorldContext(f), f.player, site) > 20000,
  );
  expect(far.length).toBeGreaterThanOrEqual(count);
  const knowledge = (model.state.progress[1].markerKnowledge ??= {});
  for (const site of far.slice(0, count)) {
    knowledge[site.id] = "identified";
  }
  for (let index = 0; index < 30; index++) {
    frame(model, IDLE);
  }
  return model;
}

describe("bounded target sensing", () => {
  it("reads the same targets each frame when Ada knows ten times as many far away", () => {
    // A galaxy holds about 80 landmarks, over 60 of them beyond 20,000 from the launch.
    const few = workPerFrame(knowingFarLandmarks(6), 60);
    const many = workPerFrame(knowingFarLandmarks(60), 60);
    expect(many).toEqual(few);
    // Reading every target, as before, grows with them.
    reads.full = true;
    try {
      const fewFull = workPerFrame(knowingFarLandmarks(6), 20);
      const manyFull = workPerFrame(knowingFarLandmarks(60), 20);
      expect(manyFull.targets - fewFull.targets).toBeGreaterThanOrEqual(54);
      expect(manyFull.points - fewFull.points).toBeGreaterThanOrEqual(54);
    } finally {
      reads.full = false;
    }
  });

  it("senses, identifies and marks as reading every target does over a long flight", () => {
    const bounded = flying();
    const reference = flying();
    const lanes = (model: GameModel) => {
      const f = model.state.flight!;
      return { f, start: { ...f.player } };
    };
    const a = lanes(bounded);
    const b = lanes(reference);
    // A frigate beside the second hop, which Ada sees there and identifies as an actor.
    for (const { f, start } of [a, b]) {
      const id = "sensing-frigate";
      const at = { x: start.x + 2500 - 10000 + 150, y: start.y - 6000 };
      const definition = enemyDefinition(1, "frigate", id);
      f.objects.push({
        ...at,
        enemy: createEnemy(definition, { archetype: "frigate", id, packId: null, phase: 0 }, at),
        hp: definition.hp,
        id,
        kind: "enemy",
        radius: 10,
      });
    }
    // Hops 2,500 apart along lanes, flying a moment at each, so Ada passes in and out of range of
    // places, stations, caches and packs as on a long flight.
    let frames = 0;
    for (let hop = 0; hop < 36; hop++) {
      const lane = Math.floor(hop / 9);
      const along = (hop % 9) * 2500;
      for (let moment = 0; moment < 10; moment++, frames++) {
        for (const { f, start } of [a, b]) {
          if (moment === 0) {
            f.player.x = start.x + (lane % 2 ? 20000 - along : along) - 10000;
            f.player.y = start.y + lane * 4000 - 6000;
          }
          f.shield = 9999;
        }
        const markers = frame(bounded);
        reads.full = true;
        let expected;
        try {
          expected = frame(reference);
        } finally {
          reads.full = false;
        }
        expect(markers).toEqual(expected);
        expect(Object.entries(a.f.markerActors?.knowledge ?? {})).toEqual(
          Object.entries(b.f.markerActors?.knowledge ?? {}),
        );
        expect(Object.entries(bounded.state.progress[1].markerKnowledge ?? {})).toEqual(
          Object.entries(reference.state.progress[1].markerKnowledge ?? {}),
        );
        if (frames % 60 === 0) {
          expect(bounded.save()).toBe(reference.save());
        }
      }
    }
    expect(bounded.save()).toBe(reference.save());
    // The flight sensed and identified places and actors along the way.
    const knowledge = Object.values(bounded.state.progress[1].markerKnowledge ?? {});
    expect(knowledge).toContain("sensed");
    expect(knowledge).toContain("identified");
    expect(Object.keys(a.f.markerActors?.knowledge ?? {}).length).toBeGreaterThan(0);
  });
});

describe("target grid", () => {
  it("finds ids across the world's seam and moves an id to its last position", () => {
    const side = 180000;
    const grid = new TargetGrid({ worldSide: side }, 5000);
    grid.file(0, { x: side / 2 - 100, y: 0 }, "east");
    grid.file(1, { x: 0, y: 0 }, "centre");
    expect(grid.near(5000, { x: -side / 2 + 100, y: 0 })).toEqual(["east"]);
    grid.file(2, { x: 50, y: 0 }, "east");
    expect(grid.near(5000, { x: 0, y: 0 })).toEqual(["east", "centre"]);
    grid.unfile("east");
    expect(grid.near(5000, { x: 0, y: 0 })).toEqual(["centre"]);
    expect(grid.size).toBe(1);
  });
});
