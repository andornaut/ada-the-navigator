import { expect, it } from "vitest";

import {
  ENEMY_FIRE,
  ENEMY_ONLY_DAMAGE,
  ENEMY_SHOT_SPEED_SHARE,
  enemyDefinition,
  enemyFire,
  enemyOnly,
  fireDamageRatio,
  type FireProfile,
  PHANTOM_FLAGSHIP_ID,
} from "./enemyCatalog.ts";
import { PLATFORM_SIGNATURE } from "./enemySignatures.ts";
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

it.each([
  [1, 1, 0.4, 4],
  [3, 1, 0.4, 4],
  [4, 2, 0.5, 3],
  [5, 2, 0.5, 3],
  [2, 3, 0.6, 2],
  [6, 3, 0.6, 2],
] as const)(
  "fires every shared-weapon mount in galaxy %i at level %i and %f of Ada's rate",
  (galaxy, level, rate, lanceSeconds) => {
    const check = (fire: FireProfile, weapon: Weapon) => {
      expect(fire.weapon).toBe(weapon);
      expect(fire.level).toBe(level);
      expect(fire.interval).toBeCloseTo(weaponAt(weapon, level).intervalSeconds / rate, 12);
    };
    check(enemyDefinition(galaxy, "swarm").fire, "laser");
    check(enemyDefinition(galaxy, "fighter").fire, "multiLaser");
    check(enemyDefinition(galaxy, "interceptor").fire, "phaser");
    const retaliator = enemyDefinition(galaxy, "retaliator");
    check(retaliator.fire, "rapidMissile");
    check(retaliator.secondFire!, "multiLaser");

    const frigate = enemyDefinition(galaxy, "frigate").hardpoints;
    const weapons = frigate.flatMap((part) => (part.kind === "weapon" ? [part] : []));
    expect(weapons.find((part) => part.id === "port")?.fire.weapon).toBe("heavyMissile");
    for (const part of weapons) {
      check(part.fire, part.fixed ? "multiLaser" : part.id === "port" ? "heavyMissile" : "laser");
    }

    for (const variant of PLATFORM_SIGNATURE.variants) {
      const platform = enemyDefinition(galaxy, "platform", "", level, undefined, variant);
      for (const part of platform.hardpoints) {
        if (part.kind === "weapon") {
          check(part.fire, variant);
          expect(part.fire.burst).toBeUndefined();
        }
      }
    }

    const capitalIds = galaxy === 6 ? ["", PHANTOM_FLAGSHIP_ID] : [""];
    for (const id of capitalIds) {
      const capital = enemyDefinition(galaxy, "capital", id);
      const parts = capital.hardpoints.filter((part) => part.kind === "weapon");
      expect(parts.filter((part) => part.fixed).map((part) => part.fire.weapon)).toEqual([
        "multiLaser",
        "multiLaser",
      ]);
      expect(parts.some(({ fire }) => enemyOnly(fire.weapon))).toBe(true);
      for (const { fire } of parts) {
        if (enemyOnly(fire.weapon)) {
          expect(fire.level).toBe(1);
          expect(fire.interval).toBe(fire.weapon === "mineLayer" ? 2 : lanceSeconds);
        } else {
          check(fire, fire.weapon);
        }
      }
    }

    if (galaxy === 5 || galaxy === 2 || galaxy === 6) {
      const station = enemyDefinition(galaxy, "hostileStation");
      for (const part of station.hardpoints) {
        if (part.kind !== "weapon") {
          continue;
        }
        if (part.fire.weapon === "ringBurst") {
          expect(part.fire).toMatchObject({ interval: galaxy === 5 ? 3 : 2, level: 1 });
        } else {
          check(part.fire, part.fire.weapon as Weapon);
        }
      }
    }
  },
);

it("keeps enemy-only damage and the level-one policy independent of cadence", () => {
  expect(ENEMY_ONLY_DAMAGE).toEqual({ chargedLance: 6, mineLayer: 3, ringBurst: 1.5 });
  for (const weapon of ["chargedLance", "mineLayer", "ringBurst"] as const) {
    const fire = enemyFire({ level: 3, weapon });
    expect(fire.level).toBe(1);
    expect(fire.interval).toBe(ENEMY_FIRE[weapon].interval);
    expect(fireDamageRatio(fire)).toBe(ENEMY_ONLY_DAMAGE[weapon]);
  }
});
