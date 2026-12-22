import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { relaunch } from "../../testing/launch.ts";
import { supportEntropy } from "../../testing/launchSeeds.ts";
import { GameModel } from "./gameModel.ts";

/** A campaign back at boarding after one Sunflower flight, its undiscovered sites at `sites`. */
function boarding(sites: Record<string, { x: number; y: number }>): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  model.returnHome();
  model.state.progress[1].requiredSites = sites;
  return relaunch(CONTENT, model.save());
}

it("refuses a Sunflower launch whose saved sites leave a route guard no room, naming the site", () => {
  // Three sites on one point leave too little clear ground for every route guard.
  const crowded = { x: 5000, y: 0 };
  const model = boarding({ growers: crowded, salvagers: crowded, workshop: crowded });
  const saved = model.save();
  expect(() => model.startGalaxy(1)).toThrow(
    /^No clear guard formation for required Sunflower site (growers|workshop|salvagers)$/u,
  );
  expect(model.state.mode).toBe("home");
  expect(model.save()).toBe(saved);
});
