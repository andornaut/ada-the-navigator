import { describe, expect, it } from "vitest";

import { planPlayerVolley } from "../model/playerProjectiles.ts";
import { CONTENT } from "./content.ts";
import { enemyFire } from "./enemyCatalog.ts";
import { SCREEN } from "./screen.ts";
import { WEAPON_CATALOG, weaponAt, weaponSpeed } from "./weaponCatalog.ts";

describe("weapon levels", () => {
  it.each([
    ["laser", [0.3, 0.3, 0.3, 0.3], [1, 1.25, 1.5, 1.75], [500, 600, 700, 800], [1, 1, 1, 1]],
    [
      "multiLaser",
      [0.4, 0.4, 0.4, 0.4],
      [0.7, 0.65, 0.6, 0.55],
      [400, 400, 400, 400],
      [3, 5, 7, 9],
    ],
    [
      "rapidMissile",
      [0.5, 0.4, 0.3, 0.2],
      [2, 2.25, 2.5, 2.75],
      [500, 600, 700, 800],
      [1, 1, 1, 1],
    ],
    ["heavyMissile", [2, 2, 2, 2], [5, 7, 9, 11], [400, 400, 400, 400], [1, 1, 1, 1]],
    ["scattershot", [1.2, 1.1, 1, 0.9], [1, 1, 1, 1], [600, 600, 600, 600], [11, 14, 17, 20]],
    ["phaser", [2, 2, 2, 2], [4, 6, 8, 10], [0, 0, 0, 0], [1, 1, 1, 1]],
  ] as const)(
    "sets %s's four intervals, per-hit damage, speeds and counts",
    (weapon, intervals, damage, speeds, counts) => {
      const levels = WEAPON_CATALOG[weapon];
      expect(levels.map((level) => level.intervalSeconds)).toEqual(intervals);
      expect(levels.map((level) => level.damageRatio)).toEqual(damage);
      expect(levels.map((level) => level.anglesDegrees.length)).toEqual(counts);
      expect(CONTENT.tuning.flight.projectileSpeed).toBe(600);
      for (const [index, level] of [1, 2, 3, 4].entries()) {
        expect(weaponSpeed(weapon, level)).toBeCloseTo(speeds[index]!, 9);
        if (weapon !== "phaser") {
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
      }
      for (const level of [1, 2, 3] as const) {
        const enemy = enemyFire({ level, weapon });
        expect(enemy.level).toBe(level);
        expect(enemy.projectileSpeed).toBeCloseTo(speeds[level - 1]! * 0.75, 9);
      }
    },
  );

  it.each([
    ["laser", "bolt", 300, null, null, null],
    ["multiLaser", "bolt", 300, null, null, null],
    ["rapidMissile", "missile", 220, 30, null, null],
    ["heavyMissile", "missile", 220, 60, null, null],
    ["scattershot", "dot", 125, null, 0.65, null],
    ["phaser", "beam", null, null, null, 300],
  ] as const)(
    "preserves %s's shape, reach, blast and fade at every level",
    (weapon, projectileKind, rangeWorld, blastRadius, fadeStartFraction, beamRange) => {
      for (const level of WEAPON_CATALOG[weapon]) {
        expect(level).toMatchObject({
          beamRange,
          blastRadius,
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
