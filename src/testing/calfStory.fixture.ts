import type { Vec } from "../data/types.ts";
import type { GameModel } from "../model/game/gameModel.ts";

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

/** Test support: one step of the calf's story with Ada at rest at a point and no drones. */
export function stepCalfStory(model: GameModel, ada: Vec, dt = 0.05): void {
  const flight = model.state.flight!;
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.dangerFor = 0;
  flight.player = { x: ada.x, y: ada.y };
  flight.velocity = { x: 0, y: 0 };
  model.step(dt, IDLE);
  // Reading the box shows its line.
  void model.conversation;
}

/** Test support: Ada beside the Echo Stone with the calf at her tail, `away` from the stone. */
export function besideEchoStone(model: GameModel, away: number): void {
  const flight = model.state.flight!;
  const stone = model.state.progress[3].friendStory!.place;
  const ada = { x: stone.x + 60, y: stone.y - 60 };
  flight.friend = {
    ...flight.friend,
    follower: { following: true, velocity: { x: 0, y: 0 }, x: stone.x - away, y: stone.y },
  };
  stepCalfStory(model, ada, 0.01);
}

/** Test support: the calf swims to its place at the stone, where Ada can Talk. */
export function calfReachesStone(model: GameModel): void {
  besideEchoStone(model, 200);
  const { player } = model.state.flight!;
  for (let time = 0; time < 12 && model.state.progress[3].friendStory!.step === 0; time += 0.05) {
    stepCalfStory(model, player);
  }
}
