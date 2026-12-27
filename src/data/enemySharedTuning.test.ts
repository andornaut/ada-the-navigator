import { expect, it } from "vitest";

import {
  ENEMY_FIRE,
  ENEMY_ONLY_DAMAGE,
  ENEMY_SHOT_SPEED_SHARE,
  enemyFire,
  fireDamageRatio,
} from "./enemyCatalog.ts";
import type { Weapon } from "./types.ts";
import { definitionSpeed, WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

it("fires Ada's weapon at her interval and damage, with its own projectile speed, at every level", () => {
  for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
    for (const level of [1, 2, 3] as const) {
      const fire = enemyFire({ level, weapon });
      const shared = weaponAt(weapon, level);
      expect(fire.interval).toBe(shared.intervalSeconds);
      expect(fireDamageRatio(fire)).toBe(shared.damageRatio);
      expect(fire.projectileSpeed).toBe(
        weapon === "heavyMissile" ? 225 : definitionSpeed(shared) * ENEMY_SHOT_SPEED_SHARE,
      );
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
