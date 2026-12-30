import type { StoryCall } from "../data/storyCalls.ts";
import type { GameModel } from "../model/game/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const WAIT_SECONDS = 6;

/**
 * Flies on until a story call opens, and returns its context, or null. `beforeStep` keeps the
 * flight around Ada as a test needs it.
 */
export function awaitStoryCall(model: GameModel, beforeStep: () => void = () => {}): string | null {
  for (let time = 0; time < WAIT_SECONDS && !model.state.dialogue; time += 0.05) {
    beforeStep();
    model.step(0.05, IDLE);
  }
  return model.state.dialogue?.context ?? null;
}

/** Waits for one story call and takes its last page's action. */
export function hearStoryCall(model: GameModel, call: StoryCall, beforeStep?: () => void): void {
  const opened = awaitStoryCall(model, beforeStep);
  if (opened !== call) {
    throw new Error(`Expected ${call}, not ${opened}`);
  }
  model.converse("continue");
}
