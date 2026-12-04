import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { grown, GROWN_GENERATION, grownCacheSize, type Parts } from "./convex.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it("keeps a long flight's loaded objects and grown outlines bounded", { timeout: 30_000 }, () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.economy.levels.shield = 3;
  model.startGalaxy(1);
  playOpening(model);
  const flight = model.state.flight!;
  const start = { ...flight.player };
  const move = { x: 1, y: 0.2 };
  const pilot = { ...IDLE, move };
  // A 50 px stride after each step carries Ada along her heading at about 6 times her top speed,
  // so she crosses about 19000 px of chunks in 360 steps.
  const carry = 50 / Math.hypot(move.x, move.y);
  const seconds = 18;
  const loaded: number[] = [];
  let travelled = 0;
  for (let second = 0; second < seconds; second++) {
    for (let frame = 0; frame < 20; frame++) {
      const from = { ...flight.player };
      model.state.dialogue = null;
      flight.shield = model.shieldMax;
      model.step(0.05, pilot);
      flight.player.x += move.x * carry;
      flight.player.y += move.y * carry;
      travelled += worldDistance(flightWorldContext(flight), from, flight.player);
      expect(grownCacheSize()).toBeLessThanOrEqual(GROWN_GENERATION);
    }
    expect(model.state.mode).toBe("space");
    loaded.push(flight.objects.length);
  }
  // Ada crosses many chunks' worth of space: what is loaded follows her rather than piling up.
  expect(travelled).toBeGreaterThan(6000);
  expect(worldDistance(flightWorldContext(flight), start, flight.player)).toBeGreaterThan(4000);
  const early = Math.max(...loaded.slice(0, seconds / 3));
  const late = Math.max(...loaded.slice((seconds * 2) / 3));
  expect(late).toBeLessThanOrEqual(early * 1.5);
});

it("releases grown outline pairs left unused for a generation, keeping those in use", () => {
  const square = (side: number): Parts => [
    [
      { x: 0, y: 0 },
      { x: side, y: 0 },
      { x: side, y: side },
      { x: 0, y: side },
    ],
  ];
  const body = square(1);
  const kept = square(2);
  const left = square(3);
  const keptGrown = grown(kept, body);
  const leftGrown = grown(left, body);
  // Three generations of other pairs, meeting the kept pair now and then as a flight would.
  for (let index = 0; index < GROWN_GENERATION * 3; index++) {
    grown(square(4 + index), body);
    if (index % 100 === 0) {
      expect(grown(kept, body)).toBe(keptGrown);
    }
    expect(grownCacheSize()).toBeLessThanOrEqual(GROWN_GENERATION);
  }
  expect(grown(kept, body)).toBe(keptGrown);
  const rebuilt = grown(left, body);
  expect(rebuilt).not.toBe(leftGrown);
  expect(rebuilt).toEqual(leftGrown);
});
