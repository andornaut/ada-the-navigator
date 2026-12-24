import { expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { STORY_SPACING } from "../data/storyPlaces.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

// Nearer than the clearance every story place keeps from a current, so no position qualifies.
vi.mock("../data/storyPlaces.ts", async (original) => ({
  ...(await original<typeof import("../data/storyPlaces.ts")>()),
  FAMILY_CURRENT_DISTANCE: { least: 100, most: 700 },
}));

it("places the family by the story place distances when no current leads back to Marlo", () => {
  seedLaunches(7907);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(3);
  const { requiredSites } = model.state.progress[3];
  const before = structuredClone(requiredSites);
  const leg = worldDistance(
    flightWorldContext(model.state.flight!),
    requiredSites!.whale!,
    requiredSites!.family!,
  );
  expect(leg).toBeGreaterThanOrEqual(STORY_SPACING.least);
  expect(leg).toBeLessThanOrEqual(STORY_SPACING.longestLeg);
  model.state.flight!.dangerFor = 0;
  model.returnHome();
  readStory(model);
  model.startGalaxy(3);
  expect(model.state.progress[3].requiredSites).toEqual(before);
});
