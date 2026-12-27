import { expect, it } from "vitest";

import {
  ENEMY_FIRE,
  ENEMY_ONLY_DAMAGE,
  ENEMY_SHOT_SPEED_SHARE,
  enemyFire,
  fireDamageRatio,
} from "./enemyCatalog.ts";
import type { Weapon } from "./types.ts";
import { definitionSpeed, enemyWeaponAt, WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

it("uses the enemy definition's interval and speed share, and Ada's damage, at every level", () => {
  for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
    for (const level of [1, 2, 3] as const) {
      const fire = enemyFire({ level, weapon });
      const shared = enemyWeaponAt(weapon, level);
      expect(fire.interval).toBe(shared.intervalSeconds);
      expect(fireDamageRatio(fire)).toBe(weaponAt(weapon, level).damageRatio);
      expect(fire.projectileSpeed).toBe(
        definitionSpeed(enemyWeaponAt(weapon, level)) * ENEMY_SHOT_SPEED_SHARE,
      );
    }
  }
});

it("gives the enemy Heavy Missile its own interval, speed and blast at every equipped level", () => {
  for (const level of [1, 2, 3] as const) {
    expect(enemyWeaponAt("heavyMissile", level).blastRadius).toBe(60);
    expect(enemyFire({ level, weapon: "heavyMissile" })).toMatchObject({
      interval: 2,
      projectileSpeed: 225,
    });
  }
});

it("gives the enemy Phaser its own interval at every equipped level", () => {
  for (const level of [1, 2, 3] as const) {
    expect(enemyFire({ level, weapon: "phaser" }).interval).toBe(2);
  }
});

it("keeps enemy-only damage and the level-one policy independent of cadence", () => {
  expect(ENEMY_ONLY_DAMAGE).toEqual({ chargedLance: 6, mineLayer: 3, ringBurst: 1.5 });
  for (const weapon of ["chargedLance", "mineLayer", "ringBurst"] as const) {
    const fire = enemyFire({ level: 3, weapon });
    expect(fire.level).toBe(1);
    expect(fire.interval).toBe(ENEMY_FIRE[weapon].interval);
    expect(fireDamageRatio(fire)).toBe(ENEMY_ONLY_DAMAGE[weapon]);
  }
});
