import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { readStory, supportEntropy } from "../../testing/launch.ts";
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
