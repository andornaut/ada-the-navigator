import { isRecord } from "@andornaut/game-kit/runtime/json";

import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import type { GalaxyGeography, GalaxyProgress } from "./types.ts";
import type { WorldCellContext } from "./world/index.ts";

const uint32 = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffffffff;

export function validGalaxyGeography(value: unknown): value is GalaxyGeography {
  if (!isRecord(value)) {
    return false;
  }
  const record = value;
  const keys = record.layout === undefined ? 3 : 4;
  return (
    Object.keys(record).length === keys &&
    (record.layout === undefined || (record.layout === "seeded" && uint32(record.seed))) &&
    record.version === 1 &&
    (record.sitePolicy === "seeded"
      ? uint32(record.seed)
      : record.sitePolicy === "legacy-fixed" &&
        (record.seed === null ||
          (Number.isSafeInteger(record.seed) && (record.seed as number) >= 0)))
  );
}

/** No saved enemy state or site coordinates are part of the persistent geography record. */
export function freshGalaxyGeography(seed: number): GalaxyGeography {
  if (!uint32(seed)) {
    throw new RangeError("Invalid geography seed");
  }
  return { layout: "seeded", seed, sitePolicy: "seeded", version: 1 };
}

/**
 * The current chart with the layout a galaxy's geography record gives it. A galaxy not entered yet
 * has no layout of its own and reads the fixed one.
 */
export function layoutContext(geography: GalaxyGeography | undefined): WorldCellContext {
  return geography?.layout === "seeded" && geography.seed !== null
    ? { layoutSeed: geography.seed, worldSide: GALAXY_SIDE }
    : { worldSide: GALAXY_SIDE };
}

/** Whether a record without geography shows that Ada has been to the galaxy. */
export const galaxyVisited = ({ charted, explored, known, stations }: EntryProgress): boolean =>
  explored !== "" || charted.length + known.length + stations.length > 0;

type EntryProgress = Pick<
  GalaxyProgress,
  "charted" | "explored" | "geography" | "known" | "stations"
>;

/**
 * First entry initializes a new chart and layout. A galaxy already visited keeps the fixed layout,
 * and migrated legacy charts retain their explicit site policy.
 */
export function initializeGalaxyGeography(
  nextSeed: () => number,
  progress: EntryProgress,
): GalaxyGeography & { seed: number } {
  const geography = progress.geography ?? {
    ...(galaxyVisited(progress) ? {} : { layout: "seeded" as const }),
    seed: null,
    sitePolicy: "seeded" as const,
    version: 1 as const,
  };
  if (geography.seed === null) {
    const seed = nextSeed();
    if (!uint32(seed)) {
      throw new RangeError("Invalid geography seed");
    }
    geography.seed = seed;
  }
  progress.geography = geography;
  return geography as GalaxyGeography & { seed: number };
}

/**
 * Draws the seed of each galaxy Ada has yet to see, so that a game's layouts, and the totals its
 * achievements count, stand from its first flight.
 */
export function drawGalaxyGeographies(
  nextSeed: () => number,
  progress: Readonly<Record<GalaxyNumber, GalaxyProgress>>,
): void {
  for (const galaxy of GALAXY_NUMBERS) {
    const entry = progress[galaxy];
    if (!entry.geography && !galaxyVisited(entry)) {
      entry.geography = freshGalaxyGeography(nextSeed());
    }
  }
}
