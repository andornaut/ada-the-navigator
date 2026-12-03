import {
  chanceRound,
  type Random,
  randomInt,
  randomStream,
  shuffled,
  weightedPick,
} from "@andornaut/game-kit/runtime/random";

import type { AsteroidSize, CrystalFlag } from "../../../data/asteroidCatalog.ts";
import { type PlacedCrystals, placedRockCrystals } from "../../asteroids.ts";
import type { Vec } from "../../types.ts";
import {
  nearestImage,
  periodicWorldGrid,
  worldCell,
  worldCellKey,
  type WorldGrid,
  wrappedDelta,
} from "../../world/index.ts";

/**
 * What an exclusion zone keeps out: static rocks, rocks chosen to move, enemy ships, or the
 * straight paths moving rocks travel.
 */
export type SpawnCategory = "enemy" | "moving" | "path" | "rock";

/** A rock variant and its footprint radius, drawn by weight. */
export interface SpawnShape {
  readonly id: string;
  readonly radius: number;
  readonly size?: AsteroidSize;
  readonly weight: number;
}

/**
 * The clumped part of a rock target. A chunk places `scattered` of its request under the usual
 * slot rules; with a seeded `chance` it also holds one clump of `scale` times its full request,
 * rounded down, whose rock centres lie within `radius` of a seeded centre in the chunk. Clump
 * rocks keep the gap and use the target's size weights but not the quadrant lanes, so a clump
 * can reach into neighbouring chunks. A clump rock with no clear position spills into the
 * chunk's scattered layer under the slot rules.
 */
export interface ClumpTarget {
  readonly chance: number;
  /** The report and id kind of clump rocks. */
  readonly kind: string;
  readonly radius: number;
  readonly scale: number;
  readonly scattered: number;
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
   * Seconds of straight travel checked against zones that apply to paths; a velocity whose path
   * touches one is redrawn, up to `tries` velocities. Absent, paths are not checked.
   */
  readonly path?: number;
  /**
   * Speed range by rock size; a rock of a size without a range never moves. Each launch draws
   * one uniform heading and one uniform fraction, which every rock of the cluster maps across
   * its own size's range.
   */
  readonly speed: Readonly<Partial<Record<AsteroidSize, SpeedRange>>>;
  /** Velocities drawn per chosen rock before it and its cluster stay still. */
  readonly tries: number;
}

/** Escorts stationed on a ring around each leader of an enemy group. */
export interface EscortTarget {
  /** The escorts' archetype, for the local admission limits. */
  readonly archetype: string;
  readonly kind: string;
  readonly perLeader: number;
  readonly radius: number;
  /**
   * Distance from the leader's centre to each escort's, widened so each escort keeps the gap from
   * its leader and its neighbours on the ring.
   */
  readonly ring: number;
}

/** Some groups gather beside the nearest region site of a named kind, such as an ore field. */
export interface GatherTarget {
  /** Distance from the site's centre to the group's anchor, at a seeded angle. */
  readonly distance: number;
  /** Farthest a site may lie from the group's seeded anchor. */
  readonly reach: number;
  /** Chance that a group with a site in reach gathers there. */
  readonly share: number;
  readonly site: string;
}

/** Enemy groups of one archetype, as a mean group count per chunk. */
export interface EnemyTarget {
  readonly density: number;
  readonly escorts?: EscortTarget;
  readonly gather?: GatherTarget;
  /** Inclusive member count range of one group. */
  readonly groupSize: readonly [number, number];
  /** The archetype, which also names the target. */
  readonly kind: string;
  /**
   * A member's footprint radius by the chunk key its group is planned in and its index on the
   * line, at most `radius`. Absent, every member takes `radius`.
   */
  readonly memberRadius?: (chunk: string, member: number) => number;
  /** The largest member footprint radius, which bounds every group's reach. */
  readonly radius: number;
  /** Distance between neighbouring members on the group's line, widened to two hulls plus the gap. */
  readonly spacing: number;
  /**
   * Smallest member count a group may shrink to so it fits the local admission budget. Absent, a
   * group keeps its drawn size.
   */
  readonly smallest?: number;
  /**
   * Anchors per group before it is dropped. Without a lattice, later anchors spread out to
   * `search` over the tries.
   */
  readonly tries: number;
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
 * Admission for a whole enemy group, counted over its own members and escorts alone: they must
 * fit the band's budget and archetype limit and hold at most `maxCapitals` capitals, and a
 * capital in the group adds `allowance` to the budget. Groups elsewhere never count.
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

/** A rectangle of chunks from `cell`, the exclusion zones that apply in it and named sites. */
export interface SpawnRegion {
  readonly cell: Vec;
  readonly columns: number;
  readonly exclusions: readonly ExclusionZone[];
  readonly rows: number;
  /**
   * The chunks the report counts; the others are planned so that counted spawns meet their
   * neighbours as they would in flight. Absent, every chunk counts.
   */
  readonly report?: {
    readonly cell: Vec;
    readonly columns: number;
    /** The passes planned in the other chunks. Absent, every pass. */
    readonly neighbours?: readonly SpawnPass[];
    readonly rows: number;
  };
  /**
   * Rock layers kept from earlier regions planned with the same rules and seeds, reused where
   * the zones and enemy footprints they depend on are unchanged.
   */
  readonly memo?: SpawnMemo;
  /**
   * Zones that remove the report's chunks' rocks where they touch, after planning, and keep its
   * moving rocks out, such as a clearance that moves. No other chunk's plan depends on them.
   */
  readonly reportExclusions?: readonly ExclusionZone[];
  /** Points enemy groups may gather beside, by site kind. */
  readonly sites?: Readonly<Record<string, readonly Vec[]>>;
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

/** Spacings computed to exactly two radii plus the gap still clear it in floating point. */
const EPSILON = 1e-9;

interface Footprint extends Vec {
  readonly radius: number;
}

/** Entries a spatial index scans in turn before it looks them up by bucket. */
const LINEAR_ENTRIES = 64;

/** Whether two footprints come within the gap of each other. */
function touches(gap: number, other: Footprint, at: Footprint): boolean {
  const reach = other.radius + at.radius + gap - EPSILON;
  const dx = other.x - at.x;
  const dy = other.y - at.y;
  return Math.abs(dx) < reach && Math.abs(dy) < reach && Math.hypot(dx, dy) < reach;
}

/**
 * Placed footprints for gap checks: scanned in insertion order while few, and bucketed by square
 * cells once many, so a check meets nearby entries only.
 */
class SpatialIndex {
  private readonly buckets = new Map<number, Footprint[]>();
  private readonly entries: Footprint[] = [];
  private largest = 0;
  private readonly size: number;

  constructor(size: number) {
    this.size = size;
  }

  add(entry: Footprint): void {
    this.entries.push(entry);
    const key = this.key(Math.floor(entry.x / this.size), Math.floor(entry.y / this.size));
    const bucket = this.buckets.get(key);
    if (bucket) {
      bucket.push(entry);
    } else {
      this.buckets.set(key, [entry]);
    }
    this.largest = Math.max(this.largest, entry.radius);
  }

  /** The state `rollback` restores: the largest radius added so far. */
  checkpoint(): number {
    return this.largest;
  }

  /**
   * Removes the most recently added entries, newest first, and restores the checkpoint taken
   * before them, so later lookups match an index that never held them.
   */
  rollback(entries: readonly Footprint[], checkpoint: number): void {
    this.largest = checkpoint;
    for (const entry of [...entries].reverse()) {
      const bucket = this.buckets.get(
        this.key(Math.floor(entry.x / this.size), Math.floor(entry.y / this.size)),
      );
      if (bucket?.at(-1) !== entry || this.entries.at(-1) !== entry) {
        throw new Error("Only the latest spatial index entries can be removed");
      }
      bucket.pop();
      this.entries.pop();
    }
  }

  /** A bucket's numeric key, exact for cell indices within 2^20 of zero. */
  private key(x: number, y: number): number {
    return (x + 0x100000) * 0x200000 + (y + 0x100000);
  }

  /** Every entry that comes within the gap of `at`. */
  within(gap: number, at: Footprint): Footprint[] {
    if (this.entries.length <= LINEAR_ENTRIES) {
      return this.entries.filter((other) => touches(gap, other, at));
    }
    const reach = at.radius + gap + this.largest;
    const found: Footprint[] = [];
    for (let x = Math.floor((at.x - reach) / this.size); x <= (at.x + reach) / this.size; x++) {
      for (let y = Math.floor((at.y - reach) / this.size); y <= (at.y + reach) / this.size; y++) {
        for (const other of this.buckets.get(this.key(x, y)) ?? []) {
          if (touches(gap, other, at)) {
            found.push(other);
          }
        }
      }
    }
    return found;
  }

  overlap(gap: number, at: Footprint): Footprint | undefined {
    if (this.entries.length <= LINEAR_ENTRIES) {
      return this.entries.find((other) => touches(gap, other, at));
    }
    const reach = at.radius + gap + this.largest;
    const [x0, x1] = [
      Math.floor((at.x - reach) / this.size),
      Math.floor((at.x + reach) / this.size),
    ];
    const [y0, y1] = [
      Math.floor((at.y - reach) / this.size),
      Math.floor((at.y + reach) / this.size),
    ];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (const other of this.buckets.get(this.key(x, y)) ?? []) {
          if (touches(gap, other, at)) {
            return other;
          }
        }
      }
    }
    return undefined;
  }
}

class Tally {
  private readonly kinds = new Map<
    string,
    {
      delivered: number;
      drops: Record<string, number>;
      rejections: Record<string, number>;
      requested: number;
      unit: SpawnUnit;
    }
  >();

  private of(kind: string) {
    let entry = this.kinds.get(kind);
    if (!entry) {
      entry = { delivered: 0, drops: {}, rejections: {}, requested: 0, unit: "rocks" };
      this.kinds.set(kind, entry);
    }
    return entry;
  }

  request(kind: string, count: number, unit: SpawnUnit = "rocks"): void {
    const entry = this.of(kind);
    entry.requested += count;
    entry.unit = unit;
  }

  deliver(kind: string): void {
    this.of(kind).delivered++;
  }

  reject(kind: string, rule: string): void {
    const { rejections } = this.of(kind);
    rejections[rule] = (rejections[rule] ?? 0) + 1;
  }

  drop(kind: string, rule: string, count = 1): void {
    const { drops } = this.of(kind);
    drops[rule] = (drops[rule] ?? 0) + count;
  }

  report(): SpawnReport {
    return {
      kinds: Object.fromEntries(
        [...this.kinds].map(([kind, entry]) => [
          kind,
          {
            ...entry,
            dropped: Object.values(entry.drops).reduce((sum, count) => sum + count, 0),
          },
        ]),
      ),
    };
  }
}

/** One kind's scattered or feature rocks in a chunk. */
interface Arranged {
  readonly count: number;
  readonly drops: readonly string[];
  readonly placed: readonly SpawnPlacement[];
  readonly rejected: readonly string[];
}

/** A chunk's clump: its rocks, and the rocks without room, which spill. */
interface PlannedClump {
  readonly clump: ClumpTarget;
  readonly count: number;
  readonly dropped: readonly {
    readonly rule: string;
    readonly shape: SpawnShape;
    readonly spawn: number;
  }[];
  readonly placed: readonly SpawnPlacement[];
  readonly rejected: readonly string[];
  readonly target: RockTarget;
}

/** A chunk's memoized rock layers, in coordinates relative to its origin. */
interface MemoRecord {
  base?: {
    readonly leftovers: readonly { readonly shape: SpawnShape; readonly spawn: number }[];
    readonly placed: readonly SpawnPlacement[];
    readonly rejected: readonly string[];
  };
  /** The chunk's canonical cell. */
  readonly cell: Vec;
  clump?: { readonly value: PlannedClump | undefined };
  /** The enemy footprints the chunk's own rocks meet. */
  env: string;
  /** Where spilled rocks would fit in the chunk, by source chunk key and spawn. */
  readonly fits: Map<string, Vec | undefined>;
  /** Where the chunk's spilled rocks land, by spawn: an offset to a neighbour and a position. */
  readonly landings: Map<number, { readonly at: Vec; readonly offset: Vec } | undefined>;
  statics?: ReadonlyMap<string, Arranged>;
}

/** Chebyshev distance in cells, the short way round a periodic world. */
function cellDistance(periodCells: number | undefined, a: Vec, b: Vec): number {
  const along = (d: number) =>
    periodCells === undefined
      ? Math.abs(d)
      : Math.min(Math.abs(d) % periodCells, periodCells - (Math.abs(d) % periodCells));
  return Math.max(along(a.x - b.x), along(a.y - b.y));
}

/**
 * Rock layers kept between regions planned with the same rules and seeds, by canonical chunk.
 * Each layer depends on the zones and enemy footprints of the chunks within its reach alone, so
 * a region reuses a layer while those stay the same and plans the rest again; the result equals
 * planning without it.
 */
export class SpawnMemo {
  private key?: {
    readonly encounter: number;
    readonly periodCells: number | undefined;
    readonly rules: SpawnRules;
    readonly world: number;
  };
  private readonly records = new Map<string, MemoRecord>();
  /** The last region's zones that apply to rocks, by signature. */
  private zones: ReadonlyMap<string, ExclusionZone> | undefined;

  /** The chunks it holds. */
  get size(): number {
    return this.records.size;
  }

  /** Forgets every chunk farther than `radius` cells from `cell`. */
  retain(cell: Vec, radius: number): void {
    for (const [key, record] of this.records) {
      if (cellDistance(this.key?.periodCells, record.cell, cell) > radius) {
        this.records.delete(key);
      }
    }
  }

  /** The records for these rules and seeds, emptied when they differ from the last region's. */
  recordsFor(
    rules: SpawnRules,
    seeds: SpawnSeeds,
    periodCells: number | undefined,
  ): Map<string, MemoRecord> {
    const key = this.key;
    if (
      key?.rules !== rules ||
      key.world !== seeds.world ||
      key.encounter !== seeds.encounter ||
      key.periodCells !== periodCells
    ) {
      this.records.clear();
      this.zones = undefined;
      this.key = { encounter: seeds.encounter, periodCells, rules, world: seeds.world };
    }
    return this.records;
  }

  /** Stores a region's rock zones and returns the last region's. */
  exchangeZones(
    zones: ReadonlyMap<string, ExclusionZone> | undefined,
  ): ReadonlyMap<string, ExclusionZone> | undefined {
    const last = this.zones;
    this.zones = zones;
    return last;
  }
}

interface Chunk {
  readonly band: SpawnBand;
  /** The chunk's cell before any wrap, which places it in the region. */
  readonly cell: Vec;
  /** Whether the report counts this chunk's spawns. */
  readonly counted: boolean;
  readonly key: string;
  readonly origin: Vec;
}

function validate(rules: SpawnRules, region: SpawnRegion): void {
  const counts = [region.columns, region.rows, region.cell.x, region.cell.y];
  const tries = rules.bands.flatMap((band) =>
    [...band.enemies, ...band.moving, ...band.rocks].map((target) => target.tries),
  );
  const unit = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;
  const clumps = rules.bands.map((band) => band.rocks.filter((target) => target.clump));
  if (
    clumps.some(
      (targets) =>
        targets.length > 1 ||
        targets.some(
          ({ clump }) =>
            !unit(clump!.chance) ||
            !unit(clump!.scattered) ||
            !(
              Number.isSafeInteger(clump!.spillNeighbours) &&
              clump!.spillNeighbours >= 0 &&
              clump!.spillNeighbours <= 8
            ) ||
            !(Number.isFinite(clump!.radius) && clump!.radius >= 0) ||
            !(Number.isFinite(clump!.scale) && clump!.scale >= 0),
        ),
    ) ||
    rules.bands.some((band) =>
      band.moving.some((target) =>
        Object.values(target.speed).some(
          ([least, most]) => !(Number.isFinite(most) && least >= 0 && least <= most),
        ),
      ),
    ) ||
    !counts.every(Number.isSafeInteger) ||
    !tries.every((count) => Number.isSafeInteger(count) && count >= 1) ||
    region.columns < 0 ||
    region.rows < 0 ||
    ![rules.gap, rules.search, rules.corridor ?? 0, rules.blend ?? 0].every(
      (value) => Number.isFinite(value) && value >= 0,
    ) ||
    (rules.lattice !== undefined &&
      !(
        rules.lattice.cell > 0 &&
        rules.lattice.spacing >= 0 &&
        rules.lattice.spacing <= rules.lattice.cell &&
        rules.lattice.occupancy >= 0 &&
        rules.lattice.occupancy <= 1
      )) ||
    !rules.bands.length ||
    rules.bands[0]!.from !== 0 ||
    rules.bands.some((band, index) => index > 0 && band.from <= rules.bands[index - 1]!.from) ||
    rules.order.length !== 3 ||
    !(["enemies", "moving", "rocks"] as const).every((pass) => rules.order.includes(pass)) ||
    rules.order.indexOf("moving") < rules.order.indexOf("rocks")
  ) {
    throw new RangeError("Invalid spawn rules or region");
  }
}

function distanceTo(rules: SpawnRules, a: Vec, b: Vec): Vec {
  return rules.worldSide === undefined
    ? { x: b.x - a.x, y: b.y - a.y }
    : wrappedDelta(rules.worldSide, a, b);
}

/** Distance from a point to a segment. */
function pointSegment(point: Vec, a: Vec, b: Vec): number {
  const along = { x: b.x - a.x, y: b.y - a.y };
  const length = along.x * along.x + along.y * along.y;
  const t =
    length > 0
      ? Math.max(0, Math.min(1, ((point.x - a.x) * along.x + (point.y - a.y) * along.y) / length))
      : 0;
  return Math.hypot(point.x - a.x - t * along.x, point.y - a.y - t * along.y);
}

/** Distance between two segments: zero where they cross, else the nearest endpoint distance. */
function segmentDistance(a: Vec, b: Vec, c: Vec, d: Vec): number {
  const side = (p: Vec, q: Vec, r: Vec) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) {
    return 0;
  }
  return Math.min(
    pointSegment(a, c, d),
    pointSegment(b, c, d),
    pointSegment(c, a, b),
    pointSegment(d, a, b),
  );
}

interface Bounds {
  readonly maxX: number;
  readonly maxY: number;
  readonly minX: number;
  readonly minY: number;
}

const pathBounds = new WeakMap<readonly Vec[], Bounds>();

/** The bounding box of a path zone's points, computed once per point list. */
function boundsOf(points: readonly Vec[]): Bounds {
  let bounds = pathBounds.get(points);
  if (!bounds) {
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    bounds = {
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
      minX: Math.min(...xs),
      minY: Math.min(...ys),
    };
    pathBounds.set(points, bounds);
  }
  return bounds;
}

/**
 * Distance from the segment `from` to `to` (a point when absent) to a zone's edge, negative
 * inside. Callers only compare it with `within`, so for a path zone whose bounding box already
 * lies at least `within` beyond its half width, the box's distance stands in for the exact one.
 */
function zoneGap(
  rules: SpawnRules,
  within: number,
  shape: ExclusionShape,
  from: Vec,
  to: Vec = from,
): number {
  const along = { x: to.x - from.x, y: to.y - from.y };
  if (shape.kind === "disc") {
    const delta = distanceTo(rules, shape, from);
    const start = { x: shape.x + delta.x, y: shape.y + delta.y };
    return (
      pointSegment(shape, start, { x: start.x + along.x, y: start.y + along.y }) - shape.radius
    );
  }
  const first = shape.points[0];
  if (!first) {
    return Infinity;
  }
  const start =
    rules.worldSide === undefined ? from : nearestImage(rules.worldSide, first, from).point;
  const finish = { x: start.x + along.x, y: start.y + along.y };
  const box = boundsOf(shape.points);
  const outside = (low: number, high: number, a: number, b: number) =>
    Math.max(0, low - Math.max(a, b), Math.min(a, b) - high);
  // The segment's box gap to the points' box never exceeds its distance to any of their segments.
  const floor =
    Math.hypot(
      outside(box.minX, box.maxX, start.x, finish.x),
      outside(box.minY, box.maxY, start.y, finish.y),
    ) - shape.halfWidth;
  if (floor - EPSILON >= within) {
    return floor;
  }
  let nearest = Infinity;
  for (let index = 1; index < shape.points.length; index++) {
    const a = shape.points[index - 1]!;
    const b = shape.points[index]!;
    // A segment whose box lies no nearer than the nearest segment so far cannot be nearer.
    if (
      outside(Math.min(a.x, b.x), Math.max(a.x, b.x), start.x, finish.x) >= nearest ||
      outside(Math.min(a.y, b.y), Math.max(a.y, b.y), start.y, finish.y) >= nearest
    ) {
      continue;
    }
    nearest = Math.min(nearest, segmentDistance(start, finish, a, b));
  }
  return nearest - shape.halfWidth;
}

/** Sample points per chunk side when measuring the share of a chunk that zones cover. */
const OPEN_SAMPLES = 8;

/**
 * The share of a chunk outside every zone that applies to a category, sampled on an even grid of
 * point centres; zones that cannot reach the chunk are skipped.
 */
function openShare(
  rules: SpawnRules,
  exclusions: readonly ExclusionZone[],
  category: SpawnCategory,
  size: number,
  origin: Vec,
): number {
  const centre = { x: origin.x + size / 2, y: origin.y + size / 2 };
  const zones = exclusions.filter(
    (zone) =>
      zone.applies.includes(category) &&
      zoneGap(rules, (size / 2) * Math.SQRT2, zone.shape, centre) < (size / 2) * Math.SQRT2,
  );
  if (!zones.length) {
    return 1;
  }
  let open = 0;
  for (let column = 0; column < OPEN_SAMPLES; column++) {
    for (let row = 0; row < OPEN_SAMPLES; row++) {
      const point = {
        x: origin.x + ((column + 0.5) * size) / OPEN_SAMPLES,
        y: origin.y + ((row + 0.5) * size) / OPEN_SAMPLES,
      };
      if (zones.every((zone) => zoneGap(rules, 0, zone.shape, point) >= 0)) {
        open++;
      }
    }
  }
  return open / OPEN_SAMPLES ** 2;
}

/** The rule of the first applicable zone the footprint touches. */
function excludedBy(
  rules: SpawnRules,
  zones: readonly ExclusionZone[],
  category: SpawnCategory,
  at: Footprint,
): string | undefined {
  return zones.find(
    (zone) =>
      zone.applies.includes(category) && zoneGap(rules, at.radius, zone.shape, at) < at.radius,
  )?.rule;
}

/**
 * Each kind's density mixed linearly from `lower` to `upper`; the kind's other values come from
 * the active band, or from whichever band lists it.
 */
function blendTargets<T extends { readonly density: number; readonly kind: string }>(
  lower: readonly T[],
  upper: readonly T[],
  active: readonly T[],
  mix: number,
): T[] {
  const kinds = [...new Set([...lower, ...upper].map((target) => target.kind))];
  return kinds.flatMap((kind) => {
    const from = lower.find((target) => target.kind === kind);
    const to = upper.find((target) => target.kind === kind);
    const density = (from?.density ?? 0) * (1 - mix) + (to?.density ?? 0) * mix;
    const entry = active.find((target) => target.kind === kind) ?? from ?? to!;
    return density > 0 ? [{ ...entry, density }] : [];
  });
}

/** The band at a point, with densities blended within half the blend width of a boundary. */
export function spawnBandAt(rules: SpawnRules, centre: Vec): SpawnBand {
  const delta = distanceTo(rules, { x: 0, y: 0 }, centre);
  const distance = Math.hypot(delta.x, delta.y);
  const active = rules.bands.findLast((band) => distance >= band.from) ?? rules.bands[0]!;
  const half = (rules.blend ?? 0) / 2;
  if (!(half > 0)) {
    return active;
  }
  for (let index = 1; index < rules.bands.length; index++) {
    const lower = rules.bands[index - 1]!;
    const upper = rules.bands[index]!;
    if (distance <= upper.from - half || distance >= upper.from + half) {
      continue;
    }
    const mix = (distance - (upper.from - half)) / (2 * half);
    return {
      ...active,
      enemies: blendTargets(lower.enemies, upper.enemies, active.enemies, mix),
      moving: blendTargets(lower.moving, upper.moving, active.moving, mix),
      rocks: blendTargets(lower.rocks, upper.rocks, active.rocks, mix),
    };
  }
  return active;
}

function chunks(rules: SpawnRules, grid: WorldGrid, region: SpawnRegion): Chunk[] {
  const list: Chunk[] = [];
  for (let column = 0; column < region.columns; column++) {
    for (let row = 0; row < region.rows; row++) {
      const cell = { x: region.cell.x + column, y: region.cell.y + row };
      const origin = { x: cell.x * grid.pitch + grid.phase, y: cell.y * grid.pitch + grid.phase };
      const centre = { x: origin.x + grid.pitch / 2, y: origin.y + grid.pitch / 2 };
      const report = region.report;
      const counted =
        !report ||
        (cell.x >= report.cell.x &&
          cell.x < report.cell.x + report.columns &&
          cell.y >= report.cell.y &&
          cell.y < report.cell.y + report.rows);
      list.push({
        band: spawnBandAt(rules, centre),
        cell,
        counted,
        key: worldCellKey(grid, cell),
        origin,
      });
    }
  }
  return list;
}

/** Kind names in first-seen band order, so every chunk plans each kind in the same pass. */
function kindsOf<T extends { readonly kind: string }>(
  rules: SpawnRules,
  list: (band: SpawnBand) => readonly T[],
): string[] {
  return [...new Set(rules.bands.flatMap((band) => list(band).map((target) => target.kind)))];
}

function disc(next: Random, centre: Vec, radius: number): Vec {
  const angle = next() * 2 * Math.PI;
  const distance = radius * Math.sqrt(next());
  return { x: centre.x + Math.cos(angle) * distance, y: centre.y + Math.sin(angle) * distance };
}

/** A launch draw's velocity for a rock whose size has `range`. */
function launchVelocity(heading: number, fraction: number, range: SpeedRange): Vec {
  const magnitude = range[0] + fraction * (range[1] - range[0]);
  return { x: Math.cos(heading) * magnitude, y: Math.sin(heading) * magnitude };
}

/**
 * The shape a drawn slot shape takes: its size's most compact variant at or above the target's
 * `compactFrom` density, else itself.
 */
function slotVariant(target: RockTarget): (shape: SpawnShape) => SpawnShape {
  const packing = target.packing;
  if (!packing || target.density < packing.compactFrom) {
    return (shape) => shape;
  }
  const compact = new Map<AsteroidSize, SpawnShape>();
  for (const variant of target.shapes) {
    if (variant.size && variant.radius < (compact.get(variant.size)?.radius ?? Infinity)) {
      compact.set(variant.size, variant);
    }
  }
  return (shape) => (shape.size ? (compact.get(shape.size) ?? shape) : shape);
}

/**
 * Whether a chunk holds a clump, and its centre as an offset from the chunk's origin, from the
 * world seed and the chunk's key alone.
 */
function clumpCentre(
  world: number,
  size: number,
  clump: ClumpTarget,
  key: string,
): Vec | undefined {
  const seeded = randomStream(world, `spawn:${clump.kind}:${key}:clump`);
  const holds = seeded() < clump.chance;
  const centre = { x: seeded() * size, y: seeded() * size };
  return holds ? centre : undefined;
}

/**
 * Chunks around a chunk whose scattered and feature rocks its own rocks can depend on: it
 * receives spills from its neighbours, which test their own neighbours for room, and each of
 * those places around the clumps that can reach it, which place around the rocks of the chunks
 * they can reach.
 */
export function clumpDepth(rules: SpawnRules): number {
  const rounds = Math.max(
    0,
    ...rules.bands.flatMap((band) =>
      band.rocks.flatMap((target) => (target.clump ? [target.clump.spillNeighbours] : [])),
    ),
  );
  const ring = clumpRing(rules);
  return ring ? (rounds ? 2 : 0) + 2 * ring : 0;
}

/** The largest footprint radius any rock target places. */
function largestRock(rules: SpawnRules): number {
  return Math.max(
    0,
    ...rules.bands.flatMap((band) =>
      band.rocks.flatMap((target) => target.shapes.map((shape) => shape.radius)),
    ),
  );
}

/** The farthest a clump rock's footprint reaches beyond its own chunk. */
export function clumpOverhang(rules: SpawnRules): number {
  return Math.max(
    0,
    ...rules.bands.flatMap((band) =>
      band.rocks.flatMap((target) =>
        target.clump
          ? [target.clump.radius + Math.max(0, ...target.shapes.map((shape) => shape.radius))]
          : [],
      ),
    ),
  );
}

/**
 * Chunks on each side of a clump's own chunk whose scattered and feature rocks it places around,
 * and whose clump centres share its space: two clump rocks' footprints, each within the clump
 * overhang of its own chunk, with the gap between them.
 */
export function clumpRing(rules: SpawnRules): number {
  const overhang = clumpOverhang(rules);
  return overhang > 0 ? Math.ceil((2 * overhang + rules.gap) / rules.chunkSize) : 0;
}

/**
 * How far a point lies inside its clump's share of space beside a neighbouring clump's centre:
 * its distance from their perpendicular bisector, toward its own centre. Two rocks whose
 * footprints plus half the gap stay inside their own shares keep the gap from each other.
 */
function shareDepth(centre: Vec, rival: Vec, point: Vec): number {
  const across = { x: rival.x - centre.x, y: rival.y - centre.y };
  const length = Math.hypot(across.x, across.y);
  return length / 2 - ((point.x - centre.x) * across.x + (point.y - centre.y) * across.y) / length;
}

/**
 * Plans one region's asteroids and enemies from a seed, pass by pass in `rules.order`: whole
 * enemy groups, static rocks, and moving rocks chosen from the placed static rocks, all sharing
 * one spatial index. A rock, or every member and
 * escort of a group, is accepted only where each footprint plus `gap` is clear of every placed
 * footprint and of the others in its group and touches no applicable exclusion zone, within
 * its target's `tries` positions or group anchors; otherwise it is dropped whole and reported. Every count
 * and position comes from named streams per kind and chunk, so a kind's requests never shift
 * with another kind's draws. Rock and moving-rock streams use the world seed and enemy streams
 * the encounter seed. Stations and points of interest are not inputs and never block.
 *
 * Scattered and feature rocks stay inside their chunk's lanes and depend only on the chunk, its
 * zones and enemy footprints. A clump, which may reach into neighbouring chunks, places around
 * them: its chunk plans the scattered and feature rocks of every chunk it can reach, and each
 * clump rock keeps its footprint plus half the gap on its own side of the perpendicular
 * bisector between its clump's seeded centre and each neighbouring clump's. Clump centres follow
 * from the world seed and chunk keys alone. A clump's rocks with no room spill into its chunk's
 * lanes under the slot rules, then into the first of its neighbours, in each rock's seeded order,
 * with room around that neighbour's rocks, every clump that can reach it and its own spills; no
 * clump depends on a spill. Every chunk's rocks therefore keep
 * the gap from each other's whatever order chunks are planned in, across wrap seams too.
 */
export function planRegion(
  rules: SpawnRules,
  seeds: SpawnSeeds,
  region: SpawnRegion,
  draw?: LatticeDraw,
): SpawnPlan {
  validate(rules, region);
  const grid = periodicWorldGrid(rules, rules.chunkSize);
  const size = grid.pitch;
  const area = chunks(rules, grid, region);
  const regionChunks = area;
  const index = new SpatialIndex(Math.max(64, size / 4));
  for (const placed of draw?.placed ?? []) {
    index.add(placed);
  }
  const reported = new Tally();
  // Spawns in chunks the report leaves out are planned but not counted.
  const ignored = new Tally();
  const shares = new Map<string, number>();
  // The share of a chunk outside the zones that apply to a category, which scales its requests.
  const open = (chunk: Chunk, category: SpawnCategory): number => {
    if (!rules.openArea) {
      return 1;
    }
    const key = `${chunk.key}:${category}`;
    let share = shares.get(key);
    if (share === undefined) {
      share = openShare(rules, zonesNear(chunk, "open"), category, size, chunk.origin);
      shares.set(key, share);
    }
    return share;
  };
  const placements: SpawnPlacement[] = [];
  const rockSlots = new Map<string, number[]>();
  const stream = (seed: number, kind: string, chunk: Chunk, part: string) =>
    randomStream(seed, `spawn:${kind}:${chunk.key}:${part}`);
  // The first applicable rule a candidate breaks, or undefined when it is accepted.
  const blocked = (category: SpawnCategory, at: Footprint): string | undefined =>
    excludedBy(rules, region.exclusions, category, at) ??
    (index.overlap(rules.gap, at) ? SPAWN_RULE.overlap : undefined);
  // Enemy footprints alone, which every chunk's rocks keep clear of.
  const enemyIndex = new SpatialIndex(Math.max(64, size / 4));

  // Chunks by their cell in the region's frame, the region's own or a neighbour's.
  const byCell = new Map(area.map((chunk) => [`${chunk.cell.x},${chunk.cell.y}`, chunk]));
  const chunkAt = (cell: Vec): Chunk => {
    const name = `${cell.x},${cell.y}`;
    let chunk = byCell.get(name);
    if (!chunk) {
      const origin = { x: cell.x * size + grid.phase, y: cell.y * size + grid.phase };
      chunk = {
        band: spawnBandAt(rules, { x: origin.x + size / 2, y: origin.y + size / 2 }),
        cell,
        counted: false,
        key: worldCellKey(grid, cell),
        origin,
      };
      byCell.set(name, chunk);
    }
    return chunk;
  };

  // The zones within `reach` of a chunk's centre, so each check meets only those. A path zone
  // keeps only its runs of segments within that reach. Open shares sample the chunk itself, slot
  // rocks and spills reach their footprint beyond it, and clump rocks the clump's overhang.
  const reaches = {
    clump: (size * Math.SQRT2) / 2 + clumpOverhang(rules) + largestRock(rules),
    open: (size * Math.SQRT2) / 2,
    slot: (size * Math.SQRT2) / 2 + largestRock(rules),
  } as const;
  const nearZones = new Map<string, ExclusionZone[]>();
  // A counted chunk's moving rocks also keep out of the report's own zones.
  const rockZones = (chunk: Chunk): readonly ExclusionZone[] =>
    chunk.counted && region.reportExclusions?.length
      ? [...region.exclusions, ...region.reportExclusions]
      : region.exclusions;
  const zonesNear = (chunk: Chunk, use: keyof typeof reaches): readonly ExclusionZone[] => {
    const name = `${chunk.cell.x},${chunk.cell.y}:${use}`;
    let zones = nearZones.get(name);
    if (!zones) {
      const reach = reaches[use];
      const centre = { x: chunk.origin.x + size / 2, y: chunk.origin.y + size / 2 };
      // A narrower reach clips the clump's list, which already holds every zone in reach.
      const from: readonly ExclusionZone[] =
        use === "clump" ? region.exclusions : zonesNear(chunk, "clump");
      zones = from.flatMap((zone) => {
        if (!(zoneGap(rules, reach, zone.shape, centre) < reach)) {
          return [];
        }
        const shape = zone.shape;
        if (shape.kind !== "path" || shape.points.length < 3) {
          return [zone];
        }
        const at =
          rules.worldSide === undefined
            ? centre
            : nearestImage(rules.worldSide, shape.points[0]!, centre).point;
        const runs: Vec[][] = [];
        let run: Vec[] | undefined;
        for (let index = 1; index < shape.points.length; index++) {
          const a = shape.points[index - 1]!;
          const b = shape.points[index]!;
          const limit = reach + shape.halfWidth;
          const near =
            at.x > Math.min(a.x, b.x) - limit &&
            at.x < Math.max(a.x, b.x) + limit &&
            at.y > Math.min(a.y, b.y) - limit &&
            at.y < Math.max(a.y, b.y) + limit &&
            pointSegment(at, a, b) - shape.halfWidth < reach;
          if (near) {
            if (!run) {
              run = [a];
              runs.push(run);
            }
            run.push(b);
          } else {
            run = undefined;
          }
        }
        return runs.map((points) => ({ ...zone, shape: { ...shape, points } }));
      });
      nearZones.set(name, zones);
    }
    return zones;
  };

  // With a memo, every chunk whose nearby enemy groups the region plans records the zones and
  // enemy footprints its own rocks meet. A layer depends on those of the chunks within its
  // radius alone: it is reused, and kept, only where all of them are recorded in this region, and
  // forgotten where one of them changes.
  const ring = clumpRing(rules);
  const radii = {
    base: 2 * ring,
    clump: ring,
    fits: 2 * ring,
    landings: 2 * ring + 1,
    statics: 0,
  } as const;
  let records = region.memo?.recordsFor(rules, seeds, grid.periodCells);
  const insets = new Map<string, number>();
  const cellName = (chunk: Chunk) => `${chunk.cell.x},${chunk.cell.y}`;
  const number = (value: number) => (Math.round(value * 1000) / 1000).toString();
  // A position in the world's own frame, the same from every image of it.
  const side = rules.worldSide;
  const wrap = (value: number) =>
    side === undefined ? value : value - Math.floor(value / side) * side;
  const at = (point: Vec) => `${number(wrap(point.x))},${number(wrap(point.y))}`;
  const signatures = new WeakMap<object, string>();
  const zoneSignature = (zone: ExclusionZone) => {
    let signature = signatures.get(zone);
    if (signature === undefined) {
      const shape = zone.shape;
      const form =
        shape.kind === "disc"
          ? `disc:${number(shape.radius)}:${at(shape)}`
          : `path:${number(shape.halfWidth)}:${shape.points.map(at).join(" ")}`;
      signature = `${zone.rule}:${zone.applies.join("+")}:${form}`;
      signatures.set(zone, signature);
    }
    return signature;
  };
  const enemySignature = (enemy: Footprint) => {
    let signature = signatures.get(enemy);
    if (signature === undefined) {
      signature = `${(enemy as SpawnPlacement).id}:${number(enemy.radius)}:${at(enemy)}`;
      signatures.set(enemy, signature);
    }
    return signature;
  };
  const envOf = (chunk: Chunk) =>
    enemyIndex
      .within(0, {
        radius: reaches.slot + rules.gap,
        x: chunk.origin.x + size / 2,
        y: chunk.origin.y + size / 2,
      })
      .map(enemySignature)
      .sort()
      .join(";");
  let recorded = false;
  const record = () => {
    if (recorded || !records) {
      return;
    }
    recorded = true;
    const enemyRing = Math.ceil((enemyGroupReach(rules) + rules.gap) / size);
    const envs = new Map<string, string>();
    const changed: Vec[] = [];
    for (const chunk of regionChunks) {
      const inset =
        Math.min(
          chunk.cell.x - region.cell.x,
          chunk.cell.y - region.cell.y,
          region.cell.x + region.columns - 1 - chunk.cell.x,
          region.cell.y + region.rows - 1 - chunk.cell.y,
        ) - enemyRing;
      if (inset < 0) {
        continue;
      }
      const env = envOf(chunk);
      // A region wider than the world meets a chunk twice; it plans without the memo when the
      // two meet different neighbours.
      if (envs.has(chunk.key) && envs.get(chunk.key) !== env) {
        records.clear();
        region.memo!.exchangeZones(undefined);
        records = undefined;
        return;
      }
      envs.set(chunk.key, env);
      insets.set(cellName(chunk), inset);
      const known = records.get(chunk.key);
      if (known?.env !== env) {
        const cell = worldCell(grid, chunk.cell);
        changed.push(cell);
        records.set(chunk.key, { cell, env, fits: new Map(), landings: new Map() });
      }
    }
    // A zone that applies to rocks and joins or leaves the region's zones changes every chunk
    // whose rocks it can meet.
    const zones = new Map(
      region.exclusions
        .filter((zone) => zone.applies.includes("rock"))
        .map((zone) => [zoneSignature(zone), zone]),
    );
    const last = region.memo!.exchangeZones(zones);
    const altered = last
      ? [
          ...[...zones].filter(([signature]) => !last.has(signature)),
          ...[...last].filter(([signature]) => !zones.has(signature)),
        ].map(([, zone]) => zone)
      : [];
    if (!changed.length && !altered.length) {
      return;
    }
    // Forgets each layer of a chunk that depends on a chunk within its radius that `meets`.
    const forget = (known: MemoRecord, meets: (radius: number) => boolean) => {
      if (meets(radii.statics)) {
        delete known.statics;
      }
      if (meets(radii.clump)) {
        delete known.clump;
      }
      if (meets(radii.base)) {
        delete known.base;
      }
      if (meets(radii.fits)) {
        known.fits.clear();
      }
      if (meets(radii.landings)) {
        known.landings.clear();
      }
    };
    for (const known of records.values()) {
      if (
        !known.statics &&
        !known.clump &&
        !known.base &&
        !known.fits.size &&
        !known.landings.size
      ) {
        continue;
      }
      if (changed.length) {
        const nearest = Math.min(
          ...changed.map((cell) => cellDistance(grid.periodCells, cell, known.cell)),
        );
        forget(known, (radius) => nearest <= radius);
      }
      if (altered.length) {
        const centre = {
          x: known.cell.x * size + grid.phase + size / 2,
          y: known.cell.y * size + grid.phase + size / 2,
        };
        // The nearest any chunk within `radius` cells, and every rock in its lanes, can be.
        const span = (radius: number) => radius * size * Math.SQRT2 + reaches.slot + rules.gap;
        const nearest = Math.min(
          ...altered.map((zone) => zoneGap(rules, span(radii.landings), zone.shape, centre)),
        );
        forget(known, (radius) => nearest < span(radius));
      }
    }
  };
  // A chunk's record where every chunk within `radius` is recorded in this region.
  const memoOf = (chunk: Chunk, radius: number) =>
    records && (insets.get(cellName(chunk)) ?? -1) >= radius ? records.get(chunk.key) : undefined;
  const moved = (by: Vec, placement: SpawnPlacement): SpawnPlacement => ({
    ...placement,
    x: placement.x + by.x,
    y: placement.y + by.y,
  });
  const against = (chunk: Chunk) => ({ x: -chunk.origin.x, y: -chunk.origin.y });

  // Places one kind's scattered or feature requests in a chunk, keeping clear of zones, enemy
  // footprints and the chunk's own earlier rocks in `own`, which holds the admitted rocks after.
  const arrangeKind = (chunk: Chunk, kind: string, target: RockTarget, own: SpatialIndex) => {
    const count = chanceRound(
      stream(seeds.world, kind, chunk, "count"),
      target.density * open(chunk, "rock") * (target.clump?.scattered ?? 1),
    );
    const weights = target.shapes.map(({ weight }) => weight);
    const draw = (random: Random, spawn: number) => ({
      shape: weightedPick(random, target.shapes, weights),
      spawn,
    });
    // Strata preserve the requested weights. A larger footprint has fewer eligible
    // positions, so it gets first choice of the available space.
    const packing = target.packing;
    const layout = packing
      ? randomInt(stream(seeds.world, kind, chunk, "layout"), 0, 20)
      : undefined;
    const requests = (next: Random) =>
      packing
        ? Array.from({ length: count }, (_, spawn) =>
            draw(() => (spawn + next()) / count, spawn),
          ).sort((a, b) => b.shape.radius - a.shape.radius)
        : undefined;
    const variantOf = slotVariant(target);
    // The most compact Medium variant, whose corner room a Huge reserves.
    const medium = packing
      ? target.shapes
          .filter((shape) => shape.size === "medium")
          .sort((a, b) => a.radius - b.radius)[0]
      : undefined;
    const mediumRequests =
      requests(stream(seeds.world, kind, chunk, "place"))?.filter(
        ({ shape }) => shape.size === "medium",
      ).length ?? 0;
    const rockBlocked = (at: Footprint) => {
      const rule = excludedBy(rules, zonesNear(chunk, "slot"), "rock", at);
      if (rule) {
        return { rule };
      }
      const obstacle = enemyIndex.overlap(rules.gap, at) ?? own.overlap(rules.gap, at);
      return obstacle ? { obstacle, rule: SPAWN_RULE.overlap } : undefined;
    };
    // Places the chunk's requests in one order from a fresh placement stream, adding each
    // admitted rock to the index so later requests keep clear of it.
    const arrange = (sizes?: readonly AsteroidSize[]) => {
      const next = stream(seeds.world, kind, chunk, "place");
      const drawn = requests(next);
      const rank = (shape: SpawnShape) => (shape.size ? sizes!.indexOf(shape.size) : -1);
      // A stable sort keeps the larger variant first within each size.
      const ordered = sizes ? [...drawn!].sort((a, b) => rank(a.shape) - rank(b.shape)) : drawn;
      const result = {
        count,
        drops: [] as string[],
        placed: [] as SpawnPlacement[],
        rejected: [] as string[],
      };
      for (let order = 0; order < count; order++) {
        const { shape, spawn } = ordered?.[order] ?? draw(next, order);
        const variant = variantOf(shape);
        const leavesRoom =
          variant.size === "huge" && medium && rules.corridor !== undefined && mediumRequests
            ? hugeLeavesRoom(
                rules.gap,
                rules.corridor,
                size,
                medium.radius,
                variant.radius,
                mediumRequests,
                rockBlocked,
                chunk.origin,
              )
            : undefined;
        // Seven rotates successive Small requests through both the 16 corners and 20
        // midpoints while leaving the earlier, more constrained placements unchanged.
        const rotation = kind === "rock" && variant.size === "small" ? 7 * order : 0;
        const placed = placeRock(
          rules,
          size,
          chunk,
          next,
          target.tries,
          variant,
          layout,
          rotation,
          (at) =>
            rockBlocked(at) ??
            (leavesRoom && !leavesRoom(at) ? { rule: SPAWN_RULE.capacity } : undefined),
        );
        if (typeof placed === "string") {
          result.drops.push(placed);
          continue;
        }
        result.rejected.push(...placed.rejected);
        if (!placed.at) {
          result.drops.push(placed.rejected.at(-1)!);
          continue;
        }
        const id = `${kind}:${chunk.key}:${spawn}`;
        const crystals = placedRockCrystals(rules.crystals, seeds.world, {
          id,
          shape: variant.id,
        });
        const placement: SpawnPlacement = {
          category: "rock",
          chunk: chunk.key,
          id,
          kind,
          radius: variant.radius,
          shape: variant.id,
          ...(variant.size ? { size: variant.size } : {}),
          ...placed.at,
          ...(crystals ? { crystals } : {}),
        };
        own.add(placement);
        result.placed.push(placement);
      }
      return result;
    };
    const checkpoint = own.checkpoint();
    let best = arrange();
    // A sized chunk that drops a request retries the other size orders and keeps the one
    // that admits the most, preferring the earlier order on a tie.
    if (packing && best.drops.length) {
      own.rollback(best.placed, checkpoint);
      for (const sizes of ROCK_ARRANGEMENTS) {
        const other = arrange(sizes);
        own.rollback(other.placed, checkpoint);
        if (other.placed.length > best.placed.length) {
          best = other;
        }
        if (!best.drops.length) {
          break;
        }
      }
      for (const placement of best.placed) {
        own.add(placement);
      }
    }
    return best;
  };
  // Each chunk's scattered and feature rocks, kind by kind. They depend only on the chunk, its
  // zones and enemy footprints, never on clumps, so a neighbour's clump can place around them.
  const statics = new Map<string, ReadonlyMap<string, Arranged>>();
  const staticsOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    let kinds = statics.get(name);
    if (!kinds) {
      const memo = memoOf(chunk, radii.statics);
      if (memo?.statics) {
        kinds = new Map(
          [...memo.statics].map(([kind, arranged]) => [
            kind,
            { ...arranged, placed: arranged.placed.map((rock) => moved(chunk.origin, rock)) },
          ]),
        );
      } else {
        const planned = new Map<string, Arranged>();
        const own = new SpatialIndex(Math.max(64, size / 4));
        for (const kind of kindsOf(rules, (band) => band.rocks)) {
          const target = chunk.band.rocks.find((rock) => rock.kind === kind);
          if (target?.shapes.length) {
            planned.set(kind, arrangeKind(chunk, kind, target, own));
          }
        }
        if (memo) {
          memo.statics = new Map(
            [...planned].map(([kind, arranged]) => [
              kind,
              {
                ...arranged,
                placed: arranged.placed.map((rock) => moved(against(chunk), rock)),
              },
            ]),
          );
        }
        kinds = planned;
      }
      statics.set(name, kinds);
    }
    return kinds;
  };

  // A chunk's clump around the scattered and feature rocks of every chunk it can reach, or
  // undefined without one. Each rock takes the first of its tries, uniform in the clump's disc,
  // that keeps its footprint plus half the gap inside the clump's share of space beside every
  // neighbouring clump's centre and clears the clump's earlier rocks, zones and enemy footprints.
  // It depends on no spill, so a neighbour's spill can place around it.
  // A chunk's clump centre in the region's frame, or undefined without a clump.
  const centres = new Map<string, Vec | undefined>();
  const centreOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    if (!centres.has(name)) {
      const clump = chunk.band.rocks.find((rock) => rock.clump)?.clump;
      const offset = clump && clumpCentre(seeds.world, size, clump, chunk.key);
      centres.set(name, offset && { x: chunk.origin.x + offset.x, y: chunk.origin.y + offset.y });
    }
    return centres.get(name);
  };
  const clumps = new Map<string, PlannedClump | undefined>();
  const planClump = (chunk: Chunk): PlannedClump | undefined => {
    const target = chunk.band.rocks.find((rock) => rock.clump);
    const clump = target?.clump;
    const centre = centreOf(chunk);
    if (!target || !clump || !centre) {
      return undefined;
    }
    const kind = clump.kind;
    const count = Math.floor(
      clump.scale * chanceRound(stream(seeds.world, kind, chunk, "count"), target.density),
    );
    const result = {
      clump,
      count,
      dropped: [] as {
        readonly rule: string;
        readonly shape: SpawnShape;
        readonly spawn: number;
      }[],
      placed: [] as SpawnPlacement[],
      rejected: [] as string[],
      target,
    };
    if (!count) {
      return result;
    }
    const largest = Math.max(...target.shapes.map((shape) => shape.radius));
    const reach = clump.radius + 2 * largest + rules.gap;
    const rivals: Vec[] = [];
    const nearby = new SpatialIndex(Math.max(64, size / 4));
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        const other = chunkAt({ x: chunk.cell.x + dx, y: chunk.cell.y + dy });
        const rival = centreOf(other);
        if (rival && other.key !== chunk.key) {
          rivals.push(rival);
        }
        const gapX = Math.max(other.origin.x - centre.x, 0, centre.x - other.origin.x - size);
        const gapY = Math.max(other.origin.y - centre.y, 0, centre.y - other.origin.y - size);
        if (Math.hypot(gapX, gapY) < reach) {
          for (const arranged of staticsOf(other).values()) {
            for (const placement of arranged.placed) {
              nearby.add(placement);
            }
          }
        }
      }
    }
    const next = stream(seeds.world, kind, chunk, "place");
    const weights = target.shapes.map(({ weight }) => weight);
    const variantOf = slotVariant(target);
    const drawn = Array.from({ length: count }, (_, spawn) => ({
      shape: variantOf(weightedPick(() => (spawn + next()) / count, target.shapes, weights)),
      spawn,
    })).sort((a, b) => b.shape.radius - a.shape.radius);
    const own = new SpatialIndex(Math.max(64, size / 4));
    for (const { shape, spawn } of drawn) {
      let rule: string | undefined;
      let placed: Footprint | undefined;
      for (let attempt = 0; attempt < target.tries && !placed; attempt++) {
        const at = { ...disc(next, centre, clump.radius), radius: shape.radius };
        rule = rivals.some((rival) =>
          rival.x === centre.x && rival.y === centre.y
            ? true
            : shareDepth(centre, rival, at) < shape.radius + rules.gap / 2 - EPSILON,
        )
          ? SPAWN_RULE.clump
          : (excludedBy(rules, zonesNear(chunk, "clump"), "rock", at) ??
            ((own.overlap(rules.gap, at) ??
            nearby.overlap(rules.gap, at) ??
            enemyIndex.overlap(rules.gap, at))
              ? SPAWN_RULE.overlap
              : undefined));
        if (rule) {
          result.rejected.push(rule);
        } else {
          placed = at;
        }
      }
      if (!placed) {
        result.dropped.push({ rule: rule!, shape, spawn });
        continue;
      }
      const placement = rockPlacement(chunk, `${kind}:${chunk.key}:${spawn}`, kind, shape, placed);
      own.add(placement);
      result.placed.push(placement);
    }
    return result;
  };
  const clumpOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    if (!clumps.has(name)) {
      const memo = memoOf(chunk, radii.clump);
      if (memo?.clump) {
        const value = memo.clump.value;
        clumps.set(
          name,
          value && {
            ...value,
            placed: value.placed.map((rock) => moved(chunk.origin, rock)),
          },
        );
      } else {
        const value = planClump(chunk);
        if (memo) {
          memo.clump = {
            value: value && {
              ...value,
              placed: value.placed.map((rock) => moved(against(chunk), rock)),
            },
          };
        }
        clumps.set(name, value);
      }
    }
    return clumps.get(name);
  };
  // Spilled clump rocks. A chunk first places its own clump's rocks without room in its own
  // lanes, around its base: its scattered and feature rocks and every clump that can reach it.
  // A rock still without room tries the chunk's 8 neighbours in its own seeded order and goes to
  // the first whose base, with that neighbour's own spills, has room for it there. Each chunk
  // then places the rocks that chose it, largest first, at the position found, or at a fresh
  // one when an earlier arrival took that space. Every step is a function of nearby chunks
  // alone, so a chunk receives the same spills whichever chunk generated first.
  const NEIGHBOURS = [-1, 0, 1]
    .flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: dx, y: dy })))
    .filter(({ x, y }) => x || y);
  interface SpillRock {
    readonly clump: ClumpTarget;
    readonly shape: SpawnShape;
    readonly source: Chunk;
    readonly spawn: number;
    readonly tries: number;
  }
  const spillKey = (rock: SpillRock) => `${rock.source.cell.x},${rock.source.cell.y}:${rock.spawn}`;
  // Places one rock in a chunk's lanes around `indexes`, from its own seeded stream.
  const placeSpill = (chunk: Chunk, rock: SpillRock, part: string, indexes: SpatialIndex[]) =>
    placeRock(
      rules,
      size,
      chunk,
      randomStream(
        seeds.world,
        `spawn:${rock.clump.spill}:${chunk.key}:${rock.source.key}:${rock.spawn}:${part}`,
      ),
      rock.tries,
      rock.shape,
      randomInt(randomStream(seeds.world, `spawn:${rock.clump.spill}:${chunk.key}:layout`), 0, 20),
      0,
      (at) => {
        const rule = excludedBy(rules, zonesNear(chunk, "slot"), "rock", at);
        if (rule) {
          return { rule };
        }
        let obstacle = enemyIndex.overlap(rules.gap, at);
        for (const index of indexes) {
          obstacle ??= index.overlap(rules.gap, at);
        }
        return obstacle ? { obstacle, rule: SPAWN_RULE.overlap } : undefined;
      },
    );
  // A chunk's scattered and feature rocks with the rocks of every clump that can reach it.
  const staticIndex = (chunk: Chunk) => {
    const index = new SpatialIndex(Math.max(128, size / 2));
    for (const arranged of staticsOf(chunk).values()) {
      arranged.placed.forEach((placement) => index.add(placement));
    }
    const reach = clumpOverhang(rules) + largestRock(rules) + rules.gap;
    for (let dx = -ring; dx <= ring; dx++) {
      for (let dy = -ring; dy <= ring; dy++) {
        const other = chunkAt({ x: chunk.cell.x + dx, y: chunk.cell.y + dy });
        const at = centreOf(other);
        if (!at) {
          continue;
        }
        const { x, y } = at;
        const gapX = Math.max(chunk.origin.x - x, 0, x - chunk.origin.x - size);
        const gapY = Math.max(chunk.origin.y - y, 0, y - chunk.origin.y - size);
        if (Math.hypot(gapX, gapY) < reach) {
          clumpOf(other)?.placed.forEach((placement) => index.add(placement));
        }
      }
    }
    return index;
  };
  // A chunk's base and its own spills: the base index holds both once its own spills are placed.
  const bases = new Map<
    string,
    {
      // Built when first needed: a memoized base's neighbours read its leftovers alone.
      index?: SpatialIndex;
      leftovers: SpillRock[];
      placed: SpawnPlacement[];
      rejected: string[];
    }
  >();
  const baseOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    let base = bases.get(name);
    if (base) {
      return base;
    }
    const planned = clumpOf(chunk);
    const memo = memoOf(chunk, radii.base);
    if (memo?.base) {
      base = {
        leftovers: memo.base.leftovers.map(({ shape, spawn }) => ({
          clump: planned!.clump,
          shape,
          source: chunk,
          spawn,
          tries: planned!.target.tries,
        })),
        placed: memo.base.placed.map((rock) => moved(chunk.origin, rock)),
        rejected: [...memo.base.rejected],
      };
      bases.set(name, base);
      return base;
    }
    const index = staticIndex(chunk);
    base = { index, leftovers: [], placed: [], rejected: [] };
    for (const { shape, spawn } of planned?.dropped ?? []) {
      const rock = {
        clump: planned!.clump,
        shape,
        source: chunk,
        spawn,
        tries: planned!.target.tries,
      };
      const placed = placeSpill(chunk, rock, "own", [index]);
      if (typeof placed !== "string") {
        base.rejected.push(...placed.rejected);
      }
      if (typeof placed === "string" || !placed.at) {
        base.leftovers.push(rock);
        continue;
      }
      const placement = spillPlacement(chunk, rock, placed.at);
      index.add(placement);
      base.placed.push(placement);
    }
    if (memo) {
      memo.base = {
        leftovers: base.leftovers.map(({ shape, spawn }) => ({ shape, spawn })),
        placed: base.placed.map((rock) => moved(against(chunk), rock)),
        rejected: [...base.rejected],
      };
    }
    bases.set(name, base);
    return base;
  };
  // A chunk's base with its own spills, as an index.
  const baseIndex = (chunk: Chunk) => {
    const base = baseOf(chunk);
    if (!base.index) {
      const index = staticIndex(chunk);
      base.placed.forEach((placement) => index.add(placement));
      base.index = index;
    }
    return base.index;
  };
  // Where a leftover rock would sit among a chunk's scattered and feature rocks and every clump
  // that can reach it, from its own stream, or undefined.
  const landingIndexes = new Map<string, SpatialIndex>();
  const fits = new Map<string, Vec | undefined>();
  const fitIn = (chunk: Chunk, rock: SpillRock) => {
    const name = `${cellName(chunk)}:${spillKey(rock)}`;
    if (!fits.has(name)) {
      const memo = memoOf(chunk, radii.fits);
      const key = `${rock.source.key}:${rock.spawn}`;
      if (memo?.fits.has(key)) {
        const at = memo.fits.get(key);
        fits.set(name, at && { x: at.x + chunk.origin.x, y: at.y + chunk.origin.y });
      } else {
        const cell = cellName(chunk);
        let index = landingIndexes.get(cell);
        if (!index) {
          index = staticIndex(chunk);
          landingIndexes.set(cell, index);
        }
        const placed = placeSpill(chunk, rock, "fit", [index]);
        const at = typeof placed === "string" ? undefined : placed.at;
        memo?.fits.set(key, at && { x: at.x - chunk.origin.x, y: at.y - chunk.origin.y });
        fits.set(name, at);
      }
    }
    return fits.get(name);
  };
  // The neighbour a leftover rock goes to, as an offset from its own chunk, and where it fits.
  const landings = new Map<string, { at: Vec; offset: Vec } | undefined>();
  const landingOf = (rock: SpillRock) => {
    const name = spillKey(rock);
    const memo = memoOf(rock.source, radii.landings);
    if (!landings.has(name) && memo?.landings.has(rock.spawn)) {
      const known = memo.landings.get(rock.spawn);
      const receiver =
        known &&
        chunkAt({ x: rock.source.cell.x + known.offset.x, y: rock.source.cell.y + known.offset.y });
      landings.set(
        name,
        known && {
          at: { x: known.at.x + receiver!.origin.x, y: known.at.y + receiver!.origin.y },
          offset: known.offset,
        },
      );
    }
    if (!landings.has(name)) {
      const order = shuffled(
        randomStream(
          seeds.world,
          `spawn:${rock.clump.spill}:${rock.source.key}:${rock.spawn}:order`,
        ),
        NEIGHBOURS,
      ).slice(0, rock.clump.spillNeighbours);
      let landing: { at: Vec; offset: Vec } | undefined;
      for (const offset of order) {
        const at = fitIn(
          chunkAt({ x: rock.source.cell.x + offset.x, y: rock.source.cell.y + offset.y }),
          rock,
        );
        if (at) {
          landing = { at, offset };
          break;
        }
      }
      if (memo) {
        const receiver =
          landing &&
          chunkAt({
            x: rock.source.cell.x + landing.offset.x,
            y: rock.source.cell.y + landing.offset.y,
          });
        memo.landings.set(
          rock.spawn,
          landing && {
            at: { x: landing.at.x - receiver!.origin.x, y: landing.at.y - receiver!.origin.y },
            offset: landing.offset,
          },
        );
      }
      landings.set(name, landing);
    }
    return landings.get(name);
  };
  // The neighbours' leftover rocks a chunk receives, placed largest first.
  const arrivalsOf = (chunk: Chunk) => {
    const arriving = NEIGHBOURS.flatMap((offset) => {
      const source = chunkAt({ x: chunk.cell.x - offset.x, y: chunk.cell.y - offset.y });
      return baseOf(source).leftovers.flatMap((rock) => {
        const landing = landingOf(rock);
        return landing && landing.offset.x === offset.x && landing.offset.y === offset.y
          ? [{ at: landing.at, rock }]
          : [];
      });
    }).sort((a, b) => b.rock.shape.radius - a.rock.shape.radius);
    const arrived = new SpatialIndex(Math.max(128, size / 2));
    const result = { placed: [] as SpawnPlacement[], rejected: [] as string[] };
    for (const { at, rock } of arriving) {
      let position: Vec | undefined = at;
      const footprint = { ...at, radius: rock.shape.radius };
      if (baseIndex(chunk).overlap(rules.gap, footprint) ?? arrived.overlap(rules.gap, footprint)) {
        const placed = placeSpill(chunk, rock, "again", [baseIndex(chunk), arrived]);
        position = typeof placed === "string" ? undefined : placed.at;
        if (typeof placed !== "string") {
          result.rejected.push(...placed.rejected);
        }
      }
      if (position) {
        const placement = spillPlacement(chunk, rock, position);
        arrived.add(placement);
        result.placed.push(placement);
      }
    }
    return result;
  };
  const spillPlacement = (chunk: Chunk, rock: SpillRock, at: Vec) =>
    rockPlacement(
      chunk,
      `${rock.clump.spill}:${chunk.key}:${rock.source.key}:${rock.spawn}`,
      rock.clump.spill,
      rock.shape,
      at,
    );
  const rockPlacement = (
    chunk: Chunk,
    id: string,
    kind: string,
    shape: SpawnShape,
    at: Vec,
  ): SpawnPlacement => {
    const crystals = placedRockCrystals(rules.crystals, seeds.world, { id, shape: shape.id });
    return {
      category: "rock",
      chunk: chunk.key,
      id,
      kind,
      radius: shape.radius,
      shape: shape.id,
      ...(shape.size ? { size: shape.size } : {}),
      x: at.x,
      y: at.y,
      ...(crystals ? { crystals } : {}),
    };
  };

  const rocks = (area: readonly Chunk[]) => {
    record();
    const commit = (
      chunk: Chunk,
      tally: Tally,
      kind: string,
      slots: number[],
      requested: number,
      arranged: {
        readonly drops: readonly string[];
        readonly placed: readonly SpawnPlacement[];
        readonly rejected: readonly string[];
      },
    ) => {
      tally.request(kind, requested);
      arranged.rejected.forEach((rule) => tally.reject(kind, rule));
      arranged.drops.forEach((rule) => tally.drop(kind, rule));
      const removing = chunk.counted ? (region.reportExclusions ?? []) : [];
      for (const placement of arranged.placed) {
        const rule = removing.length ? excludedBy(rules, removing, "rock", placement) : undefined;
        if (rule) {
          tally.drop(kind, rule);
          continue;
        }
        index.add(placement);
        slots.push(placements.length);
        placements.push(placement);
        tally.deliver(kind);
      }
    };
    for (const kind of kindsOf(rules, (band) => band.rocks)) {
      for (const chunk of area) {
        const tally = chunk.counted ? reported : ignored;
        const target = chunk.band.rocks.find((rock) => rock.kind === kind);
        if (!target || !target.shapes.length) {
          continue;
        }
        const slots = rockSlots.get(chunk.key) ?? [];
        rockSlots.set(chunk.key, slots);
        const best = staticsOf(chunk).get(kind)!;
        commit(chunk, tally, kind, slots, best.count, best);
        const clump = target.clump;
        if (!clump) {
          continue;
        }
        const planned = clumpOf(chunk);
        if (planned) {
          commit(chunk, tally, clump.kind, slots, planned.count, {
            drops: planned.dropped.map(({ rule }) => rule),
            placed: planned.placed,
            rejected: planned.rejected,
          });
        }
        // A chunk requests its own spilled rocks and delivers every spill that lands in it.
        const base = baseOf(chunk);
        const arrivals = clump.spillNeighbours ? arrivalsOf(chunk) : { placed: [], rejected: [] };
        commit(chunk, tally, clump.spill, slots, planned?.dropped.length ?? 0, {
          drops: [],
          placed: [...base.placed, ...arrivals.placed],
          rejected: [...base.rejected, ...arrivals.rejected],
        });
      }
    }
  };
  const moving = (area: readonly Chunk[]) => {
    for (const kind of kindsOf(rules, (band) => band.moving)) {
      for (const chunk of area) {
        const tally = chunk.counted ? reported : ignored;
        const target = chunk.band.moving.find((moving) => moving.kind === kind);
        if (!target) {
          continue;
        }
        const slots = rockSlots.get(chunk.key) ?? [];
        const placedRocks = slots.map((slot) => placements[slot]!);
        const sources = placedRocks.filter(
          (placement) =>
            !placement.moving &&
            target.from.includes(placement.kind) &&
            placement.size !== undefined &&
            target.speed[placement.size] !== undefined,
        );
        const fromPlaced = target.fromPlaced;
        const blocked = sources.map((placement) =>
          excludedBy(rules, rockZones(chunk), "moving", placement),
        );
        const eligible = sources.filter((_, index) => !blocked[index]);
        // The placed-rock rule budgets individual movers, including each pulled cluster member.
        const demand = fromPlaced
          ? placedRocks.filter(({ kind }) => fromPlaced.kinds.includes(kind)).length *
            target.density
          : (target.density * open(chunk, "moving")) / rocksPerChoice(target, eligible);
        let remaining = chanceRound(stream(seeds.world, kind, chunk, "count"), demand);
        if (!remaining) {
          continue;
        }
        for (const rule of blocked) {
          if (rule) {
            tally.reject(kind, rule);
          }
        }
        const free = new Set(shuffled(stream(seeds.world, kind, chunk, "choose"), eligible));
        // Each attempt draws one heading and one speed fraction, then checks each rock's path
        // at its own size's speed. A failed attempt redraws the whole group within the existing
        // velocity budget.
        const move = (rocks: readonly SpawnPlacement[], next: Random) => {
          let rule: string | undefined;
          for (let attempt = 0; attempt < target.tries; attempt++) {
            const heading = next() * 2 * Math.PI;
            const fraction = next();
            const launches = rocks.map((rock) => ({
              rock,
              velocity: launchVelocity(heading, fraction, target.speed[rock.size!]!),
            }));
            const seconds = target.path;
            rule = undefined;
            if (seconds) {
              for (const launch of launches) {
                rule = pathBlocked(rules, region, launch.rock, launch.velocity, seconds);
                if (rule) {
                  break;
                }
              }
            }
            if (!rule) {
              for (const launch of launches) {
                const slot = slots.find((index) => placements[index] === launch.rock)!;
                placements[slot] = {
                  ...launch.rock,
                  moving: { clustered: rocks.length > 1, kind, velocity: launch.velocity },
                };
                tally.deliver(kind);
              }
              return;
            }
            tally.reject(kind, rule);
          }
          tally.drop(kind, rule!, rocks.length);
        };
        // Each chosen rock may lead a cluster of the nearest free source rocks; pulled rocks
        // count toward the request, and a choice with no free rock left is dropped.
        for (const leader of free) {
          if (!remaining) {
            break;
          }
          free.delete(leader);
          const next = randomStream(seeds.world, `spawn:${kind}:${leader.id}:motion`);
          const cluster = target.cluster;
          const pulled: SpawnPlacement[] = [];
          if (cluster && next() < cluster.share) {
            const roll = randomInt(next, cluster.size[0], cluster.size[1] + 1);
            const size = fromPlaced ? Math.min(roll, remaining - 1) : roll;
            const apart = (rock: SpawnPlacement) =>
              Math.hypot(rock.x - leader.x, rock.y - leader.y);
            pulled.push(
              ...[...free]
                .filter((rock) => apart(rock) <= cluster.radius)
                .sort((a, b) => apart(a) - apart(b))
                .slice(0, size),
            );
            for (const rock of pulled) {
              free.delete(rock);
            }
          }
          const group = [leader, ...pulled];
          tally.request(kind, group.length);
          remaining -= fromPlaced ? group.length : 1;
          move(group, next);
        }
        if (remaining) {
          tally.request(kind, remaining);
          tally.drop(kind, SPAWN_RULE.noSourceRock, remaining);
        }
      }
    }
  };
  // Places a whole group at the first anchor that admits and fits it, or drops it.
  const placeGroup = (
    tally: Tally,
    chunk: Chunk,
    target: EnemyTarget,
    group: string,
    next: Random,
    anchorAt: (attempt: number) => Vec,
  ) => {
    const kind = target.kind;
    const members = randomInt(next, target.groupSize[0], target.groupSize[1] + 1);
    const rejected: string[] = [];
    let formation: SpawnPlacement[] | undefined;
    for (let attempt = 0; attempt < target.tries && !formation; attempt++) {
      const anchor = anchorAt(attempt);
      const phase = next();
      // The drawn size, or the largest smaller size down to `smallest` the budget admits.
      let rule: string | undefined = SPAWN_RULE.admission;
      for (let count = members; count >= (target.smallest ?? members); count--) {
        const candidate = groupFormation(rules.gap, chunk, group, target, count, anchor, phase);
        if (!admitted(rules, chunk.band, candidate)) {
          continue;
        }
        rule = formationBlocked(rules, candidate, (at) => blocked("enemy", at));
        if (!rule) {
          formation = candidate;
        }
        break;
      }
      if (rule) {
        rejected.push(rule);
      }
    }
    rejected.forEach((rule) => tally.reject(kind, rule));
    if (!formation) {
      tally.drop(kind, rejected.at(-1)!);
      return;
    }
    for (const placement of formation) {
      index.add(placement);
      enemyIndex.add(placement);
      placements.push(placement);
    }
    tally.deliver(kind);
  };
  const enemiesByChunk = (area: readonly Chunk[]) => {
    for (const kind of kindsOf(rules, (band) => band.enemies)) {
      for (const chunk of area) {
        const tally = chunk.counted ? reported : ignored;
        const target = chunk.band.enemies.find((enemy) => enemy.kind === kind);
        if (!target) {
          continue;
        }
        const groups = chanceRound(
          stream(seeds.encounter, kind, chunk, "count"),
          target.density * open(chunk, "enemy"),
        );
        const next = stream(seeds.encounter, kind, chunk, "place");
        tally.request(kind, groups, "groups");
        for (let number = 0; number < groups; number++) {
          const group = `${kind}:${chunk.key}:${number}`;
          const seeded = gathered(rules, region, target, next, {
            x: chunk.origin.x + next() * size,
            y: chunk.origin.y + next() * size,
          });
          placeGroup(tally, chunk, target, group, next, (attempt) =>
            attempt === 0
              ? seeded
              : disc(next, seeded, (rules.search * attempt) / Math.max(1, target.tries - 1)),
          );
        }
      }
    }
  };
  // Lattice cells in index order; each cell's draws come from its own stream, so a cell plans
  // the same group whichever region holds its anchor.
  const enemiesByLattice = (lattice: EnemyLattice, area: readonly Chunk[]) => {
    const byCell = new Map(area.map((chunk) => [`${chunk.cell.x},${chunk.cell.y}`, chunk]));
    const xs = area.map((chunk) => chunk.origin.x);
    const ys = area.map((chunk) => chunk.origin.y);
    const inset = lattice.spacing / 2;
    const span = lattice.cell - lattice.spacing;
    const cells = {
      x: [
        Math.floor(Math.min(...xs) / lattice.cell),
        Math.floor((Math.max(...xs) + size) / lattice.cell),
      ],
      y: [
        Math.floor(Math.min(...ys) / lattice.cell),
        Math.floor((Math.max(...ys) + size) / lattice.cell),
      ],
    };
    for (let i = cells.x[0]!; i <= cells.x[1]!; i++) {
      for (let j = cells.y[0]!; j <= cells.y[1]!; j++) {
        if (draw && (draw.cell.x !== i || draw.cell.y !== j)) {
          continue;
        }
        const next = draw?.random ?? randomStream(seeds.encounter, `spawn:lattice:${i},${j}`);
        const within = () => ({
          x: i * lattice.cell + inset + next() * span,
          y: j * lattice.cell + inset + next() * span,
        });
        const seeded = within();
        const occupied = next() < lattice.occupancy;
        const roll = next();
        const chunk = byCell.get(
          `${Math.floor((seeded.x - grid.phase) / size)},${Math.floor((seeded.y - grid.phase) / size)}`,
        );
        if (!chunk || !occupied) {
          continue;
        }
        const targets = chunk.band.enemies;
        const total = targets.reduce((sum, target) => sum + target.density, 0);
        if (!(total > 0)) {
          continue;
        }
        const target = weightedPick(
          () => roll,
          targets,
          targets.map((option) => option.density),
        );
        // Open-area requests leave out cells whose anchor lies in a zone that applies to enemies.
        if (
          rules.openArea &&
          excludedBy(rules, region.exclusions, "enemy", { ...seeded, radius: 0 })
        ) {
          continue;
        }
        const tally = chunk.counted ? reported : ignored;
        tally.request(target.kind, 1, "groups");
        // A gathering group moves beside its site only where it stays inside its cell's bounds.
        const moved = gathered(rules, region, target, next, seeded);
        const inside = (at: Vec) =>
          at.x >= i * lattice.cell + inset &&
          at.x <= i * lattice.cell + inset + span &&
          at.y >= j * lattice.cell + inset &&
          at.y <= j * lattice.cell + inset + span;
        const first = inside(moved) ? moved : seeded;
        placeGroup(tally, chunk, target, `${target.kind}:lattice:${i},${j}`, next, (attempt) =>
          attempt === 0 ? first : within(),
        );
      }
    }
  };
  const enemies = (area: readonly Chunk[]) =>
    rules.lattice ? enemiesByLattice(rules.lattice, area) : enemiesByChunk(area);
  const passes: Readonly<Record<SpawnPass, (chunks: readonly Chunk[]) => void>> = {
    enemies,
    moving,
    rocks,
  };
  const neighbours = region.report?.neighbours;
  for (const pass of draw ? (["enemies"] as const) : rules.order) {
    passes[pass](
      !neighbours || neighbours.includes(pass) ? area : area.filter((chunk) => chunk.counted),
    );
  }
  return { placements, report: reported.report() };
}

/**
 * Size orders a sized chunk retries after its largest-first order drops a request. Each gives
 * up a larger footprint's first choice of space for room that fits more of the other requests.
 */
export const ROCK_ARRANGEMENTS: readonly (readonly AsteroidSize[])[] = [
  ["huge", "medium", "large", "small"],
  ["medium", "large", "huge", "small"],
  ["large", "medium", "huge", "small"],
  ["medium", "huge", "large", "small"],
  ["large", "huge", "medium", "small"],
];

const QUADRANT_CORNERS = [
  { x: 0, y: 0 },
  { x: 0, y: 1 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
] as const;
const QUADRANT_MIDPOINTS = [
  { x: 0, y: 0.5 },
  { x: 0.5, y: 0 },
  { x: 0.5, y: 0.5 },
  { x: 0.5, y: 1 },
  { x: 1, y: 0.5 },
] as const;

/**
 * Reserve the Medium corner capacity the current chunk can use before accepting a Huge.
 * The bounded look-ahead checks four corners per quadrant and never rearranges a placement.
 */
function hugeLeavesRoom(
  gap: number,
  lane: number,
  size: number,
  medium: number,
  huge: number,
  requested: number,
  blocked: (at: Footprint) => unknown,
  origin: Vec,
): (point: Vec) => boolean {
  const section = size / 2;
  const inset = medium + lane;
  const span = section - 2 * inset;
  const separation = (2 * medium + gap) ** 2;
  const minimum = (medium + huge + gap) ** 2;
  const quadrants: Vec[][] = [];
  if (span >= 0) {
    for (let quadrant = 0; quadrant < 4; quadrant++) {
      const anchors: Vec[] = [];
      for (const corner of QUADRANT_CORNERS) {
        const point = {
          radius: medium,
          x: origin.x + (quadrant % 2) * section + inset + corner.x * span,
          y: origin.y + Math.floor(quadrant / 2) * section + inset + corner.y * span,
        };
        if (!blocked(point)) {
          anchors.push(point);
        }
      }
      quadrants.push(anchors);
    }
  }
  const capacity = (anchors: readonly Vec[]) => {
    if (span ** 2 >= separation) {
      return anchors.length;
    }
    return anchors.some((a) =>
      anchors.some((b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 >= separation),
    )
      ? 2
      : Number(anchors.length > 0);
  };
  const reserve = Math.min(
    requested,
    quadrants.reduce((sum, anchors) => sum + capacity(anchors), 0),
  );
  if (reserve === 0) {
    return () => true;
  }
  return (point) => {
    let available = 0;
    for (const anchors of quadrants) {
      available += capacity(
        anchors.filter((at) => (point.x - at.x) ** 2 + (point.y - at.y) ** 2 >= minimum),
      );
      if (available >= reserve) {
        return true;
      }
    }
    return false;
  };
}

/**
 * A static rock uses the first clear seeded position in its quadrant's lane-free box, or
 * anywhere in the chunk without lanes. Ordinary slots check corners and midpoints before the
 * remaining uniform draws. A Huge footprint that cannot fit a quadrant uses the chunk interior
 * with its outer lanes intact.
 */
function placeRock(
  rules: SpawnRules,
  size: number,
  chunk: Chunk,
  next: Random,
  tries: number,
  shape: SpawnShape,
  layout: number | undefined,
  rotation: number,
  blocked: (at: Footprint) => { obstacle?: Footprint; rule: string } | undefined,
): { at?: Vec; rejected: string[] } | string {
  const { radius } = shape;
  const lane = rules.corridor;
  const inset = lane === undefined ? 0 : radius + lane;
  const wholeChunk = lane === undefined || (shape.size === "huge" && 2 * inset > size / 2);
  const section = wholeChunk ? size : size / 2;
  const sections = wholeChunk ? 1 : 4;
  const span = section - 2 * inset;
  if (span < 0) {
    return SPAWN_RULE.corridor;
  }
  const rejected: string[] = [];
  const scan = layout !== undefined && lane !== undefined;
  const corners = scan ? sections * QUADRANT_CORNERS.length : 0;
  const midpoints = scan ? sections * QUADRANT_MIDPOINTS.length : 0;
  const start = layout ?? 0;
  const jitter = Math.min(span, rules.gap / 20);
  const boundaryTries = Math.min(tries, corners + midpoints);
  const tangentLimit = tries - boundaryTries;
  const tangents: Vec[] = [];
  for (let attempt = 0; attempt < tries; attempt++) {
    if (attempt >= boundaryTries && attempt - boundaryTries < tangents.length) {
      const at = tangents[attempt - boundaryTries]!;
      const hit = blocked({ ...at, radius });
      if (!hit) {
        return { at, rejected };
      }
      rejected.push(hit.rule);
      continue;
    }
    let quadrant: number;
    let x: number;
    let y: number;
    if (attempt < boundaryTries) {
      const offsets = attempt < corners ? QUADRANT_CORNERS : QUADRANT_MIDPOINTS;
      const candidate =
        ((attempt < corners ? attempt : attempt - corners) + rotation) %
        (sections * offsets.length);
      const offset = offsets[(candidate + start) % offsets.length]!;
      quadrant = (Math.floor(candidate / offsets.length) + start) % sections;
      x = offset.x * (span - jitter) + next() * jitter;
      y = offset.y * (span - jitter) + next() * jitter;
    } else {
      quadrant = wholeChunk ? 0 : Math.floor(next() * sections);
      x = next() * span;
      y = next() * span;
    }
    const left = chunk.origin.x + (quadrant % 2) * section + inset;
    const top = chunk.origin.y + Math.floor(quadrant / 2) * section + inset;
    const at = { x: left + x, y: top + y };
    const hit = blocked({ ...at, radius });
    if (!hit) {
      return { at, rejected };
    }
    rejected.push(hit.rule);
    if (hit.obstacle && attempt < boundaryTries && tangents.length < tangentLimit) {
      const other = hit.obstacle;
      const distance = radius + other.radius + rules.gap + EPSILON;
      // Keep the sampled coordinate along the wall. Slide the other coordinate to the
      // obstacle's clearance circle, using the remaining candidate budget for these points.
      for (const axis of ["x", "y"] as const) {
        const across = axis === "x" ? "y" : "x";
        const fixed = at[across] - other[across];
        const radial = Math.sqrt(Math.max(0, distance ** 2 - fixed ** 2));
        for (const side of at[axis] < other[axis] ? [-1, 1] : [1, -1]) {
          const point = { ...at, [axis]: other[axis] + side * radial };
          if (
            point.x >= left &&
            point.x <= left + span &&
            point.y >= top &&
            point.y <= top + span &&
            tangents.length < tangentLimit
          ) {
            tangents.push(point);
          }
        }
      }
    }
  }
  return { rejected };
}

/** Line spacing between neighbouring members: their spacing, or wider for hulls plus the gap. */
function lineSpacing(gap: number, target: EnemyTarget): number {
  return Math.max(target.spacing, 2 * target.radius + gap);
}

/**
 * Escort ring radius: the escort ring, or wider so each escort keeps the gap from its leader and
 * from its neighbours on the ring.
 */
function escortRing(gap: number, leader: number, escort: EscortTarget): number {
  const neighbours =
    escort.perLeader > 1
      ? (2 * escort.radius + gap) / (2 * Math.sin(Math.PI / escort.perLeader))
      : 0;
  return Math.max(escort.ring, leader + escort.radius + gap, neighbours);
}

/**
 * The farthest any group's member or escort footprint can reach from its anchor, over every
 * band's enemy targets at their largest size.
 */
export function enemyGroupReach(rules: SpawnRules): number {
  let reach = 0;
  for (const target of rules.bands.flatMap((band) => band.enemies)) {
    const line = ((target.groupSize[1] - 1) / 2) * lineSpacing(rules.gap, target);
    const escort = target.escorts;
    reach = Math.max(
      reach,
      line + target.radius,
      escort ? line + escortRing(rules.gap, target.radius, escort) + escort.radius : 0,
    );
  }
  return reach;
}

/**
 * A whole group at an anchor: members on a line centred on it, each pair of neighbours their
 * spacing or two footprints plus the gap apart, and each leader's escorts evenly on its
 * `escortRing` from `phase`.
 */
function groupFormation(
  gap: number,
  chunk: Chunk,
  group: string,
  target: EnemyTarget,
  members: number,
  anchor: Vec,
  phase: number,
): SpawnPlacement[] {
  const formation: SpawnPlacement[] = [];
  const radii = Array.from(
    { length: members },
    (_, member) => target.memberRadius?.(chunk.key, member) ?? target.radius,
  );
  const steps = radii
    .slice(1)
    .map((radius, index) => Math.max(target.spacing, radii[index]! + radius + gap));
  let offset = -steps.reduce((sum, step) => sum + step, 0) / 2;
  for (let member = 0; member < members; member++) {
    const radius = radii[member]!;
    const leader: SpawnPlacement = {
      archetype: target.kind,
      category: "enemy",
      chunk: chunk.key,
      group,
      id: `${group}:${member}`,
      kind: target.kind,
      radius,
      x: anchor.x + offset,
      y: anchor.y,
    };
    offset += steps[member] ?? 0;
    formation.push(leader);
    const escort = target.escorts;
    if (!escort) {
      continue;
    }
    const ring = escortRing(gap, radius, escort);
    const stations = escort.perLeader;
    for (let station = 0; station < stations; station++) {
      const angle = 2 * Math.PI * (phase + station / stations);
      formation.push({
        archetype: escort.archetype,
        category: "enemy",
        chunk: chunk.key,
        group,
        id: `${group}:${member}:escort:${station}`,
        kind: escort.kind,
        leader: leader.id,
        radius: escort.radius,
        x: leader.x + Math.cos(angle) * ring,
        y: leader.y + Math.sin(angle) * ring,
      });
    }
  }
  return formation;
}

/**
 * A group's anchor: beside the nearest site within reach, at the target's share, or as seeded.
 * A gathering target always draws its angle and share roll, so its streams keep one shape.
 */
function gathered(
  rules: SpawnRules,
  region: SpawnRegion,
  target: EnemyTarget,
  next: Random,
  seeded: Vec,
): Vec {
  const gather = target.gather;
  if (!gather) {
    return seeded;
  }
  const angle = next() * 2 * Math.PI;
  const roll = next();
  let nearest: Vec | undefined;
  for (const site of region.sites?.[gather.site] ?? []) {
    const delta = distanceTo(rules, seeded, site);
    const distance = Math.hypot(delta.x, delta.y);
    if (
      distance <= gather.reach &&
      (!nearest || distance < Math.hypot(nearest.x - seeded.x, nearest.y - seeded.y))
    ) {
      nearest = { x: seeded.x + delta.x, y: seeded.y + delta.y };
    }
  }
  return nearest && roll < gather.share
    ? {
        x: nearest.x + Math.cos(angle) * gather.distance,
        y: nearest.y + Math.sin(angle) * gather.distance,
      }
    : seeded;
}

/** Whether a group's own members and escorts fit the band's admission. */
function admitted(
  rules: SpawnRules,
  band: SpawnBand,
  formation: readonly SpawnPlacement[],
): boolean {
  const admission = rules.admission;
  const local = band.admission;
  if (!admission || !local) {
    return true;
  }
  const capitals = formation.filter((member) => member.archetype === admission.capital).length;
  const cap = local.cap + (capitals > 0 ? admission.allowance : 0);
  return (
    formation.length <= cap &&
    new Set(formation.map((member) => member.archetype)).size <= local.archetypes &&
    capitals <= admission.maxCapitals
  );
}

/**
 * Rocks one chosen rock moves on average among `rocks`, the free source rocks of its chunk:
 * itself, plus its mean pull when it leads a cluster, each size capped by the rocks within the
 * cluster radius of the chosen one. With no rocks, a pull is never capped.
 */
export function rocksPerChoice(target: MovingTarget, rocks: readonly Vec[]): number {
  const cluster = target.cluster;
  if (!cluster) {
    return 1;
  }
  const [least, most] = cluster.size;
  const pull = (near: number) => {
    let total = 0;
    for (let size = least; size <= most; size++) {
      total += Math.min(size, near);
    }
    return total / (most - least + 1);
  };
  const near = rocks.map(
    (rock) =>
      rocks.filter(
        (other) =>
          other !== rock && Math.hypot(other.x - rock.x, other.y - rock.y) <= cluster.radius,
      ).length,
  );
  const mean = near.length
    ? near.reduce((sum, count) => sum + pull(count), 0) / near.length
    : pull(Infinity);
  return 1 + cluster.share * mean;
}

/** The rule of the first path zone a moving rock's footprint touches over `seconds` at `motion`. */
function pathBlocked(
  rules: SpawnRules,
  region: SpawnRegion,
  rock: SpawnPlacement,
  motion: Vec,
  seconds: number,
): string | undefined {
  const end = { x: rock.x + motion.x * seconds, y: rock.y + motion.y * seconds };
  return region.exclusions.find(
    (zone) =>
      zone.applies.includes("path") &&
      zoneGap(rules, rock.radius, zone.shape, rock, end) < rock.radius,
  )?.rule;
}

/** The first rule any member breaks, against placed footprints and the group's own members. */
function formationBlocked(
  rules: SpawnRules,
  formation: readonly SpawnPlacement[],
  blocked: (at: Footprint) => string | undefined,
): string | undefined {
  for (const [index, member] of formation.entries()) {
    const rule =
      blocked(member) ??
      (formation
        .slice(0, index)
        .some(
          (other) =>
            Math.hypot(other.x - member.x, other.y - member.y) <
            other.radius + member.radius + rules.gap - EPSILON,
        )
        ? SPAWN_RULE.overlap
        : undefined);
    if (rule) {
      return rule;
    }
  }
  return undefined;
}
