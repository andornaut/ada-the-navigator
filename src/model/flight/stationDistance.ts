import { ECONOMY } from "../../data/economy.ts";
import { WIDEST_VIEW } from "../../data/screen.ts";
import type { Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { FLIGHT_START } from "./flightShared.ts";

/** A fight that reaches `fight` from its site stays out of Ada's view from a station this far off. */
export const fightStationDistance = (fight: number): number =>
  fight + Math.hypot(WIDEST_VIEW.width, WIDEST_VIEW.height) / 2;

/** How far a site is from the nearest friendly station, up to the distance a fight needs. */
function stationGap(flight: FlightState, fight: number): (site: Vec) => number {
  const world = flightWorldContext(flight);
  const stations = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    GALAXY_SIDE,
    FLIGHT_START,
  );
  const enough = fightStationDistance(fight);
  return (site) =>
    Math.min(enough, ...stations.map((station) => worldDistance(world, station, site)));
}

/** Whether a site is at a fight's distance from every friendly station. */
export function clearOfStations(flight: FlightState, fight: number): (site: Vec) => boolean {
  const gap = stationGap(flight, fight);
  const enough = fightStationDistance(fight);
  return (site) => gap(site) >= enough;
}

/**
 * Sites for a fight in order of preference (gameplay/rules.md "Fights and stations"): those at the
 * fight's distance from every friendly station keep their order, then the others follow, the
 * farthest from any station first.
 */
export function awayFromStations<Site extends Vec>(
  flight: FlightState,
  fight: number,
  sites: readonly Site[],
): Site[] {
  const gap = stationGap(flight, fight);
  return sites
    .map((site) => ({ gap: gap(site), site }))
    .sort((a, b) => b.gap - a.gap)
    .map(({ site }) => site);
}
