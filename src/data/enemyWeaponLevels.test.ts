import { expect, it } from "vitest";

import { enemyWeaponLevel, equippedEnemyWeaponLevel, galaxyPair } from "./enemyWeaponLevels.ts";
import { GALAXY_ID, ROUTE, type RoutePosition } from "./galaxies.ts";

it("equips level 1, 2 or 3 by galaxy pair with no roll", () => {
  expect(
    Object.fromEntries(ROUTE.map((galaxy) => [GALAXY_ID[galaxy], enemyWeaponLevel(galaxy)])),
  ).toEqual({
    andromeda: 2,
    cartwheel: 3,
    needle: 2,
    phantom: 3,
    sunflower: 1,
    whirlpool: 1,
  });
  const positions: readonly RoutePosition[] = [1, 2, 3, 4, 5, 6];
  expect(positions.map(galaxyPair)).toEqual([1, 1, 2, 2, 3, 3]);
});

it("keeps Lance, Mine and Ring at level 1 at every galaxy level", () => {
  for (const level of [1, 2, 3] as const) {
    expect(equippedEnemyWeaponLevel(level, "laser")).toBe(level);
    for (const weapon of ["chargedLance", "mineLayer", "ringBurst"] as const) {
      expect(equippedEnemyWeaponLevel(level, weapon)).toBe(1);
    }
  }
});
