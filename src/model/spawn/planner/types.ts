import type { Random } from "@andornaut/game-kit/runtime/random";

import type { AsteroidSize, CrystalFlag } from "../../../data/asteroidCatalog.ts";
import type { Vec } from "../../../data/types.ts";
import type { PlacedCrystals } from "../../asteroids.ts";
import type { EnemyTarget } from "./enemyFormation.ts";

/**
 * What an exclusion zone keeps out: static rocks, the starting footprints of rocks chosen to
 * move, or enemy ships. A moving rock's path is not checked.
 */
export type SpawnCategory = "enemy" | "moving" | "rock";

/** A rock variant and its footprint radius, drawn by weight. */
export interface SpawnShape {
  readonly id: string;
  readonly radius: number;
  readonly size?: AsteroidSize;
  readonly weight: number;
}

/**
 * The clumped part of a rock target. A chunk scatters its own share and can hold one seeded
 * clump. Its count entries have equal weight. Its members keep a separate gap and can reach
 * into neighbouring chunks. Unplaced members keep their variant and spill under the slot rules.
 */
export interface ClumpTarget {
  readonly chance: number;
  readonly counts: readonly number[];
  readonly gap: number;
  /** The report and id kind of clump rocks. */
  readonly kind: string;
  readonly radius: number;
  readonly scattered: number;
  readonly sizes: Readonly<Record<AsteroidSize, number>>;
  /** The report and id kind of spilled clump rocks. */
  readonly spill: string;
  /**
   * Neighbouring chunks a spilled rock with no room in its own chunk tries, in its own seeded
   * order, before it is dropped.
   */
  readonly spillNeighbours: number;
}

/** Static rocks of one kind, as a mean count per chunk. */
export interface RockTarget {
  /** Absent, the whole request is scattered. */
  readonly clump?: ClumpTarget;
  readonly density: number;
  readonly kind: string;
  /** Use stratified requests and try seeded boundary positions before random positions. */
  readonly packing?: {
    /**
     * At or above this many requests per chunk of open area, every request uses the existing
     * compact silhouette of its size, including in a chunk that zones clip to fewer requests.
     */
    readonly compactFrom: number;
  };
  readonly shapes: readonly SpawnShape[];
  /** Candidate positions per rock before it is dropped. */
  readonly tries: number;
}

/**
 * Rocks a cluster leader pulls along its initial heading: a seeded `share` of chosen rocks lead, each
 * pulling from `size[0]` to `size[1]` (equal weight) of its chunk's nearest free source rocks
 * whose centres lie within `radius`, fewer when fewer qualify.
 */
export interface ClusterTarget {
  readonly radius: number;
  readonly share: number;
  readonly size: readonly [number, number];
}

/** A speed range in world units per second. */
export type SpeedRange = readonly [number, number];

/**
 * Moving rocks per chunk, chosen from that chunk's placed rocks of the `from` kinds. Every rock
 * that moves, leader or pulled, counts toward the density.
 */
export interface MovingTarget {
  /** Absent, every chosen rock moves alone. */
  readonly cluster?: ClusterTarget;
  readonly density: number;
  readonly from: readonly string[];
  /** When present, density is the share of actual placements of these source kinds. */
  readonly fromPlaced?: { readonly kinds: readonly string[] };
  readonly kind: string;
  /**
   * Speed range by rock size; a rock of a size without a range never moves. Each solo rock or
   * cluster draws one uniform heading and one uniform fraction once, which every rock of the
   * cluster maps across its own size's range.
   */
  readonly speed: Readonly<Partial<Record<AsteroidSize, SpeedRange>>>;
}

/** A band's local admission budget and distinct archetype limit, switched at its `from`. */
export interface BandAdmission {
  readonly archetypes: number;
  readonly cap: number;
}

/** Targets for chunks whose centres lie at least `from` from the galactic centre. */
export interface SpawnBand {
  readonly admission?: BandAdmission;
  readonly enemies: readonly EnemyTarget[];
  readonly from: number;
  readonly moving: readonly MovingTarget[];
  readonly rocks: readonly RockTarget[];
}

/** A planning pass: whole enemy groups, static rocks, or moving rocks chosen from placed rocks. */
export type SpawnPass = "enemies" | "moving" | "rocks";

/** Square lattice cells, the chance a cell holds a group and the least anchor distance. */
export interface EnemyLattice {
  readonly cell: number;
  readonly occupancy: number;
  readonly spacing: number;
}

/**
 * Admission for a whole enemy group, counted over its own members alone: they must fit the band's
 * budget and archetype limit and hold at most `maxCapitals` capitals, and a capital in the group
 * adds `allowance` to the budget. Escorts count toward neither the budget nor the archetype limit.
 * Groups elsewhere never count.
 */
export interface SpawnAdmission {
  readonly allowance: number;
  readonly capital: string;
  readonly maxCapitals: number;
}

export interface SpawnRules {
  /** Applies where both this and the chunk's band admission are present. */
  readonly admission?: SpawnAdmission;
  /** Ascending by `from`; the first starts at 0. */
  readonly bands: readonly SpawnBand[];
  /**
   * Width of the band centred on each band boundary across which target densities blend
   * linearly; other band values switch at the boundary. Absent, densities switch too.
   */
  readonly blend?: number;
  readonly chunkSize: number;
  /**
   * The ordinary crystal rule each static rock is flagged by under the world seed; moving rocks
   * keep their placed rock's flag. Absent, no rock is a crystal rock.
   */
  readonly crystals?: PlacedCrystals;
  /**
   * Half width of the open lanes along every chunk's edges and midlines: a static rock keeps its
   * radius plus this from each, so it sits inside one quadrant. Absent, rocks use the whole chunk.
   */
  readonly corridor?: number;
  /** Free space required between any two placed footprints. */
  readonly gap: number;
  /**
   * Every pass once, in planning order; earlier passes claim space first. Moving rocks follow
   * static rocks, since they are chosen from them.
   */
  readonly order: readonly SpawnPass[];
  /** World units an enemy group's later anchor tries may move from its seeded anchor. */
  readonly search: number;
  /**
   * Whether densities count per open area: each chunk's requests for a kind shrink by the share
   * of the chunk that zones applying to the kind cover.
   */
  readonly openArea?: boolean;
  /**
   * Enemy groups on a square lattice of `cell` world units: each cell rolls once, seeded by its
   * index, for a vacancy (occupied at `occupancy`), its group's kind (weighted by the band's
   * densities) and an anchor offset. Anchors stay `spacing / 2` inside their cell, so any two
   * keep `spacing` apart, and a blocked group retries only inside its own cell. Absent, each
   * kind rolls its group count per chunk at its density, with anchors anywhere in the chunk.
   */
  readonly lattice?: EnemyLattice;
  readonly worldSide?: number;
}

/** A disc, or a band of `halfWidth` either side of a polyline. */
export type ExclusionShape =
  | { readonly kind: "disc"; readonly radius: number; readonly x: number; readonly y: number }
  | { readonly halfWidth: number; readonly kind: "path"; readonly points: readonly Vec[] };

/** No footprint of an applicable category may touch the zone. */
export interface ExclusionZone {
  readonly applies: readonly SpawnCategory[];
  readonly rule: string;
  readonly shape: ExclusionShape;
}

export interface SpawnMotion {
  /** Whether the rock starts in a group of two or more sharing one launch heading. */
  readonly clustered: boolean;
  readonly kind: string;
  readonly velocity: Vec;
}

export interface SpawnPlacement extends Vec {
  /** An enemy's archetype. */
  readonly archetype?: string;
  readonly category: "enemy" | "rock";
  readonly chunk: string;
  /** A crystal rock's flag; absent for a plain rock and for an enemy. */
  readonly crystals?: CrystalFlag;
  /** The enemy group a member or escort belongs to. */
  readonly group?: string;
  readonly id: string;
  readonly kind: string;
  /** The member an escort is stationed on. */
  readonly leader?: string;
  readonly moving?: SpawnMotion;
  readonly radius: number;
  readonly shape?: string;
  readonly size?: AsteroidSize;
}

/** Rocks count one per rock; enemies count one per whole group, members and escorts included. */
export type SpawnUnit = "groups" | "rocks";

export interface KindReport {
  readonly delivered: number;
  readonly dropped: number;
  /** Dropped units by the rule that rejected their last try. */
  readonly drops: Readonly<Record<string, number>>;
  /** Rejected tries by rule, including tries of units later accepted. */
  readonly rejections: Readonly<Record<string, number>>;
  readonly requested: number;
  readonly unit: SpawnUnit;
}

export interface SpawnReport {
  readonly kinds: Readonly<Record<string, KindReport>>;
}

export interface SpawnPlan {
  readonly placements: readonly SpawnPlacement[];
  readonly report: SpawnReport;
}

/**
 * Seeds for the two kinds of draw: rocks and moving rocks follow the world's geography seed,
 * enemy groups the encounter identity.
 */
export interface SpawnSeeds {
  readonly encounter: number;
  readonly world: number;
}

/**
 * One encounter lattice cell's group, drawn afresh: `random` supplies the cell's draws in place
 * of its seeded stream, and `placed` footprints, such as the region's seeded rocks, block it.
 * Only that cell's enemies are planned.
 */
export interface LatticeDraw {
  readonly cell: Vec;
  /** Identity key used for the live group's member footprints. */
  readonly memberKey?: string;
  readonly placed: readonly SpawnPlacement[];
  readonly random: Random;
}

/** Report rule names the planner itself applies; exclusion zones add their own. */
export const SPAWN_RULE = {
  admission: "admission",
  capacity: "capacity",
  /** A clump rock leaves its clump's share of space beside a neighbouring clump's centre. */
  clump: "clump",
  corridor: "corridor",
  noSourceRock: "no-source-rock",
  overlap: "overlap",
} as const;

export interface Chunk {
  readonly band: SpawnBand;
  /** The chunk's cell before any wrap, which places it in the region. */
  readonly cell: Vec;
  /** Whether the report counts this chunk's spawns. */
  readonly counted: boolean;
  readonly key: string;
  readonly origin: Vec;
}
