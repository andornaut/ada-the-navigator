import { clamp } from "@andornaut/game-kit/runtime/numbers";

import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { SHIP_PHYSICS } from "../../data/shipPhysics.ts";
import type { Vec } from "../../data/types.ts";
import {
  type Current,
  pointOnCurrent,
  worldCurrentsNear,
  worldNearestOnCurrent,
} from "../currents.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import {
  flightWorldContext,
  type WorldContext,
  worldDistance,
  worldPoint,
} from "../world/index.ts";

export const WHIRLPOOL_SONG_TARGET = "whirlpool:family-song";

interface SongRoute {
  readonly current: Current;
  readonly entry: number;
  readonly exit: number;
}

const routes = new WeakMap<FlightState, { family: Vec; whale: Vec; route: SongRoute | null }>();

/** Find a downstream leg with useful flow and a bounded detour on the return trip. */
export function planWhirlpoolSong(world: WorldContext, family: Vec, whale: Vec): SongRoute | null {
  const end = worldPoint(world, family, whale);
  const direct = worldDistance(world, family, whale);
  const centre = { x: (family.x + end.x) / 2, y: (family.y + end.y) / 2 };
  const rideCost = SHIP_PHYSICS.ada.maxSpeed / (SHIP_PHYSICS.ada.maxSpeed + CURRENTS.peakFlow);
  // Allow a local detour within one current placement cell at base engine speed.
  let bestCost = direct + CURRENTS.cellSize;
  let route: SongRoute | null = null;
  for (const current of worldCurrentsNear(world, 3, direct / 2 + CURRENTS.fade, centre)) {
    const samples = current.stations.flatMap((arc, i) =>
      arc >= CURRENTS.fade && arc <= current.length - CURRENTS.fade
        ? [
            {
              approach: worldDistance(world, family, current.points[i]!),
              arc,
              onward: worldDistance(world, whale, current.points[i]!),
            },
          ]
        : [],
    );
    for (const entry of samples) {
      for (const exit of samples) {
        const ride = exit.arc - entry.arc;
        if (
          ride < 2 * CURRENTS.fade ||
          exit.onward >= direct ||
          entry.onward - exit.onward < CURRENTS.fade
        ) {
          continue;
        }
        const cost = entry.approach + ride * rideCost + exit.onward;
        if (cost < bestCost) {
          bestCost = cost;
          route = { current, entry: entry.arc, exit: exit.arc };
        }
      }
    }
  }
  return route;
}

/** Guide to the same downstream leg after a drift or Continue, with the whale always reachable. */
export function whirlpoolSongWaypoint(
  flight: FlightState,
  progress: Pick<GalaxyProgress, "holodisk" | "stage">,
): Vec | null {
  if (flight.galaxy !== 3 || progress.stage !== 4 || progress.holodisk) {
    return null;
  }
  const site = (id: string) =>
    flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
  const family = site("family");
  const whale = site("whale");
  if (!family || !whale) {
    return null;
  }
  const world = flightWorldContext(flight);
  let cached = routes.get(flight);
  if (
    !cached ||
    cached.family.x !== family.x ||
    cached.family.y !== family.y ||
    cached.whale.x !== whale.x ||
    cached.whale.y !== whale.y
  ) {
    cached = {
      family: { x: family.x, y: family.y },
      route: planWhirlpoolSong(world, family, whale),
      whale: { x: whale.x, y: whale.y },
    };
    routes.set(flight, cached);
  }
  if (!cached.route) {
    return null;
  }
  const { current, entry, exit } = cached.route;
  const { arc, distance } = worldNearestOnCurrent(world, current, flight.player);
  const exitPoint = pointOnCurrent(current, exit).point;
  if (
    (arc >= exit && distance <= current.width / 2) ||
    worldDistance(world, flight.player, whale) <= worldDistance(world, exitPoint, whale)
  ) {
    return null;
  }
  const lookAhead = distance < current.width / 4 ? current.width / 2 : 0;
  const point = pointOnCurrent(current, clamp(entry, exit, arc + lookAhead)).point;
  return worldPoint(world, flight.player, point);
}
