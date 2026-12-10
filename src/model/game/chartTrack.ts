/**
 * The chart sale track (gameplay/quests.md "Chart sales"): the track can follow a galaxy's
 * unsold charts row to one station, chosen when tracking starts and held until the charts sell.
 */
import { ECONOMY } from "../../data/economy.ts";
import type { Vec } from "../../data/types.ts";
import { chartsQuestId } from "../chartSales.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { stationSite } from "./stationVisits.ts";

/** The widest search for an undiscovered station, in station cells, on a world with no side. */
const SEARCH_CELLS = 16;

/** The id of the site nearest Ada, or null with none. */
function nearest(f: FlightState, sites: readonly (Vec & { readonly id: string })[]): string | null {
  const world = flightWorldContext(f);
  let best: { readonly gap: number; readonly id: string } | null = null;
  for (const site of sites) {
    const gap = worldDistance(world, f.player, site);
    if (!best || gap < best.gap) {
      best = { gap, id: site.id };
    }
  }
  return best?.id ?? null;
}

/**
 * The station a chart sale track guides to: the nearest of the discovered stations, else the
 * nearest station in the galaxy, which tracking reveals. Null where no station is found.
 */
export function nearestChartStation(discovered: readonly string[], f: FlightState): string | null {
  const known = nearest(
    f,
    [...new Set(discovered)].flatMap((id) => stationSite(f, id) ?? []),
  );
  if (known !== null) {
    return known;
  }
  // Widen the search until it finds a station: one inside a radius is nearer than any outside it.
  const context = flightStationContext(f);
  const { cellSize } = ECONOMY.station;
  const widest = flightWorldContext(f).worldSide ?? cellSize * SEARCH_CELLS;
  for (let radius = cellSize; ; radius *= 2) {
    const found = nearest(f, worldStationsNear(context, ECONOMY, f.galaxy, radius, f.player));
    if (found !== null || radius >= widest) {
      return found;
    }
  }
}

/** The station the chart sale track holds while Ada tracks the galaxy's charts row. */
export function chartTrackStation(f: Pick<FlightState, "galaxy" | "track">): string | null {
  const { track } = f;
  return track?.kind === "quest" && track.id === chartsQuestId(f.galaxy)
    ? (track.station ?? null)
    : null;
}
