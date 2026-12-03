import { ECONOMY } from "../data/economy.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { EXPLORED_RADIUS, exploredFlownCells, insideExplored } from "./explored.ts";
import { flightStationContext, type StationSite, worldStationsNear } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { wrapCoordinate } from "./world/index.ts";

/** World units per side of a station query block. */
const BLOCK = 6000;

// Each flight's station queries by block, and its stations for the latest explored record, kept
// while the flight's destination exclusions hold: the record changes only as Ada flies new cells.
const queries = new WeakMap<
  FlightState,
  {
    readonly blocks: Map<string, readonly StationSite[]>;
    readonly exclusions: string;
    latest?: { readonly explored: string; readonly sites: readonly StationSite[] };
  }
>();

/** Every friendly station whose site lies inside the galaxy's explored area. */
export function exploredStations(explored: string, flight: FlightState): readonly StationSite[] {
  const context = flightStationContext(flight);
  const exclusions = JSON.stringify(
    context.stationExclusions?.map(({ x, y }) => [Math.round(x), Math.round(y)]) ?? [],
  );
  let entry = queries.get(flight);
  if (!entry || entry.exclusions !== exclusions) {
    entry = { blocks: new Map(), exclusions };
    queries.set(flight, entry);
  }
  if (entry.latest?.explored === explored) {
    return entry.latest.sites;
  }
  const block = (value: number) => Math.floor(wrapCoordinate(GALAXY_SIDE, value) / BLOCK);
  const keys = new Set<string>();
  for (const { x, y } of exploredFlownCells(explored)) {
    for (let dx = -EXPLORED_RADIUS; dx <= EXPLORED_RADIUS; dx += BLOCK / 2) {
      for (let dy = -EXPLORED_RADIUS; dy <= EXPLORED_RADIUS; dy += BLOCK / 2) {
        keys.add(`${block(x + dx)},${block(y + dy)}`);
      }
    }
    keys.add(`${block(x + EXPLORED_RADIUS)},${block(y + EXPLORED_RADIUS)}`);
  }
  const sites = new Map<string, StationSite>();
  for (const key of keys) {
    let found = entry.blocks.get(key);
    if (!found) {
      const [bx, by] = key.split(",").map(Number) as [number, number];
      found = worldStationsNear(context, ECONOMY, flight.galaxy, BLOCK * Math.SQRT1_2 + 1, {
        x: (bx + 0.5) * BLOCK,
        y: (by + 0.5) * BLOCK,
      });
      entry.blocks.set(key, found);
    }
    for (const site of found) {
      sites.set(site.id, site);
    }
  }
  entry.latest = {
    explored,
    sites: [...sites.values()].filter((site) => insideExplored(explored, site)),
  };
  return entry.latest.sites;
}
