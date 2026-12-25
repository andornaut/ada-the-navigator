import { isNonnegative, isPositive } from "@andornaut/game-kit/runtime/json";
import { randomInt, randomStream, weightedPick } from "@andornaut/game-kit/runtime/random";

import type { ChunkCatalog, ChunkTemplateId } from "../data/chunkCatalog.ts";
import { byPosition } from "../data/galaxies.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { periodicWorldGrid, worldCell, worldCellOrigin } from "./world/index.ts";

interface ChunkCacheOptions {
  readonly galaxy: GalaxyNumber;
  /** Ship-width clearance added to the ship radius on either side of each lane. */
  readonly clearance: number;
  readonly objectsPerChunk: number;
  /** A cache's footprint radius for the lane checks. */
  readonly radius: number;
  readonly seed: number;
  readonly shipRadius: number;
  readonly size: number;
  readonly spawnWeights: Readonly<Record<"enemy" | "pickup" | "rock", number>>;
  readonly worldSide?: number;
  readonly x: number;
  readonly y: number;
}

export interface ChunkCache extends Vec {
  readonly id: string;
}

// Finite authored local slots, normalized to one chunk. POI slots leave the center empty.
const TEMPLATES: Readonly<Record<ChunkTemplateId, readonly (readonly [number, number])[]>> = {
  cluster: [
    [0.18, 0.18],
    [0.29, 0.18],
    [0.18, 0.29],
    [0.29, 0.29],
    [0.71, 0.71],
    [0.82, 0.71],
    [0.71, 0.82],
    [0.82, 0.82],
  ],
  passage: [
    [0.15, 0.4],
    [0.3, 0.4],
    [0.7, 0.4],
    [0.85, 0.4],
    [0.15, 0.6],
    [0.3, 0.6],
    [0.7, 0.6],
    [0.85, 0.6],
  ],
  poi: [
    [0.15, 0.15],
    [0.3, 0.15],
    [0.7, 0.15],
    [0.85, 0.15],
    [0.15, 0.85],
    [0.3, 0.85],
    [0.7, 0.85],
    [0.85, 0.85],
  ],
  quiet: [
    [0.12, 0.12],
    [0.88, 0.12],
    [0.12, 0.88],
    [0.88, 0.88],
    [0.24, 0.2],
    [0.8, 0.24],
    [0.2, 0.76],
    [0.76, 0.8],
  ],
};

/** One of the chunk's seeded streams: its template or its slots. */
const chunkStream = (options: ChunkCacheOptions, part: string) =>
  randomStream(options.seed, `chunk-${part}:${options.galaxy}:${options.x},${options.y}`);

function validate(options: ChunkCacheOptions): void {
  if (
    ![options.seed, options.x, options.y, options.objectsPerChunk].every(Number.isSafeInteger) ||
    options.objectsPerChunk < 0 ||
    ![options.size, options.shipRadius, options.radius, options.clearance].every(isPositive) ||
    2 * (options.shipRadius + options.clearance) >= options.size
  ) {
    throw new RangeError("Invalid chunk geometry or identity");
  }
  const weights = Object.values(options.spawnWeights);
  if (
    weights.some((value) => !isNonnegative(value)) ||
    !Number.isFinite(weights.reduce((sum, value) => sum + value, 0)) ||
    weights.reduce((sum, value) => sum + value, 0) <= 0
  ) {
    throw new RangeError("Invalid chunk spawn weights");
  }
}

/** The chunk's template, by weighted roll over the galaxy's catalog. */
function chunkTemplate(catalog: ChunkCatalog, options: ChunkCacheOptions): ChunkTemplateId {
  const choices = byPosition(catalog, options.galaxy);
  if (
    !choices.length ||
    choices.some((choice) => !Number.isFinite(choice.weight) || choice.weight < 0)
  ) {
    throw new RangeError("Invalid chunk template catalog");
  }
  const total = choices.reduce((sum, choice) => sum + choice.weight, 0);
  if (!(total > 0) || !Number.isFinite(total)) {
    throw new RangeError("Chunk catalog requires positive weight");
  }
  return weightedPick(
    chunkStream(options, "template"),
    choices,
    choices.map((choice) => choice.weight),
  ).id;
}

/**
 * A chunk's discovery cache, at most one: the first template slot whose seeded roll draws a cache,
 * clear of the lanes by the cache radius and the ship's half width. Caches are independent of the
 * spawn planner's rocks.
 */
export function planChunkCaches(catalog: ChunkCatalog, raw: ChunkCacheOptions): ChunkCache[] {
  validate(raw);
  const grid = periodicWorldGrid(raw, raw.size);
  const options = { ...raw, ...worldCell(grid, raw), size: grid.pitch };
  const id = chunkTemplate(catalog, options);
  const origin = worldCellOrigin(grid, options);
  const halfWidth = options.shipRadius + options.clearance;
  const slots = TEMPLATES[id];
  const count = Math.min(options.objectsPerChunk, slots.length);
  const weights = options.spawnWeights;
  const boundary = options.radius + halfWidth;
  const caches: ChunkCache[] = [];
  const random = chunkStream(options, "slots");
  const offset = randomInt(random, 0, slots.length);
  for (let slot = 0; slot < count; slot++) {
    const kind = weightedPick(random, ["rock", "enemy", "pickup"] as const, [
      weights.rock,
      weights.enemy,
      weights.pickup,
    ]);
    if (kind !== "pickup") {
      continue;
    }
    const local = slots[(slot + offset) % slots.length]!;
    const x = local[0] * options.size;
    const y = local[1] * options.size;
    if (
      x < boundary ||
      y < boundary ||
      x > options.size - boundary ||
      y > options.size - boundary ||
      Math.abs(x - options.size / 2) < boundary ||
      Math.abs(y - options.size / 2) < boundary
    ) {
      continue;
    }
    caches.push({
      id: `chunk:${options.x},${options.y}:${slot}`,
      x: origin.x + x,
      y: origin.y + y,
    });
    break;
  }
  return caches;
}
