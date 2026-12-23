import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";

// Reads story pages, the second choice on choice pages, until the unlocked galaxies change.
function readToUnlock(model: GameModel): void {
  const before = model.state.unlocked.length;
  for (let turn = 0; turn < 60 && model.state.unlocked.length === before; turn++) {
    const page = model.storyView?.page;
    if (!page) {
      return;
    }
    if (page.choices) {
      model.storyChoose(Math.min(1, page.choices.length - 1));
    } else {
      model.storyNext();
    }
  }
}

// A galaxy's quest done and its holodisk in, flown, so returning home plays its resolution.
function questDone(galaxy: GalaxyNumber, unlocked: GalaxyNumber[]): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked });
  for (const id of GALAXY_NUMBERS) {
    model.state.progress[id].opened = true;
  }
  model.startGalaxy(galaxy);
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    introduced: true,
    questComplete: true,
    stage: galaxy === 1 ? 4 : 5,
  });
  return model;
}

describe("unlocking along the route", () => {
  it("unlocks Whirlpool after Sunflower", () => {
    const model = questDone(1, [1]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3]);
    // The route map flies the ship from Sunflower to Whirlpool, then rests there.
    expect(model.routeFlight).toEqual({ from: 1, opened: [2], to: 2 });
    model.finishRouteFlight();
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.selectedPosition).toBe(2);
  });

  it("unlocks only Needle after Whirlpool and selects its mounted story", () => {
    const model = questDone(3, [1, 3]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3, 4]);
    // The route animation advances exactly one mounted chapter.
    expect(model.routeFlight).toEqual({ from: 2, opened: [3], to: 3 });
    expect(model.galaxyMapSelection).toBe(3);
    model.finishRouteFlight();
    // Needle's mounted story becomes the next selected chapter.
    expect(model.galaxyMapSelection).toBe(4);
    expect(model.selectedPosition).toBe(3);
    // Selection can return to Whirlpool and launch its existing chapter.
    model.stepGalaxy(-1);
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.jump()).toBe(true);
    expect(model.state.flight?.galaxy).toBe(3);
  });

  it("announces each newly unlocked galaxy", () => {
    // Whirlpool unlocks the mounted Needle chapter.
    const whirlpool = questDone(3, [1, 3]);
    whirlpool.returnHome();
    readToUnlock(whirlpool);
    expect(whirlpool.state.unlocked).toEqual([1, 3, 4]);
    expect(whirlpool.state.announceGalaxy).toBe(true);
    // Cartwheel unlocks the mounted Phantom chapter and announces it.
    const cartwheel = questDone(2, [1, 3, 4, 5, 2]);
    cartwheel.returnHome();
    readToUnlock(cartwheel);
    expect(cartwheel.state.unlocked).toEqual([1, 3, 4, 5, 2, 6]);
    expect(cartwheel.state.announceGalaxy).toBe(true);
    readStory(cartwheel, 1);
    cartwheel.finishRouteFlight();
    expect(cartwheel.galaxyMapSelection).toBe(6);
    expect(cartwheel.selectedPosition).toBe(6);
  });
});
