import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { readStory, supportEntropy } from "../../testing/launch.ts";
import { ensureStation } from "../flight/index.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import { GameModel } from "./gameModel.ts";

// Restart replaces the state object. Each collaborator reads it through the model at every use,
// so none of them may go on reading or writing the replaced one.

/** A new game read to its first boarding, where galaxy two is still locked. */
function board(model: GameModel): void {
  model.start();
  readStory(model);
  model.viewGalaxy(ROUTE_POSITION[2]);
}

it("raises and dismisses a notice in the state a Restart installed", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  board(model);
  model.refuseLockedJump();
  expect(model.refusalShowing).toBe(true);
  model.dismissNotice();
  const replaced = model.state;
  model.backToTitle();
  model.restart();
  expect(model.state).not.toBe(replaced);
  board(model);
  model.refuseLockedJump();
  expect(model.state.notice).not.toBe("");
  expect(model.refusalShowing).toBe(true);
  expect(model.refusalLine?.text).toBe(model.state.notice);
  expect(replaced.notice).toBe("");
  model.dismissNotice();
  expect(model.state.notice).toBe("");
});

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

/** A new game flown to Sunflower and docked at the station nearest its start, with Stardust. */
function dock(model: GameModel): void {
  model.start();
  readStory(model);
  model.jump();
  const flight = model.state.flight!;
  const [station] = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  ensureStation(CONTENT, station!.id, flight);
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy" && kind !== "rock");
  flight.player = { x: station!.x, y: station!.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  // One idle step discovers the station, which Use then docks at.
  model.step(0.05, IDLE);
  model.state.dialogue = null;
  model.interact();
  expect(model.state.docked).toBe(station!.id);
  model.cheat("addStardust");
}

/** Buys the first shop row on sale and returns its price. */
function buyFirst(model: GameModel): number {
  const row = [...model.shopRows("weapons"), ...model.shopRows("ship")].find(
    ({ item }) => model.requestPurchase(item).kind === "confirm",
  );
  const result = model.buy(row!.item);
  expect(result.kind).toBe("bought");
  return result.kind === "bought" ? result.price : 0;
}

it("sells from the docked shop in the state a Restart installed", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  dock(model);
  buyFirst(model);
  const replaced = model.state;
  model.backToTitle();
  const before = JSON.stringify(replaced);
  model.restart();
  expect(model.stationServices).toBeNull();
  dock(model);
  expect(model.stationServices?.shop).toBeDefined();
  const stardust = model.state.economy.stardust;
  const price = buyFirst(model);
  expect(price).toBeGreaterThan(0);
  expect(model.state.economy.stardust).toBe(stardust - price);
  expect(JSON.stringify(replaced)).toBe(before);
});
