import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { GameModel } from "./gameModel.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const EVERY_PIECE = () => false;
const ONE_PIECE = () => true;

/** A flight with the galaxy map open on `to`. */
function mapOpen(to: GalaxyNumber, seed = 977) {
  let value = seed;
  const model = new GameModel(
    CONTENT,
    () => (value = (Math.imul(value, 1664525) + 1013904223) >>> 0),
    SAVE_RESTORE,
  );
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.startGalaxy(to === 1 ? 2 : 1);
  model.state.dialogue = null;
  model.state.flight!.cargo = 7;
  expect(model.openGalaxyMap()).toBe(true);
  model.viewGalaxy(ROUTE_POSITION[to]);
  return { model };
}

/** The save at the jump and after a second of flight. */
function jumped({ model }: ReturnType<typeof mapOpen>) {
  expect(model.jump()).toBe(true);
  const launched = model.save();
  for (let i = 0; i < 20; i++) {
    model.step(0.05, { ...IDLE, move: { x: 1, y: 0 } });
  }
  return { flown: model.save(), launched };
}

describe("a launch prepared while the warp plays", () => {
  it.each([1, 2, 3, 4, 5, 6] as const)("makes the same flight in galaxy %i", (galaxy) => {
    const expected = jumped(mapOpen(galaxy));

    const whole = mapOpen(galaxy);
    const before = whole.model.save();
    whole.model.prepareJump();
    expect(whole.model.continueJumpPreparation(EVERY_PIECE)).toBe(false);
    expect(whole.model.save()).toBe(before);
    expect(jumped(whole)).toEqual(expected);

    const part = mapOpen(galaxy);
    part.model.prepareJump();
    for (let i = 0; i < 9; i++) {
      expect(part.model.continueJumpPreparation(ONE_PIECE)).toBe(true);
    }
    expect(part.model.save()).toBe(before);
    expect(jumped(part)).toEqual(expected);
  });

  it("launches the galaxy the jump goes to when it goes elsewhere", () => {
    const { model } = mapOpen(3);
    const before = model.save();
    model.prepareJump();
    model.continueJumpPreparation(EVERY_PIECE);
    expect(model.save()).toBe(before);
    model.viewGalaxy(ROUTE_POSITION[4]);
    expect(model.jump()).toBe(true);
    expect(model.state.flight!.galaxy).toBe(4);
    expect(model.state.progress[3]).toEqual(JSON.parse(before).progress[3]);
  });

  it("launches from the progress of the switch when it changed since", () => {
    const { model } = mapOpen(3);
    model.prepareJump();
    model.continueJumpPreparation(EVERY_PIECE);
    model.state.progress[3].questComplete = true;
    expect(model.jump()).toBe(true);
    expect(model.state.progress[3].questComplete).toBe(true);
  });

  it("is dropped once the flight goes on", () => {
    const { model } = mapOpen(3);
    model.prepareJump();
    expect(model.continueJumpPreparation(ONE_PIECE)).toBe(true);
    model.closeGalaxyMap();
    model.step(0.05, IDLE);
    expect(model.continueJumpPreparation(ONE_PIECE)).toBe(false);
  });
});
