import { describe, expect, it } from "vitest";

import { planPlayerVolley } from "../model/playerProjectiles.ts";
import { CONTENT } from "./content.ts";
import { enemyFire } from "./enemyCatalog.ts";
import { SCREEN } from "./screen.ts";
import { definitionSpeed, WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

describe("weapon levels", () => {
  it.each([
    [
      "multiLaser",
      [0.4, 0.4, 0.4, 0.4, 0.4],
      [0.8, 0.725, 0.65, 0.575, 0.5],
      [400, 400, 400, 400, 400],
      [3, 5, 7, 9, 11],
    ],
    [
      "rapidMissile",
      [0.5, 0.425, 0.35, 0.275, 0.2],
      [2, 2.5, 3, 3.5, 4],
      [450, 500, 550, 600, 650],
      [1, 1, 1, 1, 1],
    ],
    [
      "scattershot",
      [1.2, 1.1, 1, 0.9, 0.8],
      [1, 1, 1, 1, 1],
      [400, 400, 400, 400, 400],
      [11, 14, 17, 20, 23],
    ],
    [
      "laser",
      [0.3, 0.3, 0.3, 0.3, 0.3],
      [1, 1.35, 1.7, 2.05, 2.4],
      [450, 500, 550, 600, 650],
      [1, 1, 1, 1, 1],
    ],
    [
      "heavyMissile",
      [1.5, 1.5, 1.5, 1.5, 1.5],
      [6, 8, 10, 12, 14],
      [350, 350, 350, 350, 350],
      [1, 1, 1, 1, 1],
    ],
  ] as const)(
    "sets %s's intervals, per-hit damage, speeds and counts",
    (weapon, intervals, damage, speeds, counts) => {
      const levels = WEAPON_CATALOG[weapon];
      expect(levels.map((level) => level.intervalSeconds)).toEqual(intervals);
      expect(levels.map((level) => level.damageRatio)).toEqual(damage);
      expect(levels.map((level) => level.anglesDegrees.length)).toEqual(counts);
      expect(CONTENT.tuning.flight.projectileSpeed).toBe(600);
      for (const [index, level] of [1, 2, 3, 4, 5].entries()) {
        expect(definitionSpeed(weaponAt(weapon, level))).toBeCloseTo(speeds[index]!, 9);
        const volley = planPlayerVolley(weaponAt(weapon, level), {
          aim: { x: 1, y: 0 },
          baseDamage: CONTENT.tuning.flight.playerShotDamage,
          baseLifetime: CONTENT.tuning.flight.projectileLifetime,
          baseSpeed: CONTENT.tuning.flight.projectileSpeed,
          origin: { x: 0, y: 0 },
          viewportWidth: SCREEN.width,
        });
        expect(volley.projectiles).toHaveLength(counts[index]!);
        for (const shot of volley.projectiles) {
          expect(Math.hypot(shot.velocity.x, shot.velocity.y)).toBeCloseTo(speeds[index]!, 9);
        }
      }
      for (const level of [1, 2, 3] as const) {
        const enemy = enemyFire({ level, weapon });
        expect(enemy.level).toBe(level);
        expect(enemy.projectileSpeed).toBeCloseTo(speeds[level - 1]! * 0.75, 9);
      }
    },
  );

  it.each([
    ["heavyMissile", "missile", 250, [75, 90, 105, 120, 135], null, null],
    ["scattershot", "dot", 150, [null, null, null, null, null], 0.65, null],
    ["phaser", "beam", null, [null, null, null, null, null], null, 350],
  ] as const)(
    "keeps %s's shape, reach and fade at every level and sets each level's blast",
    (weapon, projectileKind, rangeWorld, blasts, fadeStartFraction, beamRange) => {
      for (const [index, level] of WEAPON_CATALOG[weapon].entries()) {
        expect(level).toMatchObject({
          beamRange,
          blastRadius: blasts[index],
          fadeStartFraction,
          projectileKind,
          rangeWorld,
        });
      }
    },
  );

  it("raises Phaser damage by two and shortens its interval by 0.1 s per level", () => {
    expect(WEAPON_CATALOG.phaser.map((level) => level.damageRatio)).toEqual([4, 6, 8, 10, 12]);
    expect(WEAPON_CATALOG.phaser.map((level) => level.intervalSeconds)).toEqual([
      1.5, 1.4, 1.3, 1.2, 1.1,
    ]);
  });

  it("clamps levels outside the supported combat catalogue", () => {
    expect(weaponAt("laser", 0)).toBe(WEAPON_CATALOG.laser[0]);
    expect(weaponAt("laser", 9)).toBe(WEAPON_CATALOG.laser[4]);
  });
});
