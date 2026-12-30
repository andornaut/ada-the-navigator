import { ANDROMEDA_LAMPS } from "../data/andromeda.ts";
import { ECONOMY } from "../data/economy.ts";
import type { GameContent } from "../data/types.ts";
import { placementRadius } from "./asteroids.ts";
import type { SpaceObject } from "./types.ts";

/** A friendly destination's, station's or lit lamp's exclusion zone; enemy actors have none. */
export function exclusionZoneRadius(content: GameContent, object: SpaceObject): number | null {
  return object.kind === "destination"
    ? object.role === ANDROMEDA_LAMPS.lightRole
      ? ANDROMEDA_LAMPS.light
      : content.tuning.exclusionRadius
    : object.kind === "station"
      ? ECONOMY.station.exclusionRadius
      : null;
}

/**
 * How far from an object placement keeps rocks and other layout: its exclusion zone, or for Marlo
 * the outer edge of the rocks round him when that is farther.
 */
export function layoutZoneRadius(content: GameContent, object: SpaceObject): number | null {
  const zone = exclusionZoneRadius(content, object);
  return zone !== null && object.id === "whale"
    ? Math.max(
        zone,
        ...content.tuning.whaleDebris.map(
          ({ asteroid, distance }) =>
            distance + placementRadius({ asteroid, kind: "debris", radius: 0 }),
        ),
      )
    : zone;
}
