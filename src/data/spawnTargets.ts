import type { AsteroidSize } from "./asteroidCatalog.ts";
import type { EnemyArchetype } from "./enemyCatalog.ts";
import type { GalaxyNumber } from "./types.ts";

/** Ambient enemy group targets per region; frigate and capital groups include escorts. */
export type EnemyGroupTargets = Readonly<
  Record<
    Extract<
      EnemyArchetype,
      "capital" | "fighter" | "frigate" | "interceptor" | "retaliator" | "swarm"
    >,
    number
  >
>;

/** One region's feature rock and enemy group targets. */
export interface RegionSpawnTargets {
  readonly enemies: EnemyGroupTargets;
  readonly features: number;
}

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
/**
 * Clumped ordinary slot rocks (gameplay/rules.md "Spawn targets"): the share of each chunk's
 * request that is scattered, the chance a chunk holds a clump, the clump's size as a multiple of
 * the chunk's full request (rounded down), the farthest a clump rock's centre lies from the
 * clump's seeded centre, the kind that names clump rocks and prefixes their ids, the kind of
 * clump rocks that found no room and spilled into a scattered layer, and how many neighbouring
 * chunks a spilled rock with no room in its own chunk tries.
 */
export const SLOT_ROCK_CLUMPS = {
  chance: 1 / 3,
  kind: "rock-clump",
  radius: 300,
  scale: 1.5,
  scattered: 0.5,
  spill: "rock-spill",
  spillNeighbours: 8,
} as const;
/**
 * Moving rocks (gameplay/rules.md "Space encounters and feedback"): the share of chosen rocks
 * that lead a cluster, how many placed rocks each leader pulls (equal weight, inclusive) and the
 * farthest a pulled rock's centre lies from the leader's; the share of placed ordinary rocks
 * requested as movers in every galaxy; and each size's speed range in world units per second,
 * whose top is also that size's cap after a ricochet.
 */
export const MOVING_ROCKS: {
  readonly cluster: {
    readonly radius: number;
    readonly share: number;
    readonly size: readonly [number, number];
  };
  readonly share: number;
  readonly speed: Readonly<Record<AsteroidSize, readonly [number, number]>>;
} = {
  cluster: { radius: 300, share: 0.5, size: [1, 3] },
  share: 0.3,
  speed: { huge: [20, 60], large: [30, 90], medium: [40, 120], small: [50, 150] },
};
/** The fastest any rock launches or leaves a ricochet, in world units per second. */
export const MOVING_ROCK_TOP_SPEED = Math.max(
  ...Object.values(MOVING_ROCKS.speed).map(([, most]) => most),
);
/**
 * Each galaxy's enemy density factor: the share of encounter lattice cells that hold a group is
 * 0.75 times it (gameplay/ships.md "Ambient admission"). It scales enemy densities only; the
 * encounter rate, lattice pitch and minimum group distance do not change with it.
 */
export const ENEMY_DENSITY_FACTORS: Readonly<Record<GalaxyNumber, number>> = {
  1: 0.2,
  2: 0.3,
  3: 0.2,
  4: 0.25,
  5: 0.25,
  6: 0.35,
};
/** Share of encounter lattice cells that hold a group at a density factor of 1. */
export const LATTICE_OCCUPANCY = 0.75;
/** Composition blends linearly across this width centred on each region boundary. */
export const SPAWN_BLEND_WIDTH = 2000;

const region = (
  features: number,
  [swarm, fighter, interceptor, retaliator, frigate, capital]: readonly [
    number,
    number,
    number,
    number,
    number,
    number,
  ],
): RegionSpawnTargets => ({
  enemies: { capital, fighter, frigate, interceptor, retaliator, swarm },
  features,
});

/**
 * Mean counts per open 3x3-chunk area by galaxy and region (inner, middle, outer), from
 * gameplay/rules.md "Spawn targets", in its column order. Enemy columns count groups.
 */
export const SPAWN_TARGETS: Readonly<
  Record<GalaxyNumber, readonly [RegionSpawnTargets, RegionSpawnTargets, RegionSpawnTargets]>
> = {
  // Sunflower
  1: [
    region(2.25, [0.08, 0.066, 0, 0, 0, 0]),
    region(2.4, [0.066, 0.058, 0, 0.022, 0, 0]),
    region(2.25, [0.058, 0.051, 0.014, 0.022, 0, 0]),
  ],
  // Cartwheel
  2: [
    region(2.1, [0.069, 0.111, 0.033, 0.028, 0.053, 0]),
    region(2.1, [0.069, 0.111, 0.033, 0.028, 0.053, 0]),
    region(1.95, [0.066, 0.106, 0.032, 0.027, 0.051, 0.012]),
  ],
  // Whirlpool
  3: [
    region(1.95, [0.044, 0.053, 0.026, 0.018, 0.019, 0]),
    region(1.8, [0.044, 0.053, 0.026, 0.018, 0.019, 0]),
    region(1.65, [0.044, 0.053, 0.026, 0.018, 0.019, 0]),
  ],
  // Needle
  4: [
    region(1.95, [0.044, 0.056, 0.056, 0.018, 0.028, 0]),
    region(2.1, [0.044, 0.056, 0.056, 0.018, 0.028, 0]),
    region(2.1, [0.043, 0.053, 0.053, 0.017, 0.028, 0.006]),
  ],
  // Andromeda
  5: [
    region(2.1, [0.049, 0.073, 0.037, 0.025, 0.035, 0]),
    region(2.25, [0.049, 0.073, 0.037, 0.025, 0.035, 0]),
    region(2.1, [0.047, 0.071, 0.035, 0.024, 0.034, 0.007]),
  ],
  // Phantom
  6: [
    region(2.1, [0.083, 0.115, 0.069, 0, 0.067, 0]),
    region(2.1, [0.083, 0.115, 0.069, 0, 0.067, 0]),
    region(1.95, [0.079, 0.109, 0.065, 0, 0.063, 0.017]),
  ],
};
