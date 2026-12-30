import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch } from "../testing/launch.ts";
import { damage } from "./flight/shieldDamage.ts";
import { GameModel } from "./game/gameModel.ts";
import type { FlightInput } from "./index.ts";

const GRACE = CONTENT.tuning.flight.arrivalGrace;
const IDLE: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const STEER: FlightInput = { ...IDLE, move: { x: 1, y: 0 } };
const FIRE: FlightInput = { ...IDLE, aim: { x: 1, y: 0 } };

function launched(seed = 7): GameModel {
  let next = seed;
  const model = new GameModel(CONTENT, () => next++, SAVE_RESTORE);
  model.startGalaxy(1);
  return model;
}

function fly(seconds: number, input: FlightInput, model: GameModel): void {
  const flight = model.state.flight!;
  // Only the grace is under test, so nothing else touches Ada.
  for (let time = 0; time < seconds - 1e-9; time += 0.05) {
    flight.objects = [];
    flight.shots = [];
    model.step(0.05, input);
  }
}

/** Whether a hit now lowers Ada's shield. */
function hurts(model: GameModel): boolean {
  const flight = model.state.flight!;
  const before = flight.shield;
  damage(CONTENT, 1, flight);
  return flight.shield < before;
}

describe("the first flight of a new save", () => {
  it("protects Ada until she steers, then for the full arrival grace", () => {
    const model = launched();
    fly(GRACE * 3, IDLE, model);
    expect(hurts(model)).toBe(false);
    fly(0.05, STEER, model);
    fly(GRACE - 0.15, IDLE, model);
    expect(hurts(model)).toBe(false);
    fly(0.2, IDLE, model);
    expect(hurts(model)).toBe(true);
  });

  it("keeps waiting while Ada only fires", () => {
    const model = launched();
    fly(GRACE * 2, FIRE, model);
    expect(hurts(model)).toBe(false);
  });

  it("keeps waiting after Continue, and gives no new grace once she has steered", () => {
    const model = launched();
    fly(GRACE * 2, IDLE, model);
    const waiting = relaunch(CONTENT, model.save());
    expect(hurts(waiting)).toBe(false);
    fly(0.05, STEER, model);
    const steered = relaunch(CONTENT, model.save());
    expect(hurts(steered)).toBe(true);
  });

  it("gives a second flight only the arrival grace", () => {
    const model = launched();
    fly(0.05, IDLE, model);
    model.returnHome();
    model.startGalaxy(1);
    fly(GRACE + 0.1, IDLE, model);
    expect(hurts(model)).toBe(true);
  });
});
