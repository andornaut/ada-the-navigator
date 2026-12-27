import type { Vec } from "../../data/types.ts";
import type { FlightState, SpaceObject } from "../types.ts";

const reserved = new WeakMap<FlightState, readonly SpaceObject[]>();

export const holodiskAt = ({ x, y }: Vec): SpaceObject => ({
  hp: 1,
  id: "holodisk",
  kind: "destination",
  radius: 30,
  role: "holodisk",
  x,
  y,
});

/** The site kept clear for a holodisk that has not appeared yet. */
export function reservedDiskSites(flight: FlightState): readonly SpaceObject[] {
  return reserved.get(flight) ?? [];
}

/** Keeps `at` clear for the galaxy's holodisk while there is no physical pickup. */
export function reserveDiskSite(flight: FlightState, at: Vec): void {
  const [held] = reservedDiskSites(flight);
  if (held?.x !== at.x || held.y !== at.y) {
    reserved.set(flight, [holodiskAt(at)]);
  }
}

export function releaseDiskSite(flight: FlightState): void {
  reserved.delete(flight);
}
