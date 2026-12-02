import { beforeEach, describe, expect, it, vi } from "vitest";

import type { OutpostPart, PartSprite } from "../art/index.ts";
import { filterTexture } from "./sceneAssets.ts";
import { drawSalvaged, type EnemiesContext } from "./sceneEnemies.ts";
import { drawRevealGroup, type ObjectsContext } from "./sceneObjects.ts";

vi.mock("phaser", () => ({ GameObjects: {}, Math: {}, TintModes: { FILL: 1 } }));
vi.mock("./sceneAssets.ts", () => ({ familyArt: vi.fn(), filterTexture: vi.fn() }));
vi.mock("./sceneHud.ts", () => ({
  drawCraftJets: vi.fn(),
  keylineSilhouette: vi.fn(),
  keylineSprite: vi.fn(),
}));
vi.mock("./sceneTargetMarkers.ts", () => ({ acknowledgePrimitiveTarget: vi.fn() }));

/** Phaser's forceEven sizing (DynamicTexture.setSize): floored, then odd sides raised by one. */
const even = (side: number) => Math.floor(side) + (Math.floor(side) % 2);

/**
 * A render texture as Phaser 4 sizes it: made at even texels unless told otherwise, and resized
 * in place, reallocating its GL texture only when the rounded size changes.
 */
class FakeRenderTexture {
  static made = 0;
  static destroyed = 0;
  static reallocated = 0;
  readonly texture = { key: `group-${FakeRenderTexture.made}` };
  width: number;
  height: number;

  constructor(width: number, height: number, forceEven = true) {
    FakeRenderTexture.made++;
    this.width = forceEven ? even(width) : width;
    this.height = forceEven ? even(height) : height;
  }

  resize(width: number, height: number, forceEven = true): this {
    const next = forceEven ? { height: even(height), width: even(width) } : { height, width };
    if (next.width !== this.width || next.height !== this.height) {
      FakeRenderTexture.reallocated++;
    }
    Object.assign(this, next);
    return this;
  }

  destroy(): void {
    FakeRenderTexture.destroyed++;
  }

  enableFilters(): this & { filters: unknown } {
    const set = vi.fn();
    return Object.assign(this, {
      filters: { internal: { addColorMatrix: () => ({ colorMatrix: { set } }) } },
    });
  }
}
for (const method of [
  "clear",
  "render",
  "setAlpha",
  "setDepth",
  "setDisplaySize",
  "setOrigin",
  "setPosition",
  "setVisible",
  "stamp",
] as const) {
  Object.assign(FakeRenderTexture.prototype, {
    [method]() {
      return this;
    },
  });
}

const frame = { displayHeight: 23, displayWidth: 41, id: "hull", pivot: { x: 0.5, y: 0.5 } };
const sprites = [
  { frame, hardpoint: null, layer: "base", offset: { x: 0, y: 0 } },
] as never as readonly PartSprite<never>[];
const parts = [
  { frame, offset: { x: 0, y: 0 }, order: 0 },
] as never as readonly OutpostPart<never>[];

function scene(scale: number) {
  const renderTexture = vi.fn(
    (_x: number, _y: number, width: number, height: number) => new FakeRenderTexture(width, height),
  );
  return {
    add: { renderTexture },
    light: false,
    passes: vi.fn(),
    rasters: { mark: vi.fn(), scale },
    revealGroups: new Map(),
    salvagedGroups: new Map(),
    textures: { getFrame: () => ({ height: 23, texture: { key: "hull" }, width: 41 }) },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(FakeRenderTexture, { destroyed: 0, made: 0, reallocated: 0 });
});

// A paused flight draws the same group every frame: 41 x 23 at (100.25, 50.5) covers 44 x 25 px,
// 55 x 31 texels at 1.25, both odd, which Phaser rounds up to 56 x 32.
const draws = [
  [
    "a salvaged hulk",
    (context: ReturnType<typeof scene>, point: { x: number; y: number }) =>
      drawSalvaged(context as never as EnemiesContext, "enemy:guard", "capital", sprites, point),
  ],
  [
    "an outpost reveal",
    (context: ReturnType<typeof scene>, point: { x: number; y: number }) =>
      drawRevealGroup(context as never as ObjectsContext, "outpost", parts, point, 0.5),
  ],
] as const;

describe("group render textures", () => {
  it.each(draws)("%s keeps one texture over a paused flight's frames", (_name, draw) => {
    const context = scene(1.25);
    for (let frame = 0; frame < 120; frame++) {
      draw(context, { x: 100.25, y: 50.5 });
    }
    expect(context.add.renderTexture).toHaveBeenCalledWith(0, 0, 55, 31);
    expect(FakeRenderTexture.made).toBe(1);
    expect(FakeRenderTexture.destroyed).toBe(0);
    expect(FakeRenderTexture.reallocated).toBe(0);
    expect(vi.mocked(filterTexture)).toHaveBeenCalledTimes(1);
  });

  it.each(draws)("%s resizes its one texture in place as it grows", (_name, draw) => {
    const context = scene(1.25);
    draw(context, { x: 100.25, y: 50.5 });
    context.rasters.scale = 2;
    for (let frame = 0; frame < 60; frame++) {
      draw(context, { x: 100.25, y: 50.5 });
    }
    expect(FakeRenderTexture.made).toBe(1);
    expect(FakeRenderTexture.destroyed).toBe(0);
    expect(FakeRenderTexture.reallocated).toBe(1);
    // A resize resets the minifying filter, so the group is filtered linearly again, once.
    expect(vi.mocked(filterTexture).mock.calls).toEqual([
      [context, "group-0", "linear"],
      [context, "group-0", "linear"],
    ]);
  });
});
