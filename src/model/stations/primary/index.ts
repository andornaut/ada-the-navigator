import type { EconomyCatalog } from "../../../data/economy.ts";
import type { GalaxyNumber, Vec } from "../../../data/types.ts";
import { cellUnit } from "../../../lib/index.ts";
import {
  type LayoutContext,
  periodicWorldGrid,
  worldCell,
  type WorldCellContext,
  worldCellKey,
  worldCellOrigin,
  worldCellsNear,
  wrappedDistance,
} from "../../world/index.ts";

export const stationDistance = (context: WorldCellContext, a: Vec, b: Vec): number =>
  context.worldSide === undefined
    ? Math.hypot(a.x - b.x, a.y - b.y)
    : wrappedDistance(context.worldSide, a, b);

export interface PrimaryStationContext extends WorldCellContext {
  readonly primaryStationClear?: (point: Vec) => boolean;
  /**
   * The chance that a canonical cell holds a station. Without it every cell does: the full
   * layout that Andromeda's settlements derive from.
   */
  readonly stationCellChance?: (cell: Vec) => number;
  /** The flight start's own cell holds this station whatever its chance or seeded position. */
  readonly starterStation?: StationSite;
}

export interface StationSite extends Vec {
  id: string;
}

/** Fixed per-galaxy seeds, for a galaxy without a layout of its own. */
export const GALAXY_SEEDS: Readonly<Partial<Record<GalaxyNumber, number>>> = {
  1: 0x5eed_0101,
  2: 0x5eed_0202,
  3: 0x5eed_0303,
  4: 0x5eed_0404,
  5: 0x5eed_0505,
  6: 0x5eed_0606,
};

/** Sets a game's own station layout apart from the other draws of its layout seed. */
const LAYOUT_SALT = 0x5eed_0000;

/** The seed that places the galaxy's stations: the game's own, or the galaxy's fixed one. */
export function stationSeed(
  { layoutSeed }: LayoutContext,
  galaxy: GalaxyNumber,
): number | undefined {
  return layoutSeed === undefined ? GALAXY_SEEDS[galaxy] : (layoutSeed ^ LAYOUT_SALT) >>> 0;
}

/** Past every cell of the chart, so that no two of its cells lie opposite each other. */
const OWN_CELLS = 1000;

/**
 * A cell's fixed roll in [0, 1). `cellUnit` gives two cells opposite the origin the same roll when
 * their coordinates are odd, so a game's own layout reads its cells away from the origin.
 */
export function stationRoll({ layoutSeed }: LayoutContext, seed: number, cell: Vec): number {
  const shift = layoutSeed === undefined ? 0 : OWN_CELLS;
  return cellUnit(seed, cell.x + shift, cell.y + shift);
}

export function stationId(cell: Vec): string {
  return `station:${cell.x},${cell.y}`;
}

/** Sample a fixed set of points inside the permitted square around an anchor. */
function* stationPlacementCandidates(anchor: Vec, extent: number): Iterable<Vec> {
  const offsets = [0, -extent / 2, extent / 2, -extent, extent];
  for (const x of offsets) {
    for (const y of offsets) {
      yield { x: anchor.x + x, y: anchor.y + y };
    }
  }
}

/**
 * The station in one placement cell, or null. A station sits inside the cell's central
 * band of side `jitter`, so stations in different cells are at least
 * `grid.pitch - jitter` apart.
 */
export function worldStationInCell(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  rawCell: Vec,
): StationSite | null {
  const seed = stationSeed(context, galaxy);
  return seed === undefined ? null : seededStationInCell(context, catalog, seed, rawCell);
}

/**
 * The station in one placement cell from a galaxy seed. The occupancy roll only gates the cell;
 * the position never depends on the cell's chance.
 */
export function seededStationInCell(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  seed: number,
  rawCell: Vec,
): StationSite | null {
  const { cellSize, jitter, originClearance } = catalog.station;
  const grid = periodicWorldGrid(context, cellSize);
  const cell = worldCell(grid, rawCell);
  const starter = context.starterStation;
  if (starter?.id === stationId(cell)) {
    return { ...starter };
  }
  const origin = worldCellOrigin(grid, cell);
  const chance = context.stationCellChance?.(cell) ?? 1;
  if (stationRoll(context, seed, cell) >= chance) {
    return null;
  }
  const margin = (grid.pitch - jitter) / 2;
  const x = origin.x + margin + stationRoll(context, seed ^ 0x9e37, cell) * jitter;
  const y = origin.y + margin + stationRoll(context, seed ^ 0x79b9, cell) * jitter;
  if (stationDistance(context, { x: 0, y: 0 }, { x, y }) < originClearance) {
    return null;
  }
  const id = stationId(cell);
  const clear = context.primaryStationClear;
  if (!clear || clear({ x, y })) {
    return { id, x, y };
  }
  const center = { x: origin.x + grid.pitch / 2, y: origin.y + grid.pitch / 2 };
  for (const point of stationPlacementCandidates(center, jitter / 2)) {
    if (stationDistance(context, { x: 0, y: 0 }, point) >= originClearance && clear(point)) {
      return { id, ...point };
    }
  }
  return null;
}

/** Cartwheel's mining hub is its galaxy's station by this id (gameplay/rules.md). */
export const HUB_STATION = "hub";

export function worldLegacyStationById(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationSite | null {
  const match = /^station:(-?(?:0|[1-9]\d*)),(-?(?:0|[1-9]\d*))$/.exec(id);
  if (!match) {
    return null;
  }
  const cell = { x: Number(match[1]), y: Number(match[2]) };
  if (!Number.isSafeInteger(cell.x) || !Number.isSafeInteger(cell.y)) {
    return null;
  }
  if (
    context.worldSide !== undefined &&
    worldCellKey(periodicWorldGrid(context, catalog.station.cellSize), cell) !==
      `${match[1]},${match[2]}`
  ) {
    return null;
  }
  return worldStationInCell(context, catalog, galaxy, cell);
}

/** Stations whose centres are within `radius` of a point. */
export function worldLegacyStationsNear(
  context: PrimaryStationContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): StationSite[] {
  const grid = periodicWorldGrid(context, catalog.station.cellSize);
  const sites: StationSite[] = [];
  for (const cell of worldCellsNear(grid, radius, point)) {
    const site = worldStationInCell(context, catalog, galaxy, cell);
    if (site && stationDistance(context, site, point) <= radius) {
      sites.push(site);
    }
  }
  return sites;
}
