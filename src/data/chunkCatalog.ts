import type { AsteroidSize } from "./asteroidCatalog.ts";
import type { RoutePosition } from "./galaxies.ts";

export type ChunkTemplateId = "quiet" | "cluster" | "passage" | "poi";
/** Chunk template weights by route position; a galaxy without a row reads the one before it. */
export type ChunkCatalog = Readonly<
  Partial<Record<RoutePosition, readonly { id: ChunkTemplateId; weight: number }[]>>
>;

/** A galaxy's asteroid mix: planned slot rock size weights and HP by size. */
export interface AsteroidField {
  /** Shot hit points by size class. */
  readonly hp: Readonly<Record<AsteroidSize, number>>;
  readonly slotSizes: Readonly<Partial<Record<AsteroidSize, number>>>;
}

// Provisional playtest field shared by every galaxy until galaxies are themed.
const SHARED_ASTEROID_FIELD: AsteroidField = {
  hp: { huge: 16, large: 10, medium: 5, small: 3 },
  slotSizes: { huge: 0.05, large: 0.2, medium: 0.35, small: 0.4 },
};
/** Asteroid fields by route position; a galaxy without a row reads the one before it. */
export const ASTEROID_FIELDS: Readonly<Partial<Record<RoutePosition, AsteroidField>>> = {
  1: SHARED_ASTEROID_FIELD,
  2: SHARED_ASTEROID_FIELD,
  5: SHARED_ASTEROID_FIELD,
};

// Provisional neutral weights for all galaxies.
export const CHUNK_CATALOG: ChunkCatalog = {
  1: [
    { id: "quiet", weight: 1 },
    { id: "cluster", weight: 1 },
    { id: "passage", weight: 1 },
    { id: "poi", weight: 1 },
  ],
  2: [
    { id: "quiet", weight: 1 },
    { id: "cluster", weight: 1 },
    { id: "passage", weight: 1 },
    { id: "poi", weight: 1 },
  ],
  5: [
    { id: "quiet", weight: 1 },
    { id: "cluster", weight: 1 },
    { id: "passage", weight: 1 },
    { id: "poi", weight: 1 },
  ],
};
