import type { EconomyCatalog } from "../../data/economy.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import type { Vec } from "../types.ts";
import {
  periodicWorldGrid,
  worldCellCenter,
  worldCellKey,
  worldCellsNear,
} from "../world/index.ts";
import { stationShop } from "./commerce/index.ts";
import {
  type PrimaryStationContext,
  seededStationInCell,
  stationDistance,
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
}

// Occupancy depends on the catalog, world side, galaxy, seed and whether a clear rule applies; a
// clear rule is itself a function of the others.
const occupancies = new WeakMap<EconomyCatalog, Map<string, Occupancy>>();

/**
 * Each area's share of its base chance after its fixed stations. The share scales only the cells
 * it decides: those whose full-layout station exists and is not a near-start shop. An unbounded
 * world takes the shares of the galaxy's periodic one.
 */
function areaFactors(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
  nearStart: ReadonlySet<string>,
): number[] {
  const world: PrimaryStationContext =
    context.worldSide === undefined ? { worldSide: GALAXY_SIDE } : context;
  const fixedCells =
    context.worldSide === undefined ? nearStartCells(world, catalog, galaxy, seed) : nearStart;
  const side = world.worldSide!;
  const grid = periodicWorldGrid(world, catalog.station.cellSize);
  const expected = catalog.station.density.areas.map(() => 0).concat(0);
  for (const cell of worldCellsNear(grid, side / 2, CENTER)) {
    if (
      fixedCells.has(worldCellKey(grid, cell)) ||
      !seededStationInCell(world, catalog, seed, cell)
    ) {
      continue;
    }
    const r = stationDistance(world, CENTER, worldCellCenter(grid, cell));
    expected[stationArea(catalog, r)]! += stationBaseChance(catalog, r);
  }
  const fixed = catalog.station.density.fixed[galaxy] ?? [];
  return expected.map((total, area) =>
    total > 0 ? Math.max(0, total - (fixed[area] ?? 0)) / total : 0,
  );
}

/**
 * The cells of the flight start's nearest Weapons station and nearest Equipment station in the
 * full layout, within the catalog's near-start reach.
 */
function nearStartCells(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  seed: number,
): Set<string> {
  const reach = catalog.station.density.nearStartShops;
  const grid = periodicWorldGrid(context, catalog.station.cellSize);
  const nearest = new Map<string, { distance: number; id: string; key: string }>();
  for (const cell of worldCellsNear(grid, reach, CENTER)) {
    const site = seededStationInCell(context, catalog, seed, cell);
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
 * galaxy's fixed stations there; the near-start shop cells always do. Only occupancy changes, so
 * every station keeps its full-layout position.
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
    const nearStart = nearStartCells(full, catalog, galaxy, seed);
    occupancy = { factors: areaFactors(full, catalog, galaxy, seed, nearStart), nearStart };
    byKey.set(key, occupancy);
  }
  const { factors, nearStart } = occupancy;
  const grid = periodicWorldGrid(full, catalog.station.cellSize);
  return {
    ...full,
    stationCellChance: (cell) => {
      if (nearStart.has(`${cell.x},${cell.y}`)) {
        return 1;
      }
      const r = stationDistance(full, CENTER, worldCellCenter(grid, cell));
      return stationBaseChance(catalog, r) * factors[stationArea(catalog, r)]!;
    },
  };
}
