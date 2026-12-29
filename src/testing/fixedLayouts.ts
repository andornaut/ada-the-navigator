import type { GameModel } from "../model/game/index.ts";
import type { GameState } from "../model/index.ts";

/**
 * Test support: a new game whose galaxies keep the fixed layouts, as a galaxy entered before layouts
 * were drawn per game does. First entry still draws the galaxy's seed.
 */
export function onFixedLayouts(model: GameModel): GameModel {
  for (const progress of Object.values(model.state.progress)) {
    progress.geography ??= { seed: null, sitePolicy: "legacy-fixed", version: 1 };
  }
  return model;
}

type Geography = NonNullable<GameState["progress"][1]["geography"]>;

/** Test support: a seeded geography record from before layouts were drawn per game. */
export const fixedGeography = (seed: number): Geography => ({
  seed,
  sitePolicy: "seeded",
  version: 1,
});
