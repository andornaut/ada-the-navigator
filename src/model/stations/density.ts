import type { EconomyCatalog } from "../../data/economy.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { cellUnit } from "../../lib/index.ts";
import { layoutCache } from "../layoutCache.ts";
import { retainedLandmarkSites } from "../retainedLandmarks.ts";
import {
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  worldCellsNear,
} from "../world/index.ts";
import {
  type PrimaryStationContext,
  seededStationInCell,
  stationDistance,
  stationId,
  stationRoll,
  type StationSite,
} from "./primary/index.ts";

const CENTER: Vec = { x: 0, y: 0 };
/** Sets the roll that draws a galaxy's station total apart from its cells' rolls. */
const TOTAL_SALT = 0x12c6;

/** A cell's weight at r from the galactic center: how likely it is to hold a station. */
function stationWeight(catalog: EconomyCatalog, r: number): number {
  const { chartingRadius, falloff, innerChance } = catalog.station.density;
  return r <= chartingRadius ? innerChance : (chartingRadius / r) ** falloff;
}

/** A galaxy's stations, its fixed ones included: a seeded draw from the catalog's range. */
function stationTotal(catalog: EconomyCatalog, seed: number): number {
  const { max, min } = catalog.station.density.perGalaxy;
  return min + Math.floor(cellUnit(seed ^ TOTAL_SALT, 0, 0) * (max - min + 1));
}

interface Occupancy {
  /** The share of the inner chance left after the charting circle's fixed stations. */
  readonly innerShare: number;
  /** Canonical keys of the near-start shop cells, which always hold a station. */
  readonly nearStart: ReadonlySet<string>;
  /** Scales the weights beyond the charting circle so that the galaxy holds its drawn total. */
  readonly outerChance: number;
  /** Canonical keys of the cells whose station would break a landmark's spacing: always empty. */
  readonly skipped: ReadonlySet<string>;
  readonly starter: StationSite | null;
}

// Occupancy depends on the catalog, world side, galaxy, seed and whether a clear rule applies; a
// clear rule is itself a function of the others.
const occupancies = new WeakMap<EconomyCatalog, ReturnType<typeof layoutCache<Occupancy>>>();

/** Seeded angles tried around the flight start for the starter station. */
const STARTER_SPOKES = 16;

/**
 * The starter station in the flight start's own cell: a seeded point within the starter distance
 * of the flight start that passes the clear rule and keeps the landmark map spacing. Every other
 * station's band lies farther out, so none is closer and the minimum spacing holds. Only a wrapped
 * world centres a cell on the flight start, so an unbounded legacy chart has no starter station.
 */
export function starterStation(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): StationSite | null {
  if (context.worldSide === undefined) {
    return null;
  }
  const { landmarkSpacing, starterDistance } = catalog.station.density;
  const { max, min } = starterDistance;
  const cell = worldCellAt(periodicWorldGrid(context, catalog.station.cellSize), CENTER);
  const turn = cellUnit(seed ^ 0x5a17, cell.x, cell.y);
  const reach = min + (max - min) * cellUnit(seed ^ 0x2c3d, cell.x, cell.y);
  const landmarks = retainedLandmarkSites(context, galaxy);
  for (const distance of [reach, min, (min + max) / 2]) {
    for (let spoke = 0; spoke < STARTER_SPOKES; spoke++) {
      const angle = 2 * Math.PI * (turn + spoke / STARTER_SPOKES);
      const point = { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
      if (
        (context.primaryStationClear?.(point) ?? true) &&
        landmarks.every((site) => stationDistance(context, site, point) >= landmarkSpacing)
      ) {
        return { id: stationId(cell), ...point };
      }
    }
  }
  return null;
}

/**
 * The cells whose full-layout station would come within the map spacing of one of the galaxy's
 * retained landmarks. Added landmarks are placed clear of the stations, so only these can meet one.
 */
function landmarkCells(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): Set<string> {
  const spacing = catalog.station.density.landmarkSpacing;
  const grid = periodicWorldGrid(context, catalog.station.cellSize);
  const skipped = new Set<string>();
  for (const landmark of retainedLandmarkSites(context, galaxy)) {
    for (const cell of worldCellsNear(grid, spacing, landmark)) {
      const site = seededStationInCell(context, catalog, seed, cell);
      if (site && stationDistance(context, site, landmark) < spacing) {
        skipped.add(worldCellKey(grid, cell));
      }
    }
  }
  return skipped;
}

type FixedCells = Pick<Occupancy, "nearStart" | "skipped" | "starter">;

/** The weighed cells: those whose full-layout station exists, stands clear and is not near-start. */
function weighedCells(
  world: PrimaryStationContext & { readonly worldSide: number },
  catalog: EconomyCatalog,
  seed: number,
  { nearStart, skipped }: FixedCells,
): { cell: Vec; r: number }[] {
  const grid = periodicWorldGrid(world, catalog.station.cellSize);
  return [...worldCellsNear(grid, world.worldSide / 2, CENTER)].flatMap((cell) => {
    const key = worldCellKey(grid, cell);
    return nearStart.has(key) ||
      skipped.has(key) ||
      !seededStationInCell(world, catalog, seed, cell)
      ? []
      : [{ cell, r: stationDistance(world, CENTER, worldCellCenter(grid, cell)) }];
  });
}

/**
 * The share of the inner chance left after the charting circle's fixed stations, the starter
 * station among them, over the cells the chance decides.
 */
function innerShare(
  world: PrimaryStationContext & { readonly worldSide: number },
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
  cells: FixedCells,
): number {
  const { chartingRadius, fixed, innerChance } = catalog.station.density;
  const expected =
    innerChance *
    weighedCells(world, catalog, seed, cells).filter(({ r }) => r <= chartingRadius).length;
  const standing = (fixed[galaxy] ?? 0) + (cells.starter ? 1 : 0);
  return expected > 0 ? Math.max(0, expected - standing) / expected : 0;
}

/**
 * The outer chance at which the galaxy holds its drawn total. Each outer cell holds a station once
 * the chance passes its fixed roll over its weight, so the lowest of those fill the total.
 */
function outerChance(
  world: PrimaryStationContext & { readonly worldSide: number },
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
  cells: FixedCells & Pick<Occupancy, "innerShare">,
): number {
  const { chartingRadius, fixed, innerChance } = catalog.station.density;
  const thresholds: number[] = [];
  let standing = (fixed[galaxy] ?? 0) + cells.nearStart.size;
  for (const { cell, r } of weighedCells(world, catalog, seed, cells)) {
    const roll = stationRoll(world, seed, cell);
    if (r > chartingRadius) {
      thresholds.push(roll / stationWeight(catalog, r));
    } else if (roll < innerChance * cells.innerShare) {
      standing++;
    }
  }
  thresholds.sort((a, b) => a - b);
  const missing = Math.max(0, stationTotal(catalog, seed) - standing);
  // Halfway to the first cell left empty, so rounding decides no cell.
  return ((thresholds[missing - 1] ?? 0) + (thresholds[missing] ?? Infinity)) / 2;
}

/**
 * Which cells hold a station. An unbounded world, which has no starter station, takes the inner
 * share of the galaxy's periodic world without it and that world's own outer chance.
 */
function stationOccupancy(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): Occupancy {
  const fixedCells = (place: PrimaryStationContext, starter: StationSite | null): FixedCells => {
    const skipped = landmarkCells(place, catalog, galaxy, seed);
    return { nearStart: nearStartCells(place, catalog, seed, starter, skipped), skipped, starter };
  };
  const world = { ...context, worldSide: context.worldSide ?? GALAXY_SIDE };
  const cells = fixedCells(world, starterStation(world, catalog, galaxy, seed));
  const share = innerShare(world, catalog, galaxy, seed, cells);
  const chance = outerChance(world, catalog, galaxy, seed, { ...cells, innerShare: share });
  if (context.worldSide !== undefined) {
    return { ...cells, innerShare: share, outerChance: chance };
  }
  return {
    ...fixedCells(context, null),
    innerShare: innerShare(world, catalog, galaxy, seed, fixedCells(world, null)),
    outerChance: chance,
  };
}

/**
 * The cells of the flight start's nearest station on each colour of the cells' checkerboard in the
 * full layout with the starter station, within the catalog's near-start reach, passing over the
 * skipped cells. The starter station is always the nearest of its colour.
 */
function nearStartCells(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  seed: number,
  starter: StationSite | null,
  skipped: ReadonlySet<string>,
): Set<string> {
  const reach = catalog.station.density.nearStartShops;
  const grid = periodicWorldGrid(context, catalog.station.cellSize);
  const withStarter: PrimaryStationContext = starter
    ? { ...context, starterStation: starter }
    : context;
  const nearest = new Map<number, { distance: number; id: string; key: string }>();
  for (const cell of worldCellsNear(grid, reach, CENTER)) {
    if (skipped.has(worldCellKey(grid, cell))) {
      continue;
    }
    const site = seededStationInCell(withStarter, catalog, seed, cell);
    const distance = site ? stationDistance(context, CENTER, site) : Infinity;
    if (!site || distance > reach) {
      continue;
    }
    const colour = Math.abs(cell.x + cell.y) % 2;
    const best = nearest.get(colour);
    if (!best || distance < best.distance || (distance === best.distance && site.id < best.id)) {
      nearest.set(colour, { distance, id: site.id, key: worldCellKey(grid, cell) });
    }
  }
  return new Set([...nearest.values()].map(({ key }) => key));
}

/**
 * A full-layout station context narrowed to the galaxy's station density (gameplay/economy.md
 * "Stations"). A cell inside the charting circle holds a station with the inner chance, less the
 * fixed stations' share; the cells beyond it fill the galaxy's drawn total by their fixed rolls and
 * the falloff. The near-start shop cells always hold one, and a cell whose station would break a
 * landmark's map spacing never does. The flight start's own cell holds the starter station; every
 * other station keeps its full-layout position.
 */
export function densityStationContext(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): PrimaryStationContext {
  const full: PrimaryStationContext = {
    ...(context.layoutSeed === undefined ? {} : { layoutSeed: context.layoutSeed }),
    ...(context.worldSide === undefined ? {} : { worldSide: context.worldSide }),
    ...(context.primaryStationClear ? { primaryStationClear: context.primaryStationClear } : {}),
  };
  let byKey = occupancies.get(catalog);
  if (!byKey) {
    byKey = layoutCache();
    occupancies.set(catalog, byKey);
  }
  const clear = full.primaryStationClear ? "clear" : "open";
  const key = `${full.worldSide ?? "unbounded"}:${galaxy}:${seed}:${clear}`;
  const occupancy = byKey(key, () => stationOccupancy(full, catalog, galaxy, seed));
  const { innerShare, nearStart, outerChance, skipped, starter } = occupancy;
  const grid = periodicWorldGrid(full, catalog.station.cellSize);
  return {
    ...full,
    ...(starter ? { starterStation: starter } : {}),
    stationCellChance: (cell) => {
      const key = `${cell.x},${cell.y}`;
      if (skipped.has(key)) {
        return 0;
      }
      if (nearStart.has(key)) {
        return 1;
      }
      const r = stationDistance(full, CENTER, worldCellCenter(grid, cell));
      const share = r <= catalog.station.density.chartingRadius ? innerShare : outerChance;
      return stationWeight(catalog, r) * share;
    },
  };
}
