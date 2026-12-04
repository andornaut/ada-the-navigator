import type { EconomyCatalog } from "../../data/economy.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { cellUnit } from "../../lib/index.ts";
import { retainedLandmarkSites } from "../retainedLandmarks.ts";
import {
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  worldCellKey,
  worldCellsNear,
} from "../world/index.ts";
import { stationShop } from "./commerce/index.ts";
import {
  type PrimaryStationContext,
  seededStationInCell,
  stationDistance,
  stationId,
  type StationSite,
} from "./primary/index.ts";

const CENTER: Vec = { x: 0, y: 0 };

/** A cell's chance at r from the galactic center, before fixed stations and near-start shops. */
export function stationBaseChance(catalog: EconomyCatalog, r: number): number {
  const { areas, falloff, innerChance, outerChance } = catalog.station.density;
  const inner = areas[0]!;
  return r <= inner ? innerChance : outerChance * (inner / r) ** falloff;
}

/** The area at r from the galactic center: 0 inside the charting circle, then each ring. */
export function stationArea(catalog: EconomyCatalog, r: number): number {
  const { areas } = catalog.station.density;
  const index = areas.findIndex((bound) => r <= bound);
  return index < 0 ? areas.length : index;
}

interface Occupancy {
  /** Each area's share of its base chance left after its fixed stations. */
  readonly factors: readonly number[];
  /** Canonical keys of the near-start shop cells, which always hold a station. */
  readonly nearStart: ReadonlySet<string>;
  /** Canonical keys of the cells whose station would break a landmark's spacing: always empty. */
  readonly skipped: ReadonlySet<string>;
  readonly starter: StationSite | null;
}

// Occupancy depends on the catalog, world side, galaxy, seed and whether a clear rule applies; a
// clear rule is itself a function of the others.
const occupancies = new WeakMap<EconomyCatalog, Map<string, Occupancy>>();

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
  const landmarks = retainedLandmarkSites(galaxy);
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
  for (const landmark of retainedLandmarkSites(galaxy)) {
    for (const cell of worldCellsNear(grid, spacing, landmark)) {
      const site = seededStationInCell(context, catalog, seed, cell);
      if (site && stationDistance(context, site, landmark) < spacing) {
        skipped.add(worldCellKey(grid, cell));
      }
    }
  }
  return skipped;
}

/**
 * Each area's share of its base chance after its fixed stations, the starter station among them.
 * The share scales only the cells it decides: those whose full-layout station exists, keeps the
 * landmarks' spacing and is not a near-start shop. An unbounded world, which has no starter
 * station, takes the shares of the galaxy's periodic one without it.
 */
function areaFactors(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
  cells: Omit<Occupancy, "factors">,
): number[] {
  const world: PrimaryStationContext =
    context.worldSide === undefined ? { worldSide: GALAXY_SIDE } : context;
  const skipped =
    context.worldSide === undefined ? landmarkCells(world, catalog, galaxy, seed) : cells.skipped;
  const fixedCells =
    context.worldSide === undefined
      ? nearStartCells(world, catalog, galaxy, seed, null, skipped)
      : cells.nearStart;
  const side = world.worldSide!;
  const grid = periodicWorldGrid(world, catalog.station.cellSize);
  const expected = catalog.station.density.areas.map(() => 0).concat(0);
  for (const cell of worldCellsNear(grid, side / 2, CENTER)) {
    const key = worldCellKey(grid, cell);
    if (
      fixedCells.has(key) ||
      skipped.has(key) ||
      !seededStationInCell(world, catalog, seed, cell)
    ) {
      continue;
    }
    const r = stationDistance(world, CENTER, worldCellCenter(grid, cell));
    expected[stationArea(catalog, r)]! += stationBaseChance(catalog, r);
  }
  const fixed = [...(catalog.station.density.fixed[galaxy] ?? [])];
  if (context.worldSide !== undefined && cells.starter) {
    const area = stationArea(catalog, stationDistance(world, CENTER, cells.starter));
    fixed[area] = (fixed[area] ?? 0) + 1;
  }
  return expected.map((total, area) =>
    total > 0 ? Math.max(0, total - (fixed[area] ?? 0)) / total : 0,
  );
}

/**
 * The cells of the flight start's nearest Weapons station and nearest Equipment station in the
 * full layout with the starter station, within the catalog's near-start reach, passing over the
 * skipped cells. The starter station is always the nearest of its shop.
 */
function nearStartCells(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
  starter: StationSite | null,
  skipped: ReadonlySet<string>,
): Set<string> {
  const reach = catalog.station.density.nearStartShops;
  const grid = periodicWorldGrid(context, catalog.station.cellSize);
  const withStarter: PrimaryStationContext = starter
    ? { ...context, starterStation: starter }
    : context;
  const nearest = new Map<string, { distance: number; id: string; key: string }>();
  for (const cell of worldCellsNear(grid, reach, CENTER)) {
    if (skipped.has(worldCellKey(grid, cell))) {
      continue;
    }
    const site = seededStationInCell(withStarter, catalog, seed, cell);
    const distance = site ? stationDistance(context, CENTER, site) : Infinity;
    if (!site || distance > reach) {
      continue;
    }
    const outfit = stationShop(galaxy, site.id)[0];
    const best = nearest.get(outfit);
    if (!best || distance < best.distance || (distance === best.distance && site.id < best.id)) {
      nearest.set(outfit, { distance, id: site.id, key: worldCellKey(grid, cell) });
    }
  }
  return new Set([...nearest.values()].map(({ key }) => key));
}

/**
 * A full-layout station context narrowed to the galaxy's station density (gameplay/economy.md
 * "Stations"). A cell holds a station with its base chance, scaled down in each area by the
 * galaxy's fixed stations there; the near-start shop cells always do, and a cell whose station
 * would break a landmark's map spacing never does. The flight start's own cell holds the starter
 * station; every other station keeps its full-layout position.
 */
export function densityStationContext(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): PrimaryStationContext {
  const full: PrimaryStationContext = {
    ...(context.worldSide === undefined ? {} : { worldSide: context.worldSide }),
    ...(context.primaryStationClear ? { primaryStationClear: context.primaryStationClear } : {}),
  };
  let byKey = occupancies.get(catalog);
  if (!byKey) {
    byKey = new Map();
    occupancies.set(catalog, byKey);
  }
  const clear = full.primaryStationClear ? "clear" : "open";
  const key = `${full.worldSide ?? "unbounded"}:${galaxy}:${seed}:${clear}`;
  let occupancy = byKey.get(key);
  if (!occupancy) {
    const skipped = landmarkCells(full, catalog, galaxy, seed);
    const starter = starterStation(full, catalog, galaxy, seed);
    const nearStart = nearStartCells(full, catalog, galaxy, seed, starter, skipped);
    const cells = { nearStart, skipped, starter };
    occupancy = { ...cells, factors: areaFactors(full, catalog, galaxy, seed, cells) };
    byKey.set(key, occupancy);
  }
  const { factors, nearStart, skipped, starter } = occupancy;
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
      return stationBaseChance(catalog, r) * factors[stationArea(catalog, r)]!;
    },
  };
}
