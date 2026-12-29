import type { EconomyCatalog } from "../../data/economy.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import type { FlightState } from "../types.ts";
import {
  flightWorldContext,
  type LayoutContext,
  periodicWorldGrid,
  type WorldCellContext,
  worldCellKey,
} from "../world/index.ts";
import { densityStationContext } from "./density.ts";
import { retainedSettlementWithin } from "./legacySettlements.ts";
import {
  HUB_STATION,
  type PrimaryStationContext,
  stationDistance as distance,
  stationSeed,
  type StationSite,
  worldLegacyStationById as primaryStationById,
  worldLegacyStationsNear as primaryStationsNear,
  worldStationInCell as primaryStationInCell,
} from "./primary/index.ts";
export { HUB_STATION, type StationSite } from "./primary/index.ts";

/**
 * Station placement reads only the world's topology and layout: at most one seeded station per grid
 * cell, with the galaxy's density deciding which cells hold one.
 */
export type StationPlacementContext = WorldCellContext;

export function flightStationContext(flight: FlightState): StationPlacementContext {
  return flightWorldContext(flight);
}

// Legacy settlement generation reads the full station layout without this flight constraint or
// the density.
function primaryStationContext(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
): PrimaryStationContext {
  const seed = stationSeed(context, galaxy);
  const full: PrimaryStationContext =
    galaxy !== 5 || context.worldSide === undefined
      ? context
      : {
          primaryStationClear: (point) =>
            !retainedSettlementWithin(
              context,
              catalog,
              catalog.station.destinationClearance,
              point,
            ),
          ...(context.layoutSeed === undefined ? {} : { layoutSeed: context.layoutSeed }),
          worldSide: context.worldSide,
        };
  return seed === undefined ? full : densityStationContext(full, catalog, galaxy, seed);
}

export function worldStationInCell(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  cell: Vec,
): StationSite | null {
  return primaryStationInCell(
    primaryStationContext(context, catalog, galaxy),
    catalog,
    galaxy,
    cell,
  );
}

/** A station by its canonical id; null for any id no station of the galaxy has. */
export function worldStationById(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationSite | null {
  return primaryStationById(primaryStationContext(context, catalog, galaxy), catalog, galaxy, id);
}

/** Stations whose centres are within `radius` of a point. */
export function worldStationsNear(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): StationSite[] {
  return primaryStationsNear(
    primaryStationContext(context, catalog, galaxy),
    catalog,
    galaxy,
    radius,
    point,
  );
}

export function worldNamesStation(
  context: StationPlacementContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): boolean {
  return (
    (galaxy === 2 && id === HUB_STATION) || worldStationById(context, catalog, galaxy, id) !== null
  );
}

/**
 * The nearest undiscovered station within `range` of a point, which the direction indicator
 * marks; null when there is none.
 */
export function worldStationIndicatorTarget(
  context: WorldCellContext,
  catalog: EconomyCatalog,
  range: number,
  galaxy: GalaxyNumber,
  discovered: readonly string[],
  point: Vec,
): StationSite | null {
  let nearest: StationSite | null = null;
  for (const site of worldStationsNear(context, catalog, galaxy, range, point)) {
    if (
      !discovered.includes(site.id) &&
      (!nearest || distance(context, site, point) < distance(context, nearest, point))
    ) {
      nearest = site;
    }
  }
  return nearest;
}

// Legacy entry points preserve the existing unbounded topology until callers explicitly opt in.
export function stationInCell(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  cell: Vec,
): StationSite | null {
  return worldStationInCell({}, catalog, galaxy, cell);
}
export function namesStation(catalog: EconomyCatalog, galaxy: GalaxyNumber, id: string): boolean {
  return worldNamesStation({}, catalog, galaxy, id);
}
/** Whether a saved station id names a station of its layout in the current chart. */
export function namesSavedStation(
  layout: LayoutContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): boolean {
  return worldNamesStation({ ...layout, worldSide: GALAXY_SIDE }, catalog, galaxy, id);
}

/**
 * Whether an id names a place where some layout may hold a station: a cell of the current chart, or
 * a station of the full fixed layout.
 */
export function namesStationCell(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): boolean {
  if (galaxy === 2 && id === HUB_STATION) {
    return true;
  }
  const match = /^station:(-?\d{1,3}),(-?\d{1,3})$/u.exec(id);
  const grid = periodicWorldGrid({ worldSide: GALAXY_SIDE }, catalog.station.cellSize);
  return (
    (match !== null &&
      id === `station:${worldCellKey(grid, { x: Number(match[1]), y: Number(match[2]) })}`) ||
    layoutStation({}, catalog, galaxy, id) !== null
  );
}

/**
 * The full layout's station by id, at the place it has when the density keeps it. An id past the
 * current chart's cells takes its place in an unbounded one.
 */
export function layoutStation(
  { layoutSeed }: LayoutContext,
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationSite | null {
  const layout = layoutSeed === undefined ? {} : { layoutSeed };
  return (
    primaryStationById({ ...layout, worldSide: GALAXY_SIDE }, catalog, galaxy, id) ??
    primaryStationById(layout, catalog, galaxy, id)
  );
}

export function stationById(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  id: string,
): StationSite | null {
  return worldStationById({}, catalog, galaxy, id);
}
export function stationsNear(
  catalog: EconomyCatalog,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): StationSite[] {
  return worldStationsNear({}, catalog, galaxy, radius, point);
}
export function stationIndicatorTarget(
  catalog: EconomyCatalog,
  range: number,
  galaxy: GalaxyNumber,
  discovered: readonly string[],
  point: Vec,
): StationSite | null {
  return worldStationIndicatorTarget({}, catalog, range, galaxy, discovered, point);
}
