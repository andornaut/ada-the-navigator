import {
  isFraction,
  isNonnegative,
  isNonnegativeSafeInteger,
} from "@andornaut/game-kit/runtime/json";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import {
  chance,
  chanceRound,
  type Random,
  randomInt,
  randomPick,
  randomStream,
  shuffled,
  weightedPick,
} from "@andornaut/game-kit/runtime/random";
import { containsPoint, segmentDistance } from "@andornaut/game-kit/runtime/rect";

import type { AsteroidSize } from "../../../data/asteroidCatalog.ts";
import type { Vec } from "../../../data/types.ts";
import { placedRockCrystals } from "../../asteroids.ts";
import {
  nearestImage,
  periodicWorldGrid,
  worldCell,
  worldCellKey,
  type WorldGrid,
  wrappedDelta,
} from "../../world/index.ts";
import { type EnemyTarget, formationReach, groupFormation } from "./enemyFormation.ts";
import {
  clumpCentre,
  clumpOverhang,
  clumpRequests,
  clumpRing,
  hugeLeavesRoom,
  largestRock,
  placeRock,
  ROCK_ARRANGEMENTS,
  shareDepth,
  slotVariant,
} from "./rockPlacement.ts";
import { EPSILON, type Footprint, SpatialIndex } from "./spatialIndex.ts";
import {
  type Chunk,
  type ClumpTarget,
  type EnemyLattice,
  type ExclusionShape,
  type ExclusionZone,
  type LatticeDraw,
  type MovingTarget,
  type RockTarget,
  SPAWN_RULE,
  type SpawnBand,
  type SpawnCategory,
  type SpawnPass,
  type SpawnPlacement,
  type SpawnPlan,
  type SpawnReport,
  type SpawnRules,
  type SpawnSeeds,
  type SpawnShape,
  type SpawnUnit,
  type SpeedRange,
} from "./types.ts";

export type { EnemyTarget } from "./enemyFormation.ts";
export { clumpDepth, ROCK_ARRANGEMENTS } from "./rockPlacement.ts";
export type {
  BandAdmission,
  ClumpTarget,
  ClusterTarget,
  EnemyLattice,
  ExclusionShape,
  ExclusionZone,
  KindReport,
  LatticeDraw,
  MovingTarget,
  RockTarget,
  SpawnAdmission,
  SpawnBand,
  SpawnCategory,
  SpawnMotion,
  SpawnPass,
  SpawnPlacement,
  SpawnPlan,
  SpawnReport,
  SpawnRules,
  SpawnSeeds,
  SpawnShape,
  SpawnUnit,
  SpeedRange,
} from "./types.ts";
export { SPAWN_RULE } from "./types.ts";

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

/** A chunk's rock layer as a memo keeps it. */
interface KeptLayer {
  /** The states of the layers it was planned from. */
  readonly from: readonly object[];
  /** The chunk's origin in the region that planned it, which may be another image's. */
  readonly origin: Vec;
  /** Whether a zone that joined or left since meets a rock it tried. */
  readonly stale: boolean;
  /** One object for as long as every later plan of the layer places the same rocks. */
  readonly state: object;
  /** Each rock it tried against the zones: x, y and radius in turn, from the chunk's origin. */
  readonly tried: readonly number[];
  /** The layer as planned, with the chunk's origin at `origin`. */
  readonly value: unknown;
}

/** A chunk's memoized rock layers. */
interface MemoRecord {
  /** The chunk's canonical cell. */
  readonly cell: Vec;
  /** The enemy footprints the chunk's own rocks meet. */
  readonly env: string;
  readonly layers: Map<string, KeptLayer>;
}

/** A region's chunks, zones and sites, by which a warming plan's layers know their region. */
const regionSignatures = new WeakMap<SpawnRegion, string>();
function regionSignature(region: SpawnRegion): string {
  let signature = regionSignatures.get(region);
  if (signature === undefined) {
    const { cell, columns, exclusions, report, rows, sites } = region;
    signature = JSON.stringify([cell, columns, rows, report, exclusions, sites]);
    regionSignatures.set(region, signature);
  }
  return signature;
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
 * A layer depends on the zones its tried rocks meet, the enemy footprints near it and the layers
 * it is planned from, so a region reuses it while those stay the same and plans the rest again;
 * the result equals planning without it.
 */
export class SpawnMemo {
  private key:
    | {
        readonly encounter: number;
        readonly periodCells: number | undefined;
        readonly rules: SpawnRules;
        readonly world: number;
      }
    | undefined;
  private readonly records = new Map<string, MemoRecord>();
  /** A warming plan's layers, in its region's frame, for the next plan of that region. */
  private warm: { readonly layers: Map<string, unknown>; readonly signature: string } | undefined;
  /** The last region's zones that apply to rocks, by signature. */
  private zones: ReadonlyMap<string, ExclusionZone> | undefined;

  /** A copy without warmed layers that later regions change apart from this memo. */
  clone(): SpawnMemo {
    const copy = new SpawnMemo();
    copy.key = this.key;
    copy.zones = this.zones;
    for (const [key, record] of this.records) {
      copy.records.set(key, { ...record, layers: new Map(record.layers) });
    }
    return copy;
  }

  /**
   * The layers a warming plan of this region left, begun when `warming` finds none. A plan that
   * is not warming takes them, so no later plan reads them.
   */
  layersFor(region: SpawnRegion, warming: boolean): Map<string, unknown> | undefined {
    const signature = regionSignature(region);
    let warm = this.warm?.signature === signature ? this.warm : undefined;
    if (warming) {
      warm ??= { layers: new Map(), signature };
    }
    this.warm = warming ? warm : undefined;
    return warm?.layers;
  }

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
      this.warm = undefined;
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

/** A named input with the test that rejects it, run only when every earlier one passed. */
type Check = readonly [subject: string, rejected: () => boolean];

const firstRejected = (checks: readonly Check[]): string | undefined =>
  checks.find(([, rejected]) => rejected())?.[0];

/** The first rejected clump setting among one band's clump targets, or undefined. */
function rejectedClump(targets: readonly RockTarget[]): string | undefined {
  if (targets.length > 1) {
    return "more than one clump in a band";
  }
  for (const { clump, shapes } of targets) {
    const { chance, counts, gap, radius, scattered, sizes, spillNeighbours } = clump!;
    const weights = Object.values(sizes);
    const max = Math.max(...counts);
    const rejected = firstRejected([
      ["clump.chance", () => !isFraction(chance)],
      ["clump.scattered", () => !isFraction(scattered)],
      [
        "clump.counts",
        () =>
          !counts.length ||
          counts.some((count) => !Number.isSafeInteger(count) || count < 3 || count > 8),
      ],
      ["clump.gap", () => !isNonnegative(gap)],
      ["clump.radius", () => !isNonnegative(radius)],
      [
        "clump.spillNeighbours",
        () => !isNonnegativeSafeInteger(spillNeighbours) || spillNeighbours > 8,
      ],
      [
        "clump.sizes weights",
        () =>
          !weights.every(isFraction) ||
          Math.abs(weights.reduce((sum, weight) => sum + weight, 0) - 1) > EPSILON ||
          sizes.small + sizes.medium <= 0,
      ],
      [
        "clump.sizes against clump.counts",
        () => max * sizes.huge >= 1 || max * sizes.large > 2 * (1 - max * sizes.huge),
      ],
      [
        "clump.sizes without a shape",
        () =>
          Object.entries(sizes).some(
            ([size, weight]) => weight > 0 && !shapes.some((shape) => shape.size === size),
          ),
      ],
    ]);
    if (rejected) {
      return rejected;
    }
  }
  return undefined;
}

function validate(rules: SpawnRules, region: SpawnRegion): void {
  const counts = [region.columns, region.rows, region.cell.x, region.cell.y];
  const tries = rules.bands.flatMap((band) =>
    [...band.enemies, ...band.rocks].map((target) => target.tries),
  );
  const clumps = rules.bands.map((band) => band.rocks.filter((target) => target.clump));
  let rejected: string | undefined;
  for (const targets of clumps) {
    rejected = rejectedClump(targets);
    if (rejected) {
      break;
    }
  }
  rejected ??= firstRejected([
    [
      "moving speed",
      () =>
        rules.bands.some((band) =>
          band.moving.some((target) =>
            Object.values(target.speed).some(
              ([least, most]) => !(Number.isFinite(most) && least >= 0 && least <= most),
            ),
          ),
        ),
    ],
    ["region columns, rows and cell", () => !counts.every(Number.isSafeInteger)],
    ["tries", () => !tries.every((count) => Number.isSafeInteger(count) && count >= 1)],
    ["region columns and rows", () => region.columns < 0 || region.rows < 0],
    [
      "gap, search, corridor and blend",
      () => ![rules.gap, rules.search, rules.corridor ?? 0, rules.blend ?? 0].every(isNonnegative),
    ],
    [
      "lattice",
      () =>
        rules.lattice !== undefined &&
        !(
          rules.lattice.cell > 0 &&
          rules.lattice.spacing >= 0 &&
          rules.lattice.spacing <= rules.lattice.cell &&
          rules.lattice.occupancy >= 0 &&
          rules.lattice.occupancy <= 1
        ),
    ],
    [
      "bands",
      () =>
        !rules.bands.length ||
        rules.bands[0]!.from !== 0 ||
        rules.bands.some((band, index) => index > 0 && band.from <= rules.bands[index - 1]!.from),
    ],
    [
      "order",
      () =>
        rules.order.length !== 3 ||
        !(["enemies", "moving", "rocks"] as const).every((pass) => rules.order.includes(pass)) ||
        rules.order.indexOf("moving") < rules.order.indexOf("rocks"),
    ],
  ]);
  if (rejected) {
    throw new RangeError(`Invalid spawn rules or region: ${rejected}`);
  }
}

function distanceTo(rules: SpawnRules, a: Vec, b: Vec): Vec {
  return rules.worldSide === undefined
    ? { x: b.x - a.x, y: b.y - a.y }
    : wrappedDelta(rules.worldSide, a, b);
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
 * Distance from a point to a zone's edge, negative inside. Callers only compare it with
 * `within`, so for a path zone whose bounding box already lies at least `within` beyond its half
 * width, the box's distance stands in for the exact one.
 */
function zoneGap(rules: SpawnRules, within: number, shape: ExclusionShape, from: Vec): number {
  if (shape.kind === "disc") {
    const delta = distanceTo(rules, shape, from);
    return Math.hypot(delta.x, delta.y) - shape.radius;
  }
  const first = shape.points[0];
  if (!first) {
    return Infinity;
  }
  const at =
    rules.worldSide === undefined ? from : nearestImage(rules.worldSide, first, from).point;
  const box = boundsOf(shape.points);
  const outside = (low: number, high: number, value: number) =>
    Math.max(0, low - value, value - high);
  // The point's gap to the points' box never exceeds its distance to any of their segments.
  const floor =
    Math.hypot(outside(box.minX, box.maxX, at.x), outside(box.minY, box.maxY, at.y)) -
    shape.halfWidth;
  if (floor - EPSILON >= within) {
    return floor;
  }
  let nearest = Infinity;
  for (let index = 1; index < shape.points.length; index++) {
    const a = shape.points[index - 1]!;
    const b = shape.points[index]!;
    // A segment whose box lies no nearer than the nearest segment so far cannot be nearer.
    if (
      outside(Math.min(a.x, b.x), Math.max(a.x, b.x), at.x) >= nearest ||
      outside(Math.min(a.y, b.y), Math.max(a.y, b.y), at.y) >= nearest
    ) {
      continue;
    }
    nearest = Math.min(nearest, segmentDistance(a, b, at));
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
  const report = region.report;
  const reportBounds = report
    ? { height: report.rows, width: report.columns, x: report.cell.x, y: report.cell.y }
    : undefined;
  const list: Chunk[] = [];
  for (let column = 0; column < region.columns; column++) {
    for (let row = 0; row < region.rows; row++) {
      const cell = { x: region.cell.x + column, y: region.cell.y + row };
      const origin = { x: cell.x * grid.pitch + grid.phase, y: cell.y * grid.pitch + grid.phase };
      const centre = { x: origin.x + grid.pitch / 2, y: origin.y + grid.pitch / 2 };
      const counted = !reportBounds || containsPoint(reportBounds, cell.x, cell.y);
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
  return planned(rules, seeds, region, draw)!;
}

/**
 * Plans the rock layers `planRegion` would keep in the region's memo, at most `layers` of them,
 * and returns whether none remain. `planRegion` of the same region then finds them there and
 * plans the same rocks. Each call starts the rock pass again and reads the layers kept so far;
 * with no layers it only records the region in the memo.
 */
export function warmRegion(
  rules: SpawnRules,
  seeds: SpawnSeeds,
  region: SpawnRegion,
  layers: number,
): boolean {
  return planned(rules, seeds, region, undefined, layers) !== undefined;
}

/** Ends a warming plan that has kept its share of layers. */
const WARMED = Symbol("warmed");

/** The region's plan; warming, only its rock pass, or undefined once `warm` layers are kept. */
function planned(
  rules: SpawnRules,
  seeds: SpawnSeeds,
  region: SpawnRegion,
  draw?: LatticeDraw,
  warm?: number,
): SpawnPlan | undefined {
  validate(rules, region);
  const grid = periodicWorldGrid(rules, rules.chunkSize);
  const size = grid.pitch;
  let records = region.memo?.recordsFor(rules, seeds, grid.periodCells);
  // The rock layers by chunk. A warming plan leaves them in the memo, where its later calls and
  // the region's next plan read them as planned, before the memo stores them by chunk origin.
  // They also read the region's chunks and their insets, which the memo has recorded.
  const layers =
    (draw ? undefined : region.memo?.layersFor(region, warm !== undefined)) ??
    new Map<string, unknown>();
  const layer = <T>(name: string) =>
    getOrInsertComputed(name, () => new Map<string, T>(), layers) as Map<string, T>;
  const insets = layer<number>("insets");
  const area = getOrInsertComputed(
    "area",
    () => chunks(rules, grid, region),
    layers,
  ) as readonly Chunk[];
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
            segmentDistance(a, b, at) - shape.halfWidth < reach;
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
  // enemy footprints its own rocks meet. A layer depends on the chunks within its radius alone:
  // it is reused, and kept, only where all of them are recorded in this region.
  const ring = clumpRing(rules);
  const radii = {
    base: 2 * ring,
    clump: ring,
    fits: 2 * ring,
    statics: 0,
  } as const;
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
  // Layers planned and kept in the memo.
  let plans = 0;
  // Ends a warming plan at its share of layers, once the layer planned since `before` is in place.
  const keepSince = (before: number) => {
    if (warm !== undefined && plans > before && plans >= warm) {
      throw WARMED;
    }
  };
  let recorded = false;
  const record = () => {
    if (recorded || !records) {
      return;
    }
    recorded = true;
    if (layers.has("recorded")) {
      return;
    }
    layers.set("recorded", true);
    const enemyRing = Math.ceil((enemyGroupReach(rules) + rules.gap) / size);
    const envs = new Map<string, string>();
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
        layers.delete("recorded");
        return;
      }
      envs.set(chunk.key, env);
      insets.set(cellName(chunk), inset);
      if (records.get(chunk.key)?.env !== env) {
        records.set(chunk.key, { cell: worldCell(grid, chunk.cell), env, layers: new Map() });
      }
    }
    // A zone that applies to rocks and joins or leaves the region's zones changes the layers that
    // tried a rock where it is; every other tried rock passes or fails as before.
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
    for (const { cell, layers: known } of altered.length ? records.values() : []) {
      const origin = { x: cell.x * size + grid.phase, y: cell.y * size + grid.phase };
      const centre = { x: origin.x + size / 2, y: origin.y + size / 2 };
      const near = altered.filter((zone) => reachesChunk(zone, centre));
      if (!near.length) {
        continue;
      }
      for (const [name, kept] of known) {
        if (
          !kept.stale &&
          near.some(
            (zone) =>
              (name === "statics" &&
                rules.openArea &&
                openShare(rules, [zone], "rock", size, origin) < 1) ||
              meetsTried(zone, kept.tried, origin),
          )
        ) {
          known.set(name, { ...kept, stale: true });
        }
      }
    }
  };
  // The short way from one coordinate to another.
  const shortest = (from: number, to: number) =>
    side === undefined ? to - from : to - from - Math.round((to - from) / side) * side;
  // Whether a zone comes within reach of the rocks of the chunk around `centre`.
  const reachesChunk = ({ shape }: ExclusionZone, centre: Vec): boolean => {
    if (shape.kind === "disc") {
      const reach = reaches.clump + shape.radius;
      const x = shortest(centre.x, shape.x);
      const y = shortest(centre.y, shape.y);
      return x * x + y * y < reach * reach;
    }
    return zoneGap(rules, reaches.clump, shape, centre) < reaches.clump;
  };
  // Whether a zone meets one of the rocks tried in a chunk.
  const meetsTried = ({ shape }: ExclusionZone, tried: readonly number[], origin: Vec): boolean => {
    // A disc's centre from the chunk's origin, by the image nearest the chunk.
    const disc = shape.kind === "disc" && {
      radius: shape.radius,
      x: shortest(origin.x + size / 2, shape.x) + size / 2,
      y: shortest(origin.y + size / 2, shape.y) + size / 2,
    };
    for (let index = 0; index < tried.length; index += 3) {
      const x = tried[index]!;
      const y = tried[index + 1]!;
      const radius = tried[index + 2]!;
      if (
        disc
          ? (x - disc.x) ** 2 + (y - disc.y) ** 2 < (radius + disc.radius) ** 2
          : zoneGap(rules, radius, shape, { x: origin.x + x, y: origin.y + y }) < radius
      ) {
        return true;
      }
    }
    return false;
  };
  // A chunk's record where every chunk within `radius` is recorded in this region.
  const memoOf = (chunk: Chunk, radius: number) =>
    records && (insets.get(cellName(chunk)) ?? -1) >= radius ? records.get(chunk.key) : undefined;
  const moved = (by: Vec, placement: SpawnPlacement): SpawnPlacement => ({
    ...placement,
    x: placement.x + by.x,
    y: placement.y + by.y,
  });
  // The rocks the layer being planned tried against the zones.
  let tried: number[] = [];
  // The rule of the first zone that a rock tried in a chunk meets.
  const zoneRule = (chunk: Chunk, use: "clump" | "slot", at: Footprint): string | undefined => {
    tried.push(at.x - chunk.origin.x, at.y - chunk.origin.y, at.radius);
    return excludedBy(rules, zonesNear(chunk, use), "rock", at);
  };
  // A chunk's layer: the memo's while its tried rocks meet the same zones and the layers it is
  // planned from keep their states, or planned again. One that `places` the same rocks as before
  // keeps its state, so the layers planned from it stay.
  const recall = <T>(
    chunk: Chunk,
    name: string,
    radius: number,
    layer: {
      readonly from: () => readonly object[];
      readonly move: (by: Vec, value: T) => T;
      readonly places?: (value: T) => unknown;
      readonly plan: () => T;
    },
  ): T => {
    const memo = memoOf(chunk, radius);
    if (!memo) {
      return layer.plan();
    }
    const from = layer.from();
    const known = memo.layers.get(name);
    // The kept layer in this region's frame. It moves only from another image of the chunk, so it
    // otherwise gives the positions of a new plan to the last digit.
    const kept = () => {
      const { origin, value } = known!;
      return origin.x === chunk.origin.x && origin.y === chunk.origin.y
        ? (value as T)
        : layer.move({ x: chunk.origin.x - origin.x, y: chunk.origin.y - origin.y }, value as T);
    };
    if (
      known &&
      !known.stale &&
      known.from.length === from.length &&
      known.from.every((state, index) => state === from[index])
    ) {
      return kept();
    }
    tried = [];
    const value = layer.plan();
    const same =
      known &&
      layer.places &&
      JSON.stringify(layer.places(kept())) === JSON.stringify(layer.places(value));
    plans++;
    const state = same ? known.state : {};
    memo.layers.set(name, { from, origin: chunk.origin, stale: false, state, tried, value });
    return value;
  };
  // The state of a chunk's layer that `recall` has returned.
  const stateOf = (chunk: Chunk, name: string): object =>
    records!.get(chunk.key)!.layers.get(name)!.state;
  const placesOf = (placed: readonly SpawnPlacement[]) =>
    placed.map(({ radius, x, y }) => [x, y, radius]);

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
      const rule = zoneRule(chunk, "slot", at);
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
  const statics = layer<ReadonlyMap<string, Arranged>>("statics");
  const staticsOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    let kinds = statics.get(name);
    if (!kinds) {
      const before = plans;
      kinds = recall<ReadonlyMap<string, Arranged>>(chunk, "statics", radii.statics, {
        from: () => [],
        move: (by, value) =>
          new Map(
            [...value].map(([kind, arranged]) => [
              kind,
              { ...arranged, placed: arranged.placed.map((rock) => moved(by, rock)) },
            ]),
          ),
        places: (value) => [...value.values()].map(({ placed }) => placesOf(placed)),
        plan: () => {
          const planned = new Map<string, Arranged>();
          const own = new SpatialIndex(Math.max(64, size / 4));
          for (const kind of kindsOf(rules, (band) => band.rocks)) {
            const target = chunk.band.rocks.find((rock) => rock.kind === kind);
            if (target?.shapes.length) {
              planned.set(kind, arrangeKind(chunk, kind, target, own));
            }
          }
          return planned;
        },
      });
      statics.set(name, kinds);
      keepSince(before);
    }
    return kinds;
  };

  // The chunks within a clump's ring of a chunk, itself included.
  const rings = layer<readonly Chunk[]>("rings");
  const around = (chunk: Chunk): readonly Chunk[] =>
    getOrInsertComputed(
      cellName(chunk),
      () => {
        const chunks: Chunk[] = [];
        for (let dx = -ring; dx <= ring; dx++) {
          for (let dy = -ring; dy <= ring; dy++) {
            chunks.push(chunkAt({ x: chunk.cell.x + dx, y: chunk.cell.y + dy }));
          }
        }
        return chunks;
      },
      rings,
    );

  // A chunk's clump around the scattered and feature rocks of every chunk it can reach, or
  // undefined without one. Each rock takes the first of its tries, uniform in the clump's disc,
  // that keeps its footprint plus half the gap inside the clump's share of space beside every
  // neighbouring clump's centre and clears the clump's earlier rocks, zones and enemy footprints.
  // It depends on no spill, so a neighbour's spill can place around it.
  // A chunk's clump centre in the region's frame, or undefined without a clump.
  const centres = layer<Vec | undefined>("centres");
  const centreOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    if (!centres.has(name)) {
      const clump = chunk.band.rocks.find((rock) => rock.clump)?.clump;
      const offset = clump && clumpCentre(seeds.world, size, clump, chunk.key);
      centres.set(name, offset && { x: chunk.origin.x + offset.x, y: chunk.origin.y + offset.y });
    }
    return centres.get(name);
  };
  // The chunks whose scattered and feature rocks a chunk's clump can reach.
  const besideClump = (chunk: Chunk, target: RockTarget, centre: Vec): Chunk[] => {
    const largest = Math.max(...target.shapes.map((shape) => shape.radius));
    const reach = target.clump!.radius + 2 * largest + rules.gap;
    return around(chunk).filter((other) => {
      const gapX = Math.max(other.origin.x - centre.x, 0, centre.x - other.origin.x - size);
      const gapY = Math.max(other.origin.y - centre.y, 0, centre.y - other.origin.y - size);
      return Math.hypot(gapX, gapY) < reach;
    });
  };
  const clumps = layer<PlannedClump | undefined>("clumps");
  const planClump = (chunk: Chunk): PlannedClump | undefined => {
    const target = chunk.band.rocks.find((rock) => rock.clump);
    const clump = target?.clump;
    const centre = centreOf(chunk);
    if (!target || !clump || !centre) {
      return undefined;
    }
    const kind = clump.kind;
    const count = randomPick(stream(seeds.world, kind, chunk, "count"), clump.counts);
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
    const rivals = around(chunk).flatMap((other) => {
      const rival = other.key === chunk.key ? undefined : centreOf(other);
      return rival ? [rival] : [];
    });
    const nearby = new SpatialIndex(Math.max(64, size / 4));
    for (const other of besideClump(chunk, target, centre)) {
      for (const arranged of staticsOf(other).values()) {
        arranged.placed.forEach((placement) => nearby.add(placement));
      }
    }
    const next = stream(seeds.world, kind, chunk, "place");
    const drawn = clumpRequests(target, clump.sizes, next, count);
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
          : (zoneRule(chunk, "clump", at) ??
            ((own.overlap(clump.gap, at) ??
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
      const before = plans;
      const value = recall<PlannedClump | undefined>(chunk, "clump", radii.clump, {
        from: () => {
          const target = chunk.band.rocks.find((rock) => rock.clump);
          const centre = centreOf(chunk);
          return target && centre
            ? besideClump(chunk, target, centre).map((other) => {
                staticsOf(other);
                return stateOf(other, "statics");
              })
            : [];
        },
        move: (by, clump) =>
          clump && { ...clump, placed: clump.placed.map((rock) => moved(by, rock)) },
        places: (clump) =>
          clump && [
            placesOf(clump.placed),
            clump.dropped.map(({ shape, spawn }) => [shape.id, spawn]),
          ],
        plan: () => planClump(chunk),
      });
      clumps.set(name, value);
      keepSince(before);
    }
    return clumps.get(name);
  };
  // Spilled clump rocks. A chunk first places its own clump's rocks without room in its own
  // lanes, around its base: its scattered and feature rocks and every clump that can reach it.
  // A rock still without room tries up to `spillNeighbours` of the chunk's 8 neighbours in its
  // own seeded order and goes to the first whose base, with that neighbour's own spills, has
  // room for it there. Each chunk then places the rocks that chose it, largest first, at the
  // position found, or at a fresh one when an earlier arrival took that space. Every step is a
  // function of nearby chunks alone, so a chunk receives the same spills whichever chunk
  // generated first.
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
        const rule = zoneRule(chunk, "slot", at);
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
  // The chunks whose clumps can reach a chunk.
  const clumpsOnto = (chunk: Chunk): Chunk[] => {
    const reach = clumpOverhang(rules) + largestRock(rules) + rules.gap;
    return around(chunk).filter((other) => {
      const at = centreOf(other);
      if (!at) {
        return false;
      }
      const gapX = Math.max(chunk.origin.x - at.x, 0, at.x - chunk.origin.x - size);
      const gapY = Math.max(chunk.origin.y - at.y, 0, at.y - chunk.origin.y - size);
      return Math.hypot(gapX, gapY) < reach;
    });
  };
  // A chunk's scattered and feature rocks with the rocks of every clump that can reach it.
  const staticIndex = (chunk: Chunk) => {
    const index = new SpatialIndex(Math.max(128, size / 2));
    for (const arranged of staticsOf(chunk).values()) {
      arranged.placed.forEach((placement) => index.add(placement));
    }
    for (const other of clumpsOnto(chunk)) {
      clumpOf(other)?.placed.forEach((placement) => index.add(placement));
    }
    return index;
  };
  // The states of the layers in a chunk's static index.
  const states = layer<readonly object[]>("states");
  const staticStates = (chunk: Chunk): readonly object[] =>
    getOrInsertComputed(
      cellName(chunk),
      () => {
        staticsOf(chunk);
        return [
          stateOf(chunk, "statics"),
          ...clumpsOnto(chunk).map((other) => {
            clumpOf(other);
            return stateOf(other, "clump");
          }),
        ];
      },
      states,
    );
  // A chunk's base and its own spills: the base index holds both once its own spills are placed.
  const bases = layer<{
    // Built when first needed: a memoized base's neighbours read its leftovers alone.
    index?: SpatialIndex;
    leftovers: SpillRock[];
    placed: SpawnPlacement[];
    rejected: string[];
  }>("bases");
  const baseOf = (chunk: Chunk) => {
    const name = cellName(chunk);
    let base = bases.get(name);
    if (base) {
      return base;
    }
    const planned = clumpOf(chunk);
    const spill = (shape: SpawnShape, spawn: number): SpillRock => ({
      clump: planned!.clump,
      shape,
      source: chunk,
      spawn,
      tries: planned!.target.tries,
    });
    const before = plans;
    const kept = recall<{
      readonly leftovers: readonly { readonly shape: SpawnShape; readonly spawn: number }[];
      readonly placed: readonly SpawnPlacement[];
      readonly rejected: readonly string[];
    }>(chunk, "base", radii.base, {
      // The chunk's own clump, whose dropped rocks it places, is one of those that reach it.
      from: () => staticStates(chunk),
      move: (by, value) => ({ ...value, placed: value.placed.map((rock) => moved(by, rock)) }),
      plan: () => {
        const index = staticIndex(chunk);
        const leftovers: { shape: SpawnShape; spawn: number }[] = [];
        const placements: SpawnPlacement[] = [];
        const rejected: string[] = [];
        for (const { shape, spawn } of planned?.dropped ?? []) {
          const rock = spill(shape, spawn);
          const placed = placeSpill(chunk, rock, "own", [index]);
          if (typeof placed !== "string") {
            rejected.push(...placed.rejected);
          }
          if (typeof placed === "string" || !placed.at) {
            leftovers.push({ shape, spawn });
            continue;
          }
          const placement = spillPlacement(chunk, rock, placed.at);
          index.add(placement);
          placements.push(placement);
        }
        return { leftovers, placed: placements, rejected };
      },
    });
    base = {
      leftovers: kept.leftovers.map(({ shape, spawn }) => spill(shape, spawn)),
      placed: [...kept.placed],
      rejected: [...kept.rejected],
    };
    bases.set(name, base);
    keepSince(before);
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
  const landingIndexes = layer<SpatialIndex>("landingIndexes");
  const fits = layer<Vec | undefined>("fits");
  const fitIn = (chunk: Chunk, rock: SpillRock) => {
    const name = `${cellName(chunk)}:${spillKey(rock)}`;
    if (!fits.has(name)) {
      const before = plans;
      const at = recall<Vec | undefined>(
        chunk,
        `fit:${rock.source.key}:${rock.spawn}`,
        radii.fits,
        {
          from: () => staticStates(chunk),
          move: (by, value) => value && { x: value.x + by.x, y: value.y + by.y },
          plan: () => {
            const cell = cellName(chunk);
            let index = landingIndexes.get(cell);
            if (!index) {
              index = staticIndex(chunk);
              landingIndexes.set(cell, index);
            }
            const placed = placeSpill(chunk, rock, "fit", [index]);
            return typeof placed === "string" ? undefined : placed.at;
          },
        },
      );
      fits.set(name, at);
      keepSince(before);
    }
    return fits.get(name);
  };
  // The neighbour a leftover rock goes to, as an offset from its own chunk, and where it fits.
  const landings = layer<{ at: Vec; offset: Vec } | undefined>("landings");
  const landingOf = (rock: SpillRock) => {
    const name = spillKey(rock);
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
      landings.set(name, landing);
    }
    return landings.get(name);
  };
  // The neighbours' leftover rocks a chunk receives, placed largest first.
  const arrivals = layer<{ placed: SpawnPlacement[]; rejected: string[] }>("arrivals");
  const arrivalsOf = (chunk: Chunk) =>
    getOrInsertComputed(cellName(chunk), () => arrive(chunk), arrivals);
  const arrive = (chunk: Chunk) => {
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
    if (warm === 0) {
      throw WARMED;
    }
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
        const slots = getOrInsertComputed(chunk.key, () => [], rockSlots);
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
        // The group draws one heading and one speed fraction once, and each rock maps the
        // fraction across its own size's range. Its starting footprints are already clear; its
        // path is not checked.
        const move = (rocks: readonly SpawnPlacement[], next: Random) => {
          const heading = next() * 2 * Math.PI;
          const fraction = next();
          for (const rock of rocks) {
            const slot = slots.find((index) => placements[index] === rock)!;
            const velocity = launchVelocity(heading, fraction, target.speed[rock.size!]!);
            placements[slot] = {
              ...rock,
              moving: { clustered: rocks.length > 1, kind, velocity },
            };
            tally.deliver(kind);
          }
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
          if (cluster && chance(next, cluster.share)) {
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
    const escorts = target.escorts ?? [];
    const memberKey = target.escorts ? (draw?.memberKey ?? chunk.key) : chunk.key;
    // Keep the complement fixed across anchor retries and independent of placement draws.
    const escortRandom = stream(seeds.encounter, kind, chunk, `escorts:${group}:${memberKey}`);
    const escort =
      escorts.length > 1
        ? weightedPick(
            escortRandom,
            escorts,
            escorts.map(({ weight }) => weight),
          )
        : escorts[0];
    const stations = escort
      ? randomInt(escortRandom, escort.groupSize[0], escort.groupSize[1] + 1)
      : 0;
    const rejected: string[] = [];
    let formation: SpawnPlacement[] | undefined;
    for (let attempt = 0; attempt < target.tries && !formation; attempt++) {
      const anchor = anchorAt(attempt);
      const phase = next();
      // The drawn size, or the largest smaller size down to `smallest` the budget admits.
      let rule: string | undefined = SPAWN_RULE.admission;
      for (let count = members; count >= (target.smallest ?? members); count--) {
        const candidate = groupFormation(
          rules.gap,
          chunk.key,
          memberKey,
          group,
          target,
          escort,
          stations,
          count,
          anchor,
          phase,
        );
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
        const occupied = chance(next, lattice.occupancy);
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
  const within = (pass: SpawnPass) =>
    !neighbours || neighbours.includes(pass) ? area : area.filter((chunk) => chunk.counted);
  if (warm !== undefined) {
    try {
      rocks(within("rocks"));
    } catch (error) {
      if (error !== WARMED) {
        throw error;
      }
      return undefined;
    }
  } else {
    for (const pass of draw ? (["enemies"] as const) : rules.order) {
      passes[pass](within(pass));
    }
  }
  return { placements, report: reported.report() };
}

/**
 * The farthest any group's member or escort footprint can reach from its anchor, over every
 * band's enemy targets at their largest size.
 */
export function enemyGroupReach(rules: SpawnRules): number {
  return formationReach(
    rules.gap,
    rules.bands.flatMap((band) => band.enemies),
  );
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

/** Whether a group's own members fit the band's admission; its escorts never count. */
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
  const members = formation.filter((member) => member.leader === undefined);
  const capitals = members.filter((member) => member.archetype === admission.capital).length;
  const cap = local.cap + (capitals > 0 ? admission.allowance : 0);
  return (
    members.length <= cap &&
    new Set(members.map((member) => member.archetype)).size <= local.archetypes &&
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
