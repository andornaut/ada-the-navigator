// What the scene reads of The late letter, apart from its rules so that the save codecs, which load
// the model's index, load no flight code.
import { ECONOMY } from "../../data/economy.ts";
import type { Vec } from "../../data/types.ts";
import { worldNearestSettlerStation } from "../andromeda/places/index.ts";
import type { FlyingShip } from "../friendlyFlight.ts";
import { flightStationContext } from "../stations/index.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";

/** From the Last Lamp to Glim's moored ship, in world units: level with it on screen. */
const BERTH = { x: 34, y: -34 };
/** The way Glim's moored ship faces. */
export const GLIM_MOORED: Vec = { x: 1, y: 0 };

/** Glim's ship on its way home, which is never saved: a resumed flight finds it moored. */
export interface HomewardShip extends FlyingShip {
  leaving?: { age: number; readonly heading: Vec };
  /** The index of the lamp it heads for. */
  next: number;
}
export const homewardShips = new WeakMap<FlightState, HomewardShip>();

export const glimBerth = ({ x, y }: Vec): Vec => ({ x: x + BERTH.x, y: y + BERTH.y });

/** Glim's ship for the scene: moored at the Last Lamp until it flies, then none. */
export function glimShip(
  flight: FlightState,
  { place, step }: { readonly place: Vec; readonly step: number },
): (Vec & { readonly facing: Vec; readonly thrust: boolean }) | undefined {
  if (step > 2) {
    return undefined;
  }
  const ship = step === 2 ? homewardShips.get(flight) : undefined;
  return ship
    ? { facing: ship.facing, thrust: true, x: ship.x, y: ship.y }
    : { ...glimBerth(place), facing: GLIM_MOORED, thrust: false };
}

const homes = new WeakMap<FlightState, string>();

/** The settlers' station where Glim's ship is moored once the story is over. */
export function glimHome(flight: FlightState, progress: GalaxyProgress): string {
  const known = progress.andromeda?.station ?? homes.get(flight);
  if (known) {
    return known;
  }
  const { lane, place } = progress.friendStory!;
  const from = lane?.from ?? place;
  const { id } = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, from);
  homes.set(flight, id);
  return id;
}
