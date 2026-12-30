import { NEEDLE_CADENCE } from "../data/capitalBosses.ts";
import type { GameContent } from "../data/types.ts";
import type { GameModel } from "../model/game/gameModel.ts";
import { endArrivalGrace } from "./arrivalGrace.ts";
import { beatBossFixture } from "./cartwheel.fixture.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** Test support: end Ada's arrival grace and beat Crossbow (beatBossFixture), with the holodisk in place. */
export function beatCrossbowFixture(content: GameContent, model: GameModel): void {
  endArrivalGrace(model.state.flight!);
  beatBossFixture(content, NEEDLE_CADENCE.id, model);
  model.step(0.001, idle);
}
