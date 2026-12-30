import type { StoryCall } from "../data/storyCalls.ts";
import type { GameModel } from "../model/game/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** Flies on out of danger until a story call opens, and returns its context, or null. */
export function awaitStoryCall(model: GameModel, seconds = 6): string | null {
  for (let time = 0; time < seconds && !model.state.dialogue; time += 0.05) {
    model.state.flight!.dangerFor = 0;
    model.step(0.05, IDLE);
  }
  return model.state.dialogue?.context ?? null;
}

/** Waits for one story call and takes its last page's action. */
export function hearStoryCall(model: GameModel, call: StoryCall): void {
  const opened = awaitStoryCall(model);
  if (opened !== call) {
    throw new Error(`Expected ${call}, not ${opened}`);
  }
  model.converse("continue");
}
