import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { GameModel } from "./gameModel.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const EVERY_PIECE = () => false;
const ONE_PIECE = () => true;

/** A flight with the galaxy map open on `to`, and the values the model has drawn. */
function mapOpen(to: GalaxyNumber, seed = 977) {
  let value = seed;
  let drawn = 0;
  const model = new GameModel(
    CONTENT,
    () => {
      drawn++;
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      return value;
    },
    SAVE_RESTORE,
  );
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.startGalaxy(to === 1 ? 2 : 1);
  model.state.dialogue = null;
  model.state.flight!.cargo = 7;
  expect(model.openGalaxyMap()).toBe(true);
  model.viewGalaxy(ROUTE_POSITION[to]);
  return { drawn: () => drawn, model };
}

/** The save and the number of values drawn after the jump and a second of flight. */
function jumped({ drawn, model }: ReturnType<typeof mapOpen>) {
  expect(model.jump()).toBe(true);
  const launched = model.save();
  for (let i = 0; i < 20; i++) {
    model.step(0.05, { ...IDLE, move: { x: 1, y: 0 } });
  }
  return { drawn: drawn(), flown: model.save(), launched };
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

  it("leaves no trace when the jump goes elsewhere", () => {
    const expected = jumped(mapOpen(4));
    const other = mapOpen(3);
    other.model.prepareJump();
    other.model.continueJumpPreparation(ONE_PIECE);
    other.model.viewGalaxy(ROUTE_POSITION[4]);
    expect(jumped(other)).toEqual(expected);
  });

  it("launches from the progress of the switch when it changed since", () => {
    const change = (model: GameModel) => {
      model.state.progress[3].questComplete = true;
    };
    const plain = mapOpen(3);
    change(plain.model);
    const late = mapOpen(3);
    late.model.prepareJump();
    late.model.continueJumpPreparation(EVERY_PIECE);
    change(late.model);
    expect(jumped(late)).toEqual(jumped(plain));
  });

  it("is dropped once the flight goes on", () => {
    const fly = ({ model }: ReturnType<typeof mapOpen>) => {
      model.closeGalaxyMap();
      model.step(0.05, IDLE);
      expect(model.openGalaxyMap()).toBe(true);
      model.viewGalaxy(ROUTE_POSITION[3]);
    };
    const plain = mapOpen(3);
    fly(plain);
    const stayed = mapOpen(3);
    stayed.model.prepareJump();
    stayed.model.continueJumpPreparation(ONE_PIECE);
    fly(stayed);
    expect(stayed.model.continueJumpPreparation(ONE_PIECE)).toBe(false);
    expect(jumped(stayed)).toEqual(jumped(plain));
  });
});
