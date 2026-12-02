import { expect, it } from "vitest";

import { BACKDROP_DEPTH, backdropRockDepth, playDepth } from "../art/index.ts";
import { LANDMARK_DEPTH, passingRockDepth } from "./sceneShared.ts";

it("draws a passing rock under every landmark and play object, over the backdrop rocks", () => {
  for (const y of [-1e9, -500, 0, 180, 360, 1e9]) {
    const depth = passingRockDepth(y);
    expect(depth).toBeLessThan(LANDMARK_DEPTH);
    expect(depth).toBeLessThan(playDepth(-1e9));
    expect(depth).toBeGreaterThan(backdropRockDepth(BACKDROP_DEPTH.rocks, 1e9));
  }
  expect(passingRockDepth(100)).toBeLessThan(passingRockDepth(200));
});
