import { weightedPick } from "@andornaut/game-kit/runtime/random";

import {
  type EconomyCatalog,
  unlockedWeapons,
  upgradeLevelCap,
  type UpgradeTrack,
  type UpgradeWeapon,
} from "../data/economy.ts";
import type { RoutePosition } from "../data/galaxies.ts";
import type { Weapon } from "../data/types.ts";
import { SHIP_TRACKS } from "./shop.ts";
import type { EconomyState } from "./types.ts";
import { addWeaponGrant, addWorldAmmo, UPGRADE_WEAPONS } from "./weapons.ts";

/** What one upgrade drop gives (gameplay/economy.md "Earning Stardust"). */
export type UpgradeGift =
  | { kind: "weapon"; weapon: UpgradeWeapon }
  | { kind: "weaponLevel"; level: number; weapon: Weapon }
  | { kind: "track"; level: number; track: UpgradeTrack }
  | { kind: "paint"; scheme: string }
  | { kind: "ammo"; weapon: UpgradeWeapon };

/** One of `entries` by weight, by `next` in [0, 1); every weight is positive. */
function weighted<T>(next: () => number, entries: readonly (readonly [T, number])[]): T {
  return weightedPick(
    next,
    entries.map(([item]) => item),
    entries.map(([, weight]) => weight),
  );
}

/**
 * The gift an upgrade drop gives in the galaxy at route `position` (gameplay/economy.md "Earning
 * Stardust", "Weapon unlocks"): a category by its weight (Weapons, Shield, Engine tuning, Tractor
 * beam, Radar), then an item within it, Weapons among Laser and the galaxy's unlocked weapons.
 * Weapons gives one weapon's next step by the weapon's weight: the weapon itself if Ada does not
 * own it, else its next level. A category or weapon with nothing left leaves the pool and the
 * rest keep their relative weights; with nothing left, one pack as an ammo pack pickup gives
 * (chooseAmmoPack), for any owned weapon whatever the galaxy, or null when none is eligible.
 */
export function chooseUpgrade(
  catalog: EconomyCatalog,
  economy: EconomyState,
  position: RoutePosition,
  next: () => number,
): UpgradeGift | null {
  const { categories, weapons } = catalog.upgradeDropWeights;
  const owned = (weapon: Weapon) => weapon === "laser" || economy.ownedWeapons.includes(weapon);
  // Only Laser and the weapons the galaxy unlocks drop, at their weights among themselves.
  const unlocked = unlockedWeapons(position);
  const cap = upgradeLevelCap(position);
  const steps = (["laser", ...unlocked] as const).filter(
    (weapon) =>
      !owned(weapon) ||
      economy.levels.weapons[weapon] <
        Math.min(cap, catalog.weaponUpgradePrices[weapon].length + 1),
  );
  const tracks = SHIP_TRACKS.filter(
    (track) => economy.levels[track] < Math.min(cap, catalog.trackPrices[track].length + 1),
  );
  const pool: (readonly [() => UpgradeGift, number])[] = [
    ...(steps.length
      ? [
          [
            () => {
              const weapon = weighted(
                next,
                steps.map((entry) => [entry, weapons[entry]] as const),
              );
              return weapon !== "laser" && !owned(weapon)
                ? ({ kind: "weapon", weapon } as const)
                : ({
                    kind: "weaponLevel",
                    level: economy.levels.weapons[weapon] + 1,
                    weapon,
                  } as const);
            },
            categories.weapons,
          ] as const,
        ]
      : []),
    ...tracks.map(
      (track) =>
        [
          () => ({ kind: "track", level: economy.levels[track] + 1, track }) as const,
          categories[track],
        ] as const,
    ),
  ];
  if (pool.length) {
    return weighted(next, pool)();
  }
  const weapon = chooseAmmoPack(catalog, economy.ownedWeapons, next);
  return weapon && { kind: "ammo", weapon };
}

/**
 * The weapon an ammo pack is for, chosen as Ada collects it (gameplay/economy.md "Earning
 * Stardust"): an owned weapon other than Laser, in any galaxy, by the ammo pack weights; null
 * while she owns none.
 */
export function chooseAmmoPack(
  catalog: EconomyCatalog,
  owned: readonly Weapon[],
  next: () => number,
): UpgradeWeapon | null {
  const weapons = UPGRADE_WEAPONS.filter((weapon) => owned.includes(weapon));
  return weapons.length
    ? weighted(
        next,
        weapons.map((weapon) => [weapon, catalog.ammo.dropWeights[weapon]] as const),
      )
    : null;
}

/**
 * Applies a world gift: starting ammo with a new weapon, a level, an owned paint or world ammo.
 * Returns the immediate ammo addition, or zero for gifts that add no ammo.
 */
export function applyUpgrade(
  catalog: EconomyCatalog,
  gift: UpgradeGift,
  economy: EconomyState,
): number {
  switch (gift.kind) {
    case "weapon":
      economy.ownedWeapons.push(gift.weapon);
      return addWeaponGrant(catalog, gift.weapon, economy.ammo);
    case "weaponLevel":
      economy.levels.weapons[gift.weapon] = gift.level;
      break;
    case "track":
      economy.levels[gift.track] = gift.level;
      break;
    case "paint":
      economy.paints.push(gift.scheme);
      break;
    case "ammo":
      return addWorldAmmo(catalog, gift.weapon, economy.ammo);
  }
  return 0;
}
