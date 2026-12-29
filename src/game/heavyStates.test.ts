import { describe, expect, it, vi } from "vitest";

import platformHardpoints from "../../public/art/cartwheel/enemies/platformWheel-hardpoints.json";
import capitalHardpoints from "../../public/art/enemies/fleetCapital-hardpoints.json";
import {
  CLAIM,
  composedArchetypes,
  enemyArt,
  type EnemyFrame,
  enemyFrameSets,
  SALVAGED,
  salvagedMatrix,
  spriteOwner,
  spritesBounds,
} from "../art/index.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { createEnemy } from "../model/ai/index.ts";
import { ART_MANIFEST } from "../testing/publicArt.ts";
import { drawEnemySprite, type EnemiesContext } from "./sceneEnemies.ts";
import { frameTop } from "./sceneHud.ts";
import { objectSprite } from "./sceneSprites.ts";

vi.mock("phaser", () => ({ Math: {}, TintModes: { FILL: 1 } }));
vi.mock("./sceneAssets.ts", () => ({ familyArt: vi.fn(), filterTexture: vi.fn() }));
vi.mock("./sceneHud.ts", () => ({
  drawCraftJets: vi.fn(),
  frameTop: vi.fn(() => 0),
  keylineReach: vi.fn(() => 0),
  keylineSilhouette: vi.fn(),
  keylineSprite: vi.fn(),
}));
vi.mock("./sceneSprites.ts", () => {
  const sprite: Record<string, () => unknown> = {};
  for (const method of ["setDepth", "setDisplaySize", "setOrigin", "setPosition", "setTint"]) {
    sprite[method] = () => sprite;
  }
  return { drawTaper: vi.fn(), objectSprite: vi.fn(() => sprite) };
});
vi.mock("./sceneTargetMarkers.ts", () => ({
  acknowledgePrimitiveTarget: vi.fn(),
  recordTargetArtLayer: vi.fn(),
}));

const assets = ART_MANIFEST.assets as EnemyFrame[];
const capital = enemyArt(
  () => undefined,
  (archetype) => (archetype === "capital" ? capitalHardpoints : undefined),
  composedArchetypes(assets),
  assets,
  enemyFrameSets(assets),
).get("capital")!;
const platform = enemyArt(
  () => undefined,
  (archetype) => (archetype === "platform" ? platformHardpoints : undefined),
  composedArchetypes(assets.filter(({ family }) => family === "claim")),
  assets,
  enemyFrameSets(assets, CLAIM),
  CLAIM,
  "claim",
).get("platform")!;

/** Applies a 4 x 5 row-major colour matrix to an opaque RGB colour. */
const apply = (matrix: readonly number[], rgb: readonly number[]) =>
  [0, 1, 2].map((row) =>
    [0, 1, 2].reduce((sum, column) => sum + matrix[row * 5 + column]! * rgb[column]!, 0),
  );

describe("disabled heavy", () => {
  it("draws only its composed parts, with no Disabled banner over it", () => {
    const enemy = createEnemy(
      enemyActorDefinition(1, "capital", "enemy:capital"),
      { archetype: "capital", id: "enemy:capital", packId: null, phase: 0 },
      { x: 0, y: 0 },
    );
    for (const part of enemy.hardpoints) {
      part.hp = 0;
    }
    enemy.disabled = true;
    // A banner list on the scene stays empty: drawing the heavy places no banner.
    const banners: unknown[] = [];
    const scene = {
      banners,
      hitFlashes: { observe: () => false },
      model: { state: { docked: false, flight: { galaxy: 1 } } },
      time: { now: 0 },
      warpCover: true,
    } as unknown as EnemiesContext;
    drawEnemySprite(scene, capital as never, { x: 100, y: 80 }, enemy.id, enemy);
    expect(banners).toEqual([]);
    const keys = vi.mocked(objectSprite).mock.calls.map(([, key]) => key);
    expect(keys).toContain(enemy.id);
    expect(keys.every((key) => spriteOwner(key) === enemy.id)).toBe(true);
  });
});

describe("hull bar", () => {
  it("keeps its height over a stationary heavy whose turrets turn, and follows a moving one", () => {
    const sprite: Record<string, unknown> = {
      displayHeight: 40,
      frame: { cutHeight: 40 },
      originY: 0.5,
      y: 80,
    };
    for (const method of ["setDepth", "setDisplaySize", "setOrigin", "setPosition"]) {
      sprite[method] = () => sprite;
    }
    vi.mocked(objectSprite).mockReturnValue(sprite as never);
    const barTops = (archetype: "capital" | "platform") => {
      const id = `enemy:${archetype}`;
      const enemy = createEnemy(
        enemyActorDefinition(6, archetype, id),
        { archetype, id, packId: null, phase: 0 },
        { x: 0, y: 0 },
      );
      enemy.engaged = true;
      return [0, 0.2].map((top) => {
        vi.mocked(frameTop).mockReturnValue(top);
        const fillRect = vi.fn();
        const ink: Record<string, unknown> = { fillRect };
        ink.fillStyle = () => ink;
        const scene = {
          hitFlashes: { observe: () => false },
          indicatorInk: ink,
          light: true,
          model: { state: { docked: false, flight: { galaxy: 6 } } },
          scale: { height: 360, width: 720 },
          time: { now: 0 },
        } as unknown as EnemiesContext;
        drawEnemySprite(
          scene,
          (archetype === "capital" ? capital : platform) as never,
          { x: 300, y: 180 },
          id,
          enemy,
        );
        return fillRect.mock.calls[0]![1] as number;
      });
    };
    const [still, turned] = barTops("platform");
    expect(turned).toBe(still);
    const [level, lower] = barTops("capital");
    expect(lower).toBeGreaterThan(level!);
  });
});

describe("salvaged dimming", () => {
  it("mixes each colour 85% toward its Rec. 601 grey and keeps alpha opaque", () => {
    const matrix = salvagedMatrix();
    expect(matrix).toHaveLength(20);
    expect(matrix.slice(15)).toEqual([0, 0, 0, 1, 0]);
    for (const rgb of [
      [214, 139, 114],
      [255, 0, 0],
      [24, 20, 37],
    ] as const) {
      const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
      const expected = rgb.map((c) => c + 0.85 * (luma - c));
      apply(matrix, rgb).forEach((c, index) => expect(c).toBeCloseTo(expected[index]!, 9));
    }
    expect(SALVAGED).toEqual({ grey: 0.85 });
  });

  it("bounds a composed frame around its sprites' pivots", () => {
    const frame = (width: number, pivot = 0.5) =>
      ({
        displayHeight: width,
        displayWidth: width,
        id: "f",
        pivot: { x: pivot, y: pivot },
      }) as const;
    expect(
      spritesBounds([
        { frame: frame(20), offset: { x: 0, y: 0 } },
        { frame: frame(4), offset: { x: 15, y: -12 } },
      ]),
    ).toEqual({ bottom: 10, left: -10, right: 17, top: -14 });
  });
});
