import { ECONOMY } from "../data/economy.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { exploredFlownCells, insideExplored } from "./explored.ts";
import { flightStationContext, type StationSite, worldStationsNear } from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { wrapCoordinate } from "./world/index.ts";

/** World units per side of a station query block. */
const BLOCK = 6000;

// Each flight's station queries by block, and its stations for the latest explored record and
// reveal radius: seeded station sites never change during a flight, the record changes only as Ada
// flies new cells, and the radius only with a radar level.
const queries = new WeakMap<
  FlightState,
  {
    readonly blocks: Map<string, readonly StationSite[]>;
    latest?: {
      readonly explored: string;
      readonly radius: number;
      readonly sites: readonly StationSite[];
    };
  }
>();

/** Every friendly station whose site lies inside the galaxy's explored area. */
export function exploredStations(
  radius: number,
  explored: string,
  flight: FlightState,
): readonly StationSite[] {
  const context = flightStationContext(flight);
  let entry = queries.get(flight);
  if (!entry) {
    entry = { blocks: new Map() };
    queries.set(flight, entry);
  }
  if (entry.latest?.explored === explored && entry.latest.radius === radius) {
    return entry.latest.sites;
  }
  const block = (value: number) => Math.floor(wrapCoordinate(GALAXY_SIDE, value) / BLOCK);
  const keys = new Set<string>();
  for (const { x, y } of exploredFlownCells(explored)) {
    for (let dx = -radius; dx <= radius; dx += BLOCK / 2) {
      for (let dy = -radius; dy <= radius; dy += BLOCK / 2) {
        keys.add(`${block(x + dx)},${block(y + dy)}`);
      }
    }
    keys.add(`${block(x + radius)},${block(y + radius)}`);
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
    radius,
    sites: [...sites.values()].filter((site) => insideExplored(radius, explored, site)),
  };
  return entry.latest.sites;
}
