import { claimHostileStationDefeat } from "../hostileStations/index.ts";
import type { FlightEvent, FlightState, SpaceObject } from "../types.ts";

/**
 * Credits a destroyed hostile station once, before cleanup or depletion leaves flight. Returns
 * whether the enemy's wreck has a drop to release: any but a station's that was already paid.
 */
export function creditHostileStation(
  flight: FlightState,
  events: FlightEvent[],
  body: SpaceObject,
): boolean {
  if (body.enemy?.archetype !== "hostileStation") {
    return true;
  }
  const defeat = claimHostileStationDefeat(flight, body);
  if (!defeat) {
    return false;
  }
  const { amount, id } = defeat;
  if (!events.some((event) => event.type === "hostileStationDefeated" && event.id === id)) {
    const depleted = events.findIndex((event) => event.type === "depleted");
    events.splice(depleted < 0 ? events.length : depleted, 0, {
      id,
      type: "hostileStationDefeated",
    });
  }
  return amount > 0;
}
