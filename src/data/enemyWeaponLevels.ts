import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { GalaxyNumber, WeaponLevel } from "./types.ts";

/** Sunflower and Whirlpool, Needle and Andromeda, then Cartwheel and Phantom. */
export type GalaxyPair = 1 | 2 | 3;

/** Route positions per galaxy pair: each pair shares one weapon level. */
const GALAXIES_PER_PAIR = 2;

/** The galaxy pair a route position belongs to. */
export function galaxyPair(position: RoutePosition): GalaxyPair {
  return Math.ceil(position / GALAXIES_PER_PAIR) as GalaxyPair;
}

/** Every enemy weapon's level in each galaxy pair (gameplay/ships.md "Enemy weapons"). */
const ENEMY_WEAPON_LEVEL = { 1: 1, 2: 2, 3: 3 } as const satisfies Record<GalaxyPair, WeaponLevel>;

/** Every enemy's weapons fire at its galaxy pair's level, with no roll. */
export function enemyWeaponLevel(galaxy: GalaxyNumber): WeaponLevel {
  return ENEMY_WEAPON_LEVEL[galaxyPair(ROUTE_POSITION[galaxy])];
}
