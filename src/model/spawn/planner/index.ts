import { isFraction, isNonnegative } from "@andornaut/game-kit/runtime/json";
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
  worldCellKey,
  type WorldGrid,
  wrappedDelta,
} from "../../world/index.ts";
import { type EnemyTarget, formationReach, groupFormation } from "./enemyFormation.ts";
import { EPSILON, type Footprint, overlapping } from "./footprints.ts";
import {
  clumpCentre,
  clumpRequests,
  hugeLeavesRoom,
  largestRock,
  placeRock,
  ROCK_ARRANGEMENTS,
  slotVariant,
} from "./rockPlacement.ts";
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

export { type EnemyTarget, formationReach, groupFormation } from "./enemyFormation.ts";
export { ROCK_ARRANGEMENTS } from "./rockPlacement.ts";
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

/** One kind's rocks in a chunk. */
interface Arranged {
  readonly count: number;
  readonly drops: string[];
  readonly placed: SpawnPlacement[];
  readonly rejected: string[];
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
    const { chance, counts, gap, radius, scattered, sizes } = clump!;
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
export function excludedBy(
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
 * Plans one region's asteroids and enemies from a seed, pass by pass in `rules.order`: whole enemy
 * groups, static rocks, and moving rocks chosen from the placed static rocks. A rock, or every
 * member and escort of a group, is accepted only where each footprint plus `gap` is clear of every
 * other rock's or group's and touches no applicable exclusion zone, within its target's `tries`
 * positions or group anchors; otherwise it is dropped whole and reported. Rocks and groups never
 * block each other. Every count and position comes from named streams per kind and chunk, so a
 * kind's requests never shift with another kind's draws. Rock and moving-rock streams use the
 * world seed and enemy streams the encounter seed. Stations and points of interest are not inputs
 * and never block.
 *
 * A chunk's rocks stay inside it and depend only on the chunk and its zones, so every chunk's rocks
 * keep the gap from each other's whatever order chunks are planned in, across wrap seams too.
 * Scattered and feature rocks keep out of the chunk's lanes. The chunk's clump is placed around
 * them, and a clump rock with no room spills into the lanes' quadrants under the slot rules.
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
  const occupied: Footprint[] = [];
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
      share = openShare(rules, zonesNear(chunk), category, size, chunk.origin);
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
    (overlapping(occupied, rules.gap, at) ? SPAWN_RULE.overlap : undefined);

  // The zones that a chunk's rocks can meet, so each check meets only those.
  const reach = (size * Math.SQRT2) / 2 + largestRock(rules);
  const nearZones = new Map<Chunk, readonly ExclusionZone[]>();
  const zonesNear = (chunk: Chunk): readonly ExclusionZone[] =>
    getOrInsertComputed(
      chunk,
      () => {
        const centre = { x: chunk.origin.x + size / 2, y: chunk.origin.y + size / 2 };
        return region.exclusions.filter(
          (zone) => zoneGap(rules, reach, zone.shape, centre) < reach,
        );
      },
      nearZones,
    );
  // What keeps a rock out of a place in its chunk's lanes, among the chunk's `placed` rocks.
  const rockBlocked = (chunk: Chunk, placed: readonly Footprint[], at: Footprint) => {
    const rule = excludedBy(rules, zonesNear(chunk), "rock", at);
    if (rule) {
      return { rule };
    }
    const obstacle = overlapping(placed, rules.gap, at);
    return obstacle ? { obstacle, rule: SPAWN_RULE.overlap } : undefined;
  };
  const rockPlacement = (
    chunk: Chunk,
    kind: string,
    spawn: number,
    shape: SpawnShape,
    at: Vec,
  ): SpawnPlacement => {
    const id = `${kind}:${chunk.key}:${spawn}`;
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

  // Places one kind's scattered or feature requests in a chunk, keeping clear of zones and
  // the chunk's own earlier rocks in `own`, which holds the admitted rocks after.
  const arrangeKind = (chunk: Chunk, kind: string, target: RockTarget, own: Footprint[]) => {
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
    const blockedAt = (at: Footprint) => rockBlocked(chunk, own, at);
    // Places the chunk's requests in one order from a fresh placement stream, adding each
    // admitted rock to `own` so later requests keep clear of it.
    const arrange = (sizes?: readonly AsteroidSize[]): Arranged => {
      const next = stream(seeds.world, kind, chunk, "place");
      const drawn = requests(next);
      const rank = (shape: SpawnShape) => (shape.size ? sizes!.indexOf(shape.size) : -1);
      // A stable sort keeps the larger variant first within each size.
      const ordered = sizes ? [...drawn!].sort((a, b) => rank(a.shape) - rank(b.shape)) : drawn;
      const result: Arranged = { count, drops: [], placed: [], rejected: [] };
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
                blockedAt,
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
            blockedAt(at) ??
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
        const placement = rockPlacement(chunk, kind, spawn, variant, placed.at);
        own.push(placement);
        result.placed.push(placement);
      }
      return result;
    };
    const earlier = own.length;
    let best = arrange();
    // A sized chunk that drops a request retries the other size orders and keeps the one
    // that admits the most, preferring the earlier order on a tie.
    if (packing && best.drops.length) {
      own.length = earlier;
      for (const sizes of ROCK_ARRANGEMENTS) {
        const other = arrange(sizes);
        own.length = earlier;
        if (other.placed.length > best.placed.length) {
          best = other;
        }
        if (!best.drops.length) {
          break;
        }
      }
      own.push(...best.placed);
    }
    return best;
  };
  // A chunk's clump, or undefined without one, and its rocks without room, which spill. Each rock
  // takes the first of its tries, uniform in the part of the clump's disc inside the chunk, that
  // clears the zones and the chunk's rocks in `own`, which holds the admitted rocks after.
  const arrangeClump = (chunk: Chunk, target: RockTarget, clump: ClumpTarget, own: Footprint[]) => {
    const offset = clumpCentre(seeds.world, size, clump, chunk.key);
    if (!offset) {
      return undefined;
    }
    const { kind, spill } = clump;
    const count = randomPick(stream(seeds.world, kind, chunk, "count"), clump.counts);
    const clumped: Arranged = { count, drops: [], placed: [], rejected: [] };
    const next = stream(seeds.world, kind, chunk, "place");
    const left: { shape: SpawnShape; spawn: number }[] = [];
    for (const { shape, spawn } of clumpRequests(target, clump.sizes, next, count)) {
      const inset = shape.radius + rules.gap / 2;
      let rule: string | undefined;
      let placed: Vec | undefined;
      for (let attempt = 0; attempt < target.tries && !placed; attempt++) {
        const x = inset + next() * (size - 2 * inset);
        const y = inset + next() * (size - 2 * inset);
        const at = { radius: shape.radius, x: chunk.origin.x + x, y: chunk.origin.y + y };
        rule =
          Math.hypot(x - offset.x, y - offset.y) > clump.radius
            ? SPAWN_RULE.clump
            : overlapping(clumped.placed, clump.gap, at)
              ? SPAWN_RULE.overlap
              : rockBlocked(chunk, own, at)?.rule;
        if (rule) {
          clumped.rejected.push(rule);
        } else {
          placed = at;
        }
      }
      if (placed) {
        clumped.placed.push(rockPlacement(chunk, kind, spawn, shape, placed));
      } else {
        clumped.drops.push(rule!);
        left.push({ shape, spawn });
      }
    }
    own.push(...clumped.placed);
    const spilled: Arranged = { count: left.length, drops: [], placed: [], rejected: [] };
    const layout = randomInt(stream(seeds.world, spill, chunk, "layout"), 0, 20);
    for (const { shape, spawn } of left) {
      const placed = placeRock(
        rules,
        size,
        chunk,
        stream(seeds.world, spill, chunk, `place:${spawn}`),
        target.tries,
        shape,
        layout,
        0,
        (at) => rockBlocked(chunk, own, at),
      );
      if (typeof placed === "string") {
        spilled.drops.push(placed);
        continue;
      }
      spilled.rejected.push(...placed.rejected);
      if (!placed.at) {
        spilled.drops.push(placed.rejected.at(-1)!);
        continue;
      }
      const placement = rockPlacement(chunk, spill, spawn, shape, placed.at);
      own.push(placement);
      spilled.placed.push(placement);
    }
    return { clumped, spilled };
  };

  const rocks = (area: readonly Chunk[]) => {
    for (const chunk of area) {
      const tally = chunk.counted ? reported : ignored;
      const own: Footprint[] = [];
      const slots = getOrInsertComputed(chunk.key, () => [], rockSlots);
      const commit = (kind: string, { count, drops, placed, rejected }: Arranged) => {
        tally.request(kind, count);
        rejected.forEach((rule) => tally.reject(kind, rule));
        drops.forEach((rule) => tally.drop(kind, rule));
        for (const placement of placed) {
          slots.push(placements.length);
          placements.push(placement);
          tally.deliver(kind);
        }
      };
      for (const target of chunk.band.rocks) {
        if (!target.shapes.length) {
          continue;
        }
        commit(target.kind, arrangeKind(chunk, target.kind, target, own));
        const planned = target.clump && arrangeClump(chunk, target, target.clump, own);
        if (planned) {
          commit(target.clump!.kind, planned.clumped);
          commit(target.clump!.spill, planned.spilled);
        }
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
          excludedBy(rules, zonesNear(chunk), "moving", placement),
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
    occupied.push(...formation);
    placements.push(...formation);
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
  for (const pass of draw ? (["enemies"] as const) : rules.order) {
    passes[pass](within(pass));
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
