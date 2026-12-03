import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { EnemyWeapon, GalaxyNumber, WeaponLevel } from "./types.ts";
import { WEAPON_CATALOG } from "./weaponCatalog.ts";

/** Sunflower and Whirlpool, Needle and Andromeda, then Cartwheel and Phantom. */
export type GalaxyPair = 1 | 2 | 3;

/** Route positions per galaxy pair: each pair shares one weapon level and one fire-rate share. */
const GALAXIES_PER_PAIR = 2;

/** The galaxy pair a route position belongs to. */
export function galaxyPair(position: RoutePosition): GalaxyPair {
  return Math.ceil(position / GALAXIES_PER_PAIR) as GalaxyPair;
}

/** The shared weapons' level in each galaxy pair (gameplay/ships.md "Enemy weapons"). */
export const ENEMY_WEAPON_LEVEL = { 1: 1, 2: 2, 3: 3 } as const satisfies Record<
  GalaxyPair,
  WeaponLevel
>;

/** Every enemy's shared weapons fire at its galaxy pair's level, with no roll. */
export function enemyWeaponLevel(galaxy: GalaxyNumber): WeaponLevel {
  return ENEMY_WEAPON_LEVEL[galaxyPair(ROUTE_POSITION[galaxy])];
}

/** Shared enemy damage uses the equipped player weapon's damage. */
export const ENEMY_SHARED_WEAPON_TUNING = { damageMultiplier: 1 } as const;

/** The six shared weapons equip the galaxy's level; enemy-only weapons remain level one. */
export function equippedEnemyWeaponLevel(level: WeaponLevel, weapon: EnemyWeapon): WeaponLevel {
  return Object.hasOwn(WEAPON_CATALOG, weapon) ? level : 1;
}
