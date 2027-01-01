import { describe, expect, it } from "vitest";

import ENEMY_WEAPONS from "../../public/art/enemy-weapons.json";
import { readEnemyWeaponsArt } from "../art/enemyWeaponsArt.ts";
import {
  beam,
  BEAM_MS,
  blast,
  EFFECT_COLOURS,
  type EffectShape,
  fanBolt,
  fanVolley,
  mineSolid,
  missileFrame,
  missileSolid,
  PHASER_BANDS,
  readWeaponSolids,
  screenAngle,
  spark,
  SPARK_MS,
} from "../art/weaponEffects.ts";
import { CORE_MANIFEST } from "../testing/publicArt.ts";

// World directions of headings 14 (screen right), 2 (down) and 13 (between).
const heading = (index: number) => ({
  x: Math.cos((index * Math.PI) / 8),
  y: Math.sin((index * Math.PI) / 8),
});
const origin = { x: 0, y: 0 };
const ofKind = <K extends EffectShape["kind"]>(shapes: readonly EffectShape[], kind: K) =>
  shapes.filter((shape): shape is Extract<EffectShape, { kind: K }> => shape.kind === kind);
describe("bolt, pellet and fan", () => {
  it("measures neighbouring heads apart on screen, under 5.6 px for the band", () => {
    const row = (gap: number) =>
      [-1, 0, 1].map((index) => ({ at: { x: 100, y: index * gap }, velocity: heading(14) }));
    expect(fanVolley(origin, row(5.5)).map(({ colour }) => colour)).toEqual([
      EFFECT_COLOURS.amber,
      EFFECT_COLOURS.cream,
    ]);
    const far = fanVolley(origin, row(5.7));
    expect(far).toHaveLength(3);
    expect(far[1]).toEqual(fanBolt({ x: 100, y: 0 }, screenAngle(heading(14))));
  });
});

describe("missiles", () => {
  it("flicker between two frames, 50 ms for Rapid and 90 ms for Heavy, held at 0 when reduced", () => {
    expect([0, 49, 50, 99, 100].map((ms) => missileFrame("rapid", false, ms))).toEqual([
      0, 0, 1, 1, 0,
    ]);
    expect([0, 89, 90, 180].map((ms) => missileFrame("heavy", false, ms))).toEqual([0, 0, 1, 0]);
    expect([50, 90, 150].map((ms) => missileFrame("heavy", true, ms))).toEqual([0, 0, 0]);
    expect(missileFrame("rapid", true, 50)).toBe(0);
  });

  it("reads every heading and spin frame from the core manifest", () => {
    const solids = readWeaponSolids(CORE_MANIFEST.assets)!;
    expect([...solids.missiles.keys()].sort()).toEqual([
      "enemyHeavyMissile",
      "enemyRapidMissile",
      "heavyMissile",
      "rapidMissile",
    ]);
    const rapid = solids.missiles.get("rapidMissile")!;
    expect(rapid).toMatchObject({ height: 24.5, pivot: { x: 0.5, y: 0.5 }, width: 24.5 });
    expect(solids.missiles.get("heavyMissile")).toMatchObject({ height: 42, width: 42 });
    expect(solids.missiles.get("enemyHeavyMissile")).toMatchObject({ height: 42, width: 42 });
    expect(solids.mine).toMatchObject({ height: 21, width: 21 });
    expect(rapid.ids).toEqual(Array.from({ length: 32 }, (_, k) => `weapon-rapidMissile-${k}`));
    expect(solids.missiles.get("enemyRapidMissile")!.ids[31]).toBe("weapon-enemyRapidMissile-31");
    expect(solids.mine.levels).toEqual(
      [0, 1, 2, 3].map((level) => Array.from({ length: 8 }, (_, j) => `weapon-mine-${level}-${j}`)),
    );
  });

  it("reads no frames when any heading or spin step is missing", () => {
    const assets = CORE_MANIFEST.assets;
    expect(readWeaponSolids(assets.filter(({ id }) => id !== "weapon-heavyMissile-9"))).toBe(
      undefined,
    );
    expect(
      readWeaponSolids(assets.filter(({ id }) => id !== "weapon-enemyHeavyMissile-0")),
    ).toBeUndefined();
    expect(readWeaponSolids(assets.filter(({ id }) => id !== "weapon-mine-1-3"))).toBe(undefined);
    // The last frame alone may go: the count follows the rows, but every pulse level must match.
    expect(readWeaponSolids(assets.filter(({ id }) => id !== "weapon-mine-3-7"))).toBe(undefined);
    const resized = assets.map((asset) =>
      asset.id === "weapon-rapidMissile-4" ? { ...asset, displayWidth: 30 } : asset,
    );
    expect(readWeaponSolids(resized)).toBeUndefined();
    // Ada's missiles are required; the enemy ones are not.
    const adaOnly = assets.filter(({ id }) => !id.startsWith("weapon-enemy"));
    expect(readWeaponSolids(adaOnly)?.missiles.has("enemyRapidMissile")).toBe(false);
    expect(readWeaponSolids(assets.filter(({ id }) => !id.startsWith("weapon-rapid")))).toBe(
      undefined,
    );
    expect(readWeaponSolids([])).toBeUndefined();
  });

  it("picks the frame for the nearest of 32 world headings", () => {
    const solids = readWeaponSolids(CORE_MANIFEST.assets)!;
    const at = (k: number) => ({
      x: Math.cos((k * Math.PI) / 16) * 400,
      y: Math.sin((k * Math.PI) / 16) * 400,
    });
    const id = (model: string, velocity: { x: number; y: number }) =>
      missileSolid(solids, model, velocity)?.id;
    expect(id("rapidMissile", at(0))).toBe("weapon-rapidMissile-0");
    expect(id("heavyMissile", at(28))).toBe("weapon-heavyMissile-28");
    expect(id("rapidMissile", at(-1))).toBe("weapon-rapidMissile-31");
    expect(id("enemyRapidMissile", at(4.4))).toBe("weapon-enemyRapidMissile-4");
    expect(missileSolid(solids, "enemyHeavyMissile", at(3))).toMatchObject({ width: 42 });
    expect(missileSolid(solids, "plasma", at(3))).toBeUndefined();
  });

  it("wraps the mine's spin step by its frame count, at its nearest pulse level", () => {
    const solids = readWeaponSolids(CORE_MANIFEST.assets)!;
    expect([0, 1, 7, 8, 9, 32].map((step) => mineSolid(solids, step, 0))).toEqual(
      [0, 1, 7, 0, 1, 0].map((j) => `weapon-mine-0-${j}`),
    );
    expect([0.1, 0.4, 0.6, 1].map((pulse) => mineSolid(solids, 10, pulse))).toEqual(
      [0, 1, 2, 3].map((level) => `weapon-mine-${level}-2`),
    );
  });
});

describe("missile blasts", () => {
  it("grows an amber ring by an ease-out cubic in held alpha steps, thinning from 4 to 2 px", () => {
    const ring = (t: number) =>
      ofKind(blast(origin, 60, false, t), "ellipse").find(({ part }) => part === "ring")!;
    expect(ring(0)).toMatchObject({ alpha: 1, colour: EFFECT_COLOURS.amber, stroke: 4 });
    expect(ring(90).halfWidth).toBeCloseTo(60 * (1 - 0.5 ** 3), 9);
    expect(ring(180)).toMatchObject({ alpha: 0.66, halfHeight: 60, halfWidth: 60 });
    expect(ring(179).alpha).toBe(1);
    expect(ring(260).alpha).toBe(0.33);
    expect(ring(170).stroke).toBeCloseTo(3, 9);
    expect(blast(origin, 60, false, 340)).toEqual([]);
    // No tint fills the circle.
    expect(
      ofKind(blast(origin, 60, false, 100), "ellipse").filter(({ stroke }) => stroke === undefined),
    ).toEqual([]);
  });

  it("holds a still ring at R under reduced motion in the same alpha steps", () => {
    expect(blast(origin, 30, true, 0)).toEqual([
      {
        alpha: 1,
        at: origin,
        colour: EFFECT_COLOURS.amber,
        halfHeight: 30,
        halfWidth: 30,
        kind: "ellipse",
        part: "ring",
        stroke: 3,
      },
    ]);
    expect(blast(origin, 60, true, 200)[0]).toMatchObject({ alpha: 0.66, halfWidth: 60 });
    expect(blast(origin, 60, true, 299)[0]).toMatchObject({ alpha: 0.33 });
    expect(blast(origin, 60, true, 300)).toEqual([]);
  });
});

describe("the Phaser beam", () => {
  const shapesOf = (...args: Parameters<typeof beam>) => beam(...args).shapes;

  it("keeps the 300 ms beam and 160 ms spark lifetimes", () => {
    expect(BEAM_MS).toBe(300);
    expect(SPARK_MS).toBe(160);
    expect(shapesOf(origin, { x: 100, y: 0 }, true, false, 299).length).toBeGreaterThan(0);
    expect(beam(origin, { x: 100, y: 0 }, true, false, 300)).toEqual({ edged: [], shapes: [] });
    expect(spark(origin, 0, false, 159).length).toBeGreaterThan(0);
    expect(spark(origin, 0, false, 160)).toEqual([]);
  });

  it("draws the enemy Phaser's bands and bloom, as wide as the 10 world units it hits", () => {
    const enemy = readEnemyWeaponsArt(ENEMY_WEAPONS)!.phaser;
    expect(PHASER_BANDS.layers.map(({ width }) => width)).toEqual(
      enemy.layers.map(({ width }) => width),
    );
    expect(PHASER_BANDS.bloom.map(({ radius }) => radius)).toEqual(
      enemy.bloom.map(({ radius }) => radius),
    );
    const width = (to: { x: number; y: number }) => {
      const [first, , , last] = ofKind(beam(origin, to, true, false, 30).shapes, "polygon")[0]!
        .points;
      return Math.hypot(last!.x - first!.x, last!.y - first!.y);
    };
    // Across the screen, then down it.
    expect(width({ x: 100, y: 0 })).toBeCloseTo(10 / Math.SQRT2, 9);
    expect(width({ x: 0, y: 100 })).toBeCloseTo(10 * Math.SQRT2, 9);
  });
});

describe("the hit spark", () => {
  it("becomes a still cream ring of radius 3 and width 2 at the held fade under reduced motion", () => {
    expect(spark(origin, 1, true, 30)).toEqual([
      {
        alpha: 1,
        at: origin,
        colour: EFFECT_COLOURS.cream,
        halfHeight: 3,
        halfWidth: 3,
        kind: "ellipse",
        stroke: 2,
      },
    ]);
    expect(spark(origin, 1, true, 80)[0]).toMatchObject({ alpha: 0.6 });
    expect(spark(origin, 1, true, 120)[0]).toMatchObject({ alpha: 0.3 });
  });
});
