import { expect, it, vi } from "vitest";

import type { GalaxyNumber } from "../data/types.ts";
import { bakeTexture } from "./sceneAssets.ts";
import { prepareArrival } from "./sceneBackdrop.ts";

const programs = vi.hoisted(() => new Set<string>());

/** A batch node whose program is named by its texture count, as Phaser's are. */
function node(name: string) {
  const made = {
    finalizeTextureCount: (count: number) => {
      made.programManager.currentConfig.base = `${name}-${count}`;
    },
    maxTexturesPerBatch: 3,
    programManager: {
      currentConfig: { base: name },
      getCurrentProgramSuite: () => void programs.add(made.programManager.currentConfig.base),
    },
  };
  return made;
}

vi.mock("phaser", () => ({ BlendModes: {}, Geom: {}, Scenes: { Events: {} }, TintModes: {} }));
vi.mock("./sceneAssets.ts", () => ({ bakeTexture: vi.fn() }));
vi.mock("./sceneHud.ts", () => ({
  keylineShader: () => ({ destroy: vi.fn(), renderNode: node("Keyline") }),
}));

const RULES = { stars: { large: { scale: 2 }, layers: [{ radius: 0.5 }, { radius: 1 }] } };
const BACKDROP = { far: [], planets: [], sky: {} };

function fixture() {
  programs.clear();
  const baked: string[] = [];
  vi.mocked(bakeTexture).mockImplementation((_, key) => void baked.push(key));
  const nodes = new Map<string, ReturnType<typeof node>>();
  const getNode = (name: string) => {
    nodes.set(name, nodes.get(name) ?? node(name));
    return nodes.get(name)!;
  };
  const scene = {
    backdropRules: undefined as object | undefined,
    galaxyBackdrops: new Map<GalaxyNumber, object>([[1, BACKDROP]]),
    galaxyLoads: new Set<GalaxyNumber>([1, 3]),
    game: {
      renderer: {
        renderNodes: { getNode, hasNode: () => true },
        shaderProgramFactory: {
          getKey: (base: string) => base,
          has: (key: string) => programs.has(key),
        },
      },
    },
    model: {},
    textures: {
      exists: (key: string) => baked.includes(key),
      get: () => ({ source: [{ width: 8 }] }),
    },
  };
  const frames = (count: number) =>
    Array.from({ length: count }, () => {
      const before = programs.size + baked.length;
      prepareArrival(scene as never);
      return programs.size + baked.length - before;
    });
  return { baked, frames, scene };
}

it("compiles one program a frame, up to the textures a batch takes", () => {
  const { frames } = fixture();
  expect(frames(8)).toEqual([1, 1, 1, 1, 1, 1, 1, 0]);
  expect([...programs]).toEqual([
    "BatchHandlerQuad-2",
    "BatchHandlerQuad-3",
    "BatchHandlerArtMesh-1",
    "BatchHandlerArtMesh-2",
    "BatchHandlerArtMesh-3",
    "BatchHandlerShape",
    "Keyline",
  ]);
});

it("bakes the last galaxy asked for, one texture a frame, once its data and rules are here", () => {
  const { baked, frames, scene } = fixture();
  frames(9);
  scene.backdropRules = RULES;
  frames(1);
  expect(baked).toEqual([]);
  scene.galaxyBackdrops.set(3, BACKDROP);
  expect(frames(5)).toEqual([1, 1, 1, 1, 0]);
  expect(baked).toEqual([
    "backdrop-sky-3",
    "backdrop-star-0.5",
    "backdrop-star-1",
    "backdrop-star-2",
  ]);
});
