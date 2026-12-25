import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it("keeps a long flight's loaded objects bounded", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.economy.levels.shield = 3;
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const start = { ...flight.player };
  const move = { x: 1, y: 0.2 };
  const pilot = { ...IDLE, move };
  // A 50 px stride after each step carries Ada along her heading at about 6 times her top speed,
  // so she crosses about 9500 px of chunks in 180 steps.
  const carry = 50 / Math.hypot(move.x, move.y);
  const seconds = 9;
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
