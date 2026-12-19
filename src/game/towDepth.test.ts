import { describe, expect, it, vi } from "vitest";

import {
  ADA_DEPTH,
  ADA_LAYERS,
  playDepth,
  readStrandedCraft,
  readTowLine,
  TOW_DEPTH,
  TOW_LINE_DEPTH,
  type TowFrame,
} from "../art/index.ts";
import { JOB_POOL } from "../data/jobs.ts";
import type { Vec } from "../data/types.ts";
import { ART_MANIFEST, GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { passingRockDepth } from "./sceneShared.ts";
import { drawTow, type WorldContext } from "./sceneWorld.ts";

vi.mock("phaser", () => ({
  Math: {
    Vector2: class {
      x: number;
      y: number;
      constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
      }
    },
  },
}));
vi.mock("./sceneHud.ts", () => ({
  keylineEdges: () => [],
  keylineReach: () => 0,
  keylineSprite: vi.fn(),
  recordPoiSpriteTop: vi.fn(),
}));
vi.mock("./sceneObjects.ts", () => ({}));
vi.mock("./sceneSprites.ts", () => ({}));

// The frontmost a play object draws: the last pivot playDepth sorts, with a heavy's parts and
// lifts stacked on it.
const FRONT_PLAY = playDepth(1e9) + 1e-5;
// The craft's keyline draws 2e-6 under it (drawKeylines).
const CRAFT_KEYLINE = TOW_DEPTH - 2e-6;
// Ada's lowest layer about her hull.
const ADA_LOWEST = ADA_DEPTH + Math.min(...Object.values(ADA_LAYERS));

describe("the tow craft's layer", () => {
  it("draws the craft above every play object and rock, under Ada", () => {
    expect(TOW_DEPTH).toBeGreaterThan(FRONT_PLAY);
    expect(TOW_DEPTH).toBeGreaterThan(passingRockDepth(1e9));
    expect(TOW_DEPTH).toBeLessThan(ADA_LOWEST);
  });

  it("draws the tow line above every play object, under the craft's keyline and Ada", () => {
    expect(TOW_LINE_DEPTH).toBeGreaterThan(FRONT_PLAY);
    expect(TOW_LINE_DEPTH).toBeLessThan(CRAFT_KEYLINE);
    expect(TOW_LINE_DEPTH).toBeLessThan(ADA_LOWEST);
  });
});

describe("drawTow", () => {
  const galaxy = 1;
  const own = GALAXY_MANIFESTS.get(galaxy)!;
  const craftArt = readStrandedCraft(
    publicJson(own.tow!),
    own.assets as unknown as readonly TowFrame[],
  );
  // A Phaser object whose every method records its calls and returns the object.
  const chain = (): Record<string, ReturnType<typeof vi.fn>> =>
    new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
      get: (target, key: string, receiver) => (target[key] ??= vi.fn(() => receiver)),
    });

  function scene(player: Vec) {
    const towSprite = chain();
    return {
      keyed: [],
      light: false,
      model: { state: { flight: { galaxy, player, velocity: { x: 0, y: 0 } } } },
      project: (point: Vec) => point,
      reducedMotion: true,
      strandedCraft: new Map([[galaxy, craftArt]]),
      time: { now: 0 },
      towInk: chain(),
      towLine: readTowLine(publicJson(ART_MANIFEST.tow)),
      towSprite,
    };
  }

  it.each([
    ["stranded or handed off", false],
    ["towed", true],
  ])("draws the %s craft above a rock further forward", (_name, towing) => {
    const fixture = scene({ x: 300, y: 180 });
    const craft = { item: JOB_POOL[galaxy]!.craft[0]!, x: 300, y: 100 };
    drawTow(fixture as unknown as WorldContext, craft, towing);
    const depth = fixture.towSprite.setDepth!.mock.calls[0]![0] as number;
    expect(depth).toBeGreaterThan(playDepth(200));
    expect(depth).toBe(TOW_DEPTH);
  });
});
