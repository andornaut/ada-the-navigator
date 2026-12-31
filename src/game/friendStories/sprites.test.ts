import { beforeEach, expect, it, vi } from "vitest";

import { partKey } from "../../art/index.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { GALAXY_MANIFESTS } from "../../testing/publicArt.ts";
import type { GameScene } from "../scene.ts";
import { drawFriendSprite } from "./sprites.ts";

const calls = vi.hoisted(() => ({ sprite: vi.fn() }));
vi.mock("../sceneHud.ts", () => ({ keylineSprite: vi.fn() }));
vi.mock("../sceneSprites.ts", () => ({ objectSprite: calls.sprite }));

beforeEach(() => {
  vi.clearAllMocks();
  calls.sprite.mockReturnValue({
    setDepth: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn().mockReturnThis(),
    setOrigin: vi.fn().mockReturnThis(),
    setPosition: vi.fn().mockReturnThis(),
  });
});

const sceneIn = (galaxy: GalaxyNumber, loaded: boolean) =>
  ({
    galaxyManifests: GALAXY_MANIFESTS,
    model: { state: { selectedGalaxy: galaxy } },
    project: (point: object) => point,
    // The boot set never holds another galaxy's art.
    shipAssets: [],
    textures: { exists: () => loaded },
  }) as unknown as GameScene;

it.each([
  [1, "friend-sunflower"],
  [3, "friend-echo-stone-dark"],
  [3, "friend-echo-stone-lit"],
  [4, "friend-gate-ribbons-0"],
  [5, "friend-last-lamp"],
  [6, "friend-ball"],
  [6, "friend-ball-game-11"],
] as const)("draws galaxy %i's %s from its own manifest once loaded", (galaxy, art) => {
  const at = { x: 0, y: 0 };
  expect(drawFriendSprite(sceneIn(galaxy, false), "part", art, at)).toBeUndefined();
  const scene = sceneIn(galaxy, true);
  expect(drawFriendSprite(scene, "part", art, at)).toBeDefined();
  expect(calls.sprite).toHaveBeenCalledExactlyOnceWith(
    scene,
    partKey(`friend:${galaxy}`, "part"),
    art,
  );
});
