import {
  chance,
  chanceRound,
  type Random,
  randomInt,
  randomPick,
  randomStream,
} from "@andornaut/game-kit/runtime/random";

import type { AsteroidSize } from "../../../data/asteroidCatalog.ts";
import type { Vec } from "../../../data/types.ts";
import { EPSILON, type Footprint } from "./spatialIndex.ts";
import {
  type Chunk,
  type ClumpTarget,
  type RockTarget,
  SPAWN_RULE,
  type SpawnRules,
  type SpawnShape,
} from "./types.ts";

/**
 * The shape a drawn slot shape takes: its size's most compact variant at or above the target's
 * `compactFrom` density, else itself.
 */
export function slotVariant(target: RockTarget): (shape: SpawnShape) => SpawnShape {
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
export function clumpCentre(
  world: number,
  size: number,
  clump: ClumpTarget,
  key: string,
): Vec | undefined {
  const seeded = randomStream(world, `spawn:${clump.kind}:${key}:clump`);
  const holds = chance(seeded, clump.chance);
  const centre = { x: seeded() * size, y: seeded() * size };
  return holds ? centre : undefined;
}

/** Keep the expected size weights while preventing a huge/large mix or more than two large. */
export function clumpRequests(
  target: RockTarget,
  sizes: ClumpTarget["sizes"],
  next: Random,
  count: number,
): { shape: SpawnShape; spawn: number }[] {
  const hugeChance = count * sizes.huge;
  const huge = Number(chance(next, hugeChance));
  // Only clumps without a huge rock draw large rocks. Condition the two draws on that outcome.
  const largeChance = (count * sizes.large) / (2 * (1 - hugeChance));
  const large = huge ? 0 : Number(chance(next, largeChance)) + Number(chance(next, largeChance));
  const rest = count - huge - large;
  const small = chanceRound(next, (rest * sizes.small) / (sizes.small + sizes.medium));
  const variantOf = slotVariant(target);
  const requested = { huge, large, medium: rest - small, small };
  let spawn = 0;
  return Object.entries(requested)
    .flatMap(([size, count]) => {
      const variants = target.shapes.filter((shape) => shape.size === size);
      return Array.from({ length: count }, () => ({
        // Preserve the indexed draw for an empty custom size group.
        shape: variantOf(
          variants.length ? randomPick(next, variants) : variants[randomInt(next, 0, 0)]!,
        ),
        spawn: spawn++,
      }));
    })
    .sort((a, b) => b.shape.radius - a.shape.radius);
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
export function largestRock(rules: SpawnRules): number {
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
export function shareDepth(centre: Vec, rival: Vec, point: Vec): number {
  const across = { x: rival.x - centre.x, y: rival.y - centre.y };
  const length = Math.hypot(across.x, across.y);
  return length / 2 - ((point.x - centre.x) * across.x + (point.y - centre.y) * across.y) / length;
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
export function hugeLeavesRoom(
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
export function placeRock(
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
      quadrant = wholeChunk ? 0 : randomInt(next, 0, sections);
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
