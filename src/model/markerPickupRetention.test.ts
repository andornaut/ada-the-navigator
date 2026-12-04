import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { markerObjectTracked } from "./markerKnowledge.ts";
import type { SpaceObject } from "./types.ts";
import { flightEncounterSeed } from "./world/index.ts";

function fixture() {
  const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  game.startGalaxy(1);
  playOpening(game);
  const flight = game.state.flight!;
  const pickup: SpaceObject = {
    amount: ECONOMY.discoveryStardust,
    hp: 1,
    id: "cache:untracked",
    kind: "pickup",
    radius: 5,
    role: "discovery",
    x: 20000,
    y: 20000,
  };
  flight.objects = [pickup];
  flight.world.notables = {};
  // Knowledge written for it before caches stopped being sensed grants it nothing.
  flight.markerActors = {
    encounterSeed: flightEncounterSeed(flight),
    knowledge: { [pickup.id]: "sensed" },
  };
  return { flight, game, pickup };
}

it("gives no pickup tracked-object retention, a discovery cache included", () => {
  const { flight, game, pickup } = fixture();
  for (const delta of [
    {},
    { role: "cargo" },
    { role: "stardust" },
    { amount: undefined },
    { upgrade: true },
    { ammoPack: true },
    { kind: "rock" },
    { kind: "station" },
    { kind: "destination" },
    { kind: "enemy" },
  ] as const) {
    const object = { ...pickup, ...delta } as SpaceObject;
    expect(markerObjectTracked(flight, object)).toBe(false);
    const saved = structuredClone(game.saveDocument());
    saved.flight!.objects = [];
    saved.flight!.world.notables = { [object.id]: object };
    expect(restoreSave(saved)).toBeNull();
  }
  worldSyncFlightRegion({}, CONTENT, flight);
  expect(flight.objects).toEqual([]);
  expect(flight.world.notables).toEqual({});
});
