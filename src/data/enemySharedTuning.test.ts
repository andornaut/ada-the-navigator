import { expect, it } from "vitest";

import { ENEMY_FIRE, enemyFire, fireDamageRatio } from "./enemyCatalog.ts";
import type { Weapon } from "./types.ts";
import { definitionSpeed, WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

it("fires Ada's weapon at her interval and damage, with shots at 0.75 of her speed, at every level", () => {
  for (const weapon of Object.keys(WEAPON_CATALOG) as Weapon[]) {
    for (const level of [1, 2, 3] as const) {
      const fire = enemyFire({ level, weapon });
      const shared = weaponAt(weapon, level);
      expect(fire.interval).toBe(shared.intervalSeconds);
      expect(fireDamageRatio(fire)).toBe(shared.damageRatio);
      expect(fire.projectileSpeed).toBeCloseTo(definitionSpeed(shared) * 0.75, 10);
    }
  }
});

it("takes only an enemy-only weapon's damage from its level", () => {
  const damage = { chargedLance: [4, 6, 8], mineLayer: [3, 4, 5], ringBurst: [1.5, 2, 2.5] };
  for (const weapon of ["chargedLance", "mineLayer", "ringBurst"] as const) {
    const fires = ([1, 2, 3] as const).map((level) => enemyFire({ level, weapon }));
    expect(fires.map(fireDamageRatio)).toEqual(damage[weapon]);
    for (const fire of fires) {
      expect(fire).toEqual({ ...fires[0], level: fire.level });
      expect(fire.interval).toBe(ENEMY_FIRE[weapon].interval);
    }
  }
});
