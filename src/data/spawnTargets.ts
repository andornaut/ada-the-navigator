import type { AsteroidSize } from "./asteroidCatalog.ts";
import type { EnemyArchetype } from "./enemyCatalog.ts";
import { ROUTE_POSITION } from "./galaxies.ts";
import type { GalaxyNumber } from "./types.ts";

/** Each ambient group kind's share of a galaxy's occupied encounter cells. */
export type EnemyGroupShares = Readonly<
  Record<
    Extract<
      EnemyArchetype,
      "capital" | "fighter" | "frigate" | "interceptor" | "retaliator" | "swarm"
    >,
    number
  >
>;

/** Chunks in the 3x3-chunk area every target counts over. */
export const SPAWN_AREA_CHUNKS = 9;
/** Ordinary slot-rock requests per open area, flat within each galaxy and indexed by galaxy ID. */
export const SLOT_ROCKS_PER_AREA: Readonly<Record<GalaxyNumber, number>> = {
  1: 40,
  2: 56,
  3: 44,
  4: 48,
  5: 52,
  6: 60,
};
/**
 * Ordinary slot rocks per chunk of open area at or above which every slot uses its size's most
 * compact silhouette (gameplay/rules.md "Spawn targets").
 */
export const SLOT_ROCK_COMPACT_FROM = 7;
/** Ordinary clumps use equal-weight count entries and size weights before placement. */
export const SLOT_ROCK_CLUMPS = {
  counts: [3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 8],
  gap: 30,
  kind: "rock-clump",
  radius: 350,
  scattered: 0.65,
  sizes: { huge: 0.02, large: 0.1, medium: 0.33, small: 0.55 },
  spill: "rock-spill",
} as const;
/**
 * Moving rocks (gameplay/rules.md "Space encounters and feedback"): the share of chosen rocks
 * that lead a cluster, how many placed rocks each leader pulls (equal weight, inclusive) and the
 * farthest a pulled rock's centre lies from the leader's; and each size's speed range in world units per second,
 * whose top is also that size's cap after a ricochet.
 */
export const MOVING_ROCKS: {
  readonly cluster: {
    readonly radius: number;
    readonly share: number;
    readonly size: readonly [number, number];
  };
  readonly speed: Readonly<Record<AsteroidSize, readonly [number, number]>>;
} = {
  cluster: { radius: 300, share: 0.5, size: [1, 3] },
  speed: { huge: [30, 60], large: [40, 90], medium: [50, 120], small: [60, 150] },
};
/** The share of placed ordinary rocks requested as movers, rising along the route. */
export function movingRockShare(galaxy: GalaxyNumber): number {
  return 0.5 + 0.025 * (ROUTE_POSITION[galaxy] - 1);
}
/** The fastest any rock launches or leaves a ricochet, in world units per second. */
export const MOVING_ROCK_TOP_SPEED = Math.max(
  ...Object.values(MOVING_ROCKS.speed).map(([, most]) => most),
);
/**
 * Each galaxy's enemy density factor: the share of encounter lattice cells that hold a group is
 * 0.75 times it (gameplay/ships.md "Ambient admission"). It scales enemy groups only; the
 * encounter rate, lattice pitch and minimum group distance do not change with it.
 */
export const ENEMY_DENSITY_FACTORS: Readonly<Record<GalaxyNumber, number>> = {
  1: 0.16,
  2: 0.2,
  3: 13 / 75,
  4: 14 / 75,
  5: 0.2,
  6: 0.2,
};
/** Share of encounter lattice cells that hold a group at a density factor of 1. */
export const LATTICE_OCCUPANCY = 0.75;
/** Feature densities blend linearly across this width centred on each region boundary. */
export const SPAWN_BLEND_WIDTH = 2000;

const shares = (
  swarm: number,
  fighter: number,
  interceptor: number,
  retaliator: number,
  frigate: number,
  capital: number,
): EnemyGroupShares => ({ capital, fighter, frigate, interceptor, retaliator, swarm });

/** Group shares by galaxy, the same in every region (gameplay/rules.md "Spawn targets"). */
export const ENEMY_GROUP_SHARES: Readonly<Record<GalaxyNumber, EnemyGroupShares>> = {
  1: shares(0.6, 0.4, 0, 0, 0, 0),
  2: shares(0.32, 0.36, 0.12, 0.07, 0.11, 0.02),
  3: shares(0.42, 0.4, 0, 0.09, 0.09, 0),
  4: shares(0.32, 0.32, 0.2, 0.06, 0.08, 0.02),
  5: shares(0.32, 0.34, 0.16, 0.07, 0.09, 0.02),
  6: shares(0.34, 0.34, 0.18, 0, 0.11, 0.03),
};

/**
 * A galaxy's group shares once its story is complete. A galaxy with no ambient capitals gains
 * them at Needle's share, and its other groups give up that much in proportion.
 */
export function clearedGroupShares(galaxy: GalaxyNumber): EnemyGroupShares {
  const own = ENEMY_GROUP_SHARES[galaxy];
  if (own.capital > 0) {
    return own;
  }
  const { capital } = ENEMY_GROUP_SHARES[4];
  const rest = 1 - capital;
  return {
    capital,
    fighter: own.fighter * rest,
    frigate: own.frigate * rest,
    interceptor: own.interceptor * rest,
    retaliator: own.retaliator * rest,
    swarm: own.swarm * rest,
  };
}

/**
 * Mean feature rocks per open 3x3-chunk area by galaxy and region (inner, middle, outer), from
 * gameplay/rules.md "Spawn targets".
 */
export const FEATURE_TARGETS: Readonly<Record<GalaxyNumber, readonly [number, number, number]>> = {
  1: [2.25, 2.4, 2.25],
  2: [2.1, 2.1, 1.95],
  3: [1.95, 1.8, 1.65],
  4: [1.95, 2.1, 2.1],
  5: [2.1, 2.25, 2.1],
  6: [2.1, 2.1, 1.95],
};
