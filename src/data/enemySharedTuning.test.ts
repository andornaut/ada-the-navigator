import { expect, it } from "vitest";

import {
  ENEMY_FIRE,
  ENEMY_ONLY_DAMAGE,
  ENEMY_SHOT_SPEED_SHARE,
  enemyFire,
  fireDamageRatio,
} from "./enemyCatalog.ts";
import { ENEMY_SHARED_WEAPON_TUNING } from "./enemyWeaponLevels.ts";
import type { Weapon } from "./types.ts";
import { WEAPON_CATALOG, weaponAt, weaponSpeed } from "./weaponCatalog.ts";

it("uses equipped player intervals, damage and speed share at every level", () => {
  for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
    for (const level of [1, 2, 3] as const) {
      const fire = enemyFire({ level, weapon });
      const player = weaponAt(weapon, level);
      expect(fire.interval).toBe(player.intervalSeconds);
      expect(ENEMY_SHARED_WEAPON_TUNING.damageMultiplier).toBe(1);
      expect(fireDamageRatio(fire)).toBe(player.damageRatio);
      expect(fire.projectileSpeed).toBe(weaponSpeed(weapon, level) * ENEMY_SHOT_SPEED_SHARE);
    }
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
