import { expect, it } from "vitest";

import {
  enemyDefinition,
  enemyFire,
  enemyOnly,
  fireDamageRatio,
  type FireProfile,
} from "../data/enemyCatalog.ts";
import { enemyEnginePhysics } from "../data/enemyEngineLevels.ts";
import { enemyWeaponLevel, equippedEnemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import type { EnemyWeapon, Weapon } from "../data/types.ts";
import { definitionSpeed, WEAPON_CATALOG, weaponAt } from "../data/weaponCatalog.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";

it("equips all six shared weapons while keeping the three enemy-only weapons at level one", () => {
  for (const weapon of [
    ...Object.keys(WEAPON_CATALOG),
    "chargedLance",
    "mineLayer",
    "ringBurst",
  ] as EnemyWeapon[]) {
    const profile = enemyFire({ level: 3, weapon });
    expect(profile.level).toBe(enemyOnly(weapon) ? 1 : 3);
    expect(equippedEnemyWeaponLevel(3, weapon)).toBe(profile.level);
    if (!enemyOnly(weapon)) {
      expect(profile.angles).toEqual(weaponAt(weapon, 3).anglesDegrees);
      expect(fireDamageRatio(profile)).toBe(weaponAt(weapon, 3).damageRatio);
    }
  }
});

it("uses the galaxy's level for an enemy saved without one", () => {
  for (const galaxy of GALAXY_NUMBERS) {
    const identity = { archetype: "fighter", id: "equipment:legacy" } as const;
    expect(enemyEquipmentDefinition(galaxy, identity)).toBe(
      enemyDefinition(galaxy, "fighter", identity.id, enemyWeaponLevel(galaxy)),
    );
    expect(enemyEquipmentDefinition(galaxy, identity).fire.level).toBe(enemyWeaponLevel(galaxy));
  }
});

it("isolates equipped levels while preserving active mounts and hulls", () => {
  for (const archetype of [
    "capital",
    "frigate",
    "platform",
    "fighter",
    "interceptor",
    "retaliator",
    "swarm",
  ] as const) {
    const identity = { archetype, id: `equipment:${archetype}` };
    const base = enemyEquipmentDefinition(6, { ...identity, weaponLevel: 1 });
    const upgraded = enemyEquipmentDefinition(6, { ...identity, weaponLevel: 3 });
    expect(base).toBe(enemyDefinition(6, archetype, identity.id, 1));
    expect(upgraded).toBe(enemyEquipmentDefinition(6, identity));
    expect(upgraded).not.toBe(base);
    expect(upgraded.hp).toBe(base.hp);
    // The weapon level leaves the galaxy's engine level alone.
    expect(upgraded.physics).toEqual(base.physics);
    expect(upgraded.physics).toEqual(enemyEnginePhysics(ROUTE_POSITION[6], archetype));
    const scaled = (fire: FireProfile, original: FireProfile) => {
      const ratio = (value: (level: 1 | 3) => number) =>
        enemyOnly(fire.weapon) ? 1 : value(3) / value(1);
      const weapon = fire.weapon as Weapon;
      expect(fire.interval).toBeCloseTo(
        original.interval * ratio((level) => weaponAt(weapon, level).intervalSeconds),
        12,
      );
      expect(fire.projectileSpeed).toBeCloseTo(
        original.projectileSpeed *
          ratio((level) =>
            weapon === "heavyMissile" ? 1 : definitionSpeed(weaponAt(weapon, level)) || 1,
          ),
        9,
      );
    };
    scaled(upgraded.fire, base.fire);
    expect(upgraded.hardpoints.map((part) => [part.id, part.kind, part.hp])).toEqual(
      base.hardpoints.map((part) => [part.id, part.kind, part.hp]),
    );
    for (const part of upgraded.hardpoints) {
      if (part.kind === "weapon") {
        expect(part.fire.level).toBe(enemyOnly(part.fire.weapon) ? 1 : 3);
        const original = base.hardpoints.find((entry) => entry.id === part.id)!;
        if (original.kind !== "weapon") {
          throw Error("expected weapon mount");
        }
        scaled(part.fire, original.fire);
      }
    }
  }
});
