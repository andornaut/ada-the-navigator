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
      [0.4, 0.4, 0.4, 0.4],
      [0.75, 0.65, 0.6, 0.55],
      [400, 400, 400, 400],
      [3, 5, 7, 9],
    ],
    ["rapidMissile", [0.5, 0.4, 0.3, 0.2], [2, 2.5, 3, 3.5], [450, 500, 550, 600], [1, 1, 1, 1]],
    ["scattershot", [1.2, 1.1, 1, 0.9], [1, 1, 1, 1], [400, 400, 400, 400], [11, 14, 17, 20]],
  ] as const)(
    "sets %s's four intervals, per-hit damage, speeds and counts",
    (weapon, intervals, damage, speeds, counts) => {
      const levels = WEAPON_CATALOG[weapon];
      expect(levels.map((level) => level.intervalSeconds)).toEqual(intervals);
      expect(levels.map((level) => level.damageRatio)).toEqual(damage);
      expect(levels.map((level) => level.anglesDegrees.length)).toEqual(counts);
      expect(CONTENT.tuning.flight.projectileSpeed).toBe(600);
      for (const [index, level] of [1, 2, 3, 4].entries()) {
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
    ["heavyMissile", "missile", 250, [75, 90, 105, 120], null, null],
    ["scattershot", "dot", 125, [null, null, null, null], 0.65, null],
    ["phaser", "beam", null, [null, null, null, null], null, 300],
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

  it("clamps levels outside the supported combat catalogue", () => {
    expect(weaponAt("laser", 0)).toBe(WEAPON_CATALOG.laser[0]);
    expect(weaponAt("laser", 9)).toBe(WEAPON_CATALOG.laser[3]);
  });
});
