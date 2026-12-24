import { expect, it, vi } from "vitest";

import type { GalaxyNumber } from "../data/types.ts";
import { bakeTexture } from "./sceneAssets.ts";
import { bakeSkyAhead } from "./sceneBackdrop.ts";

vi.mock("phaser", () => ({ BlendModes: {}, Geom: {}, Scenes: { Events: {} }, TintModes: {} }));
vi.mock("./sceneAssets.ts", () => ({ bakeTexture: vi.fn() }));

const layers = [{ radius: 0.5 }, { radius: 1 }];

function fixture() {
  const baked: string[] = [];
  vi.mocked(bakeTexture).mockImplementation((_, key) => void baked.push(key));
  const scene = {
    backdropRules: undefined as object | undefined,
    galaxyBackdrops: new Map<GalaxyNumber, object>([[1, { sky: {} }]]),
    galaxyLoads: new Set<GalaxyNumber>([1, 3]),
    textures: {
      exists: (key: string) => baked.includes(key),
      get: () => ({ source: [{ width: 8 }] }),
    },
  };
  return { ahead: () => bakeSkyAhead(scene as never), baked, scene };
}

it("bakes the last galaxy asked for, one texture a call, once its data and rules are here", () => {
  const { ahead, baked, scene } = fixture();
  ahead();
  scene.backdropRules = { stars: { large: { scale: 2 }, layers } };
  ahead();
  expect(baked).toEqual([]);
  scene.galaxyBackdrops.set(3, { sky: {} });
  const counts = Array.from({ length: 6 }, () => {
    ahead();
    return baked.length;
  });
  expect(counts).toEqual([1, 2, 3, 4, 4, 4]);
  expect(baked).toEqual([
    "backdrop-sky-3",
    "backdrop-star-0.5",
    "backdrop-star-1",
    "backdrop-star-2",
  ]);
});
