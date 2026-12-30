import type { Vec } from "../../../data/types.ts";
import { BEAM } from "../../../data/weaponCatalog.ts";
import { sceneryBound, type Silhouette, worldSceneryContact } from "../../asteroids.ts";
import { outlineContact, type Parts, partsReach, rayCircle, worldParts } from "../../convex.ts";
import { impactSurface } from "../../projectileImpact.ts";
import { coveredContact } from "../../rockPassage.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldPoint } from "../../world/index.ts";

export function beamPoint(origin: Vec, direction: Vec, at: number): Vec {
  return { x: origin.x + direction.x * at, y: origin.y + direction.y * at };
}

/**
 * The line a shown Phaser beam draws and hits along, Ada's or an enemy's: from the gun's current
 * muzzle to its fire-time endpoint, which stays fixed in the world.
 */
export function shownBeam(flight: FlightState, muzzle: Vec, end: Vec): { from: Vec; to: Vec } {
  return { from: muzzle, to: worldPoint(flightWorldContext(flight), muzzle, end) };
}

/** Use the same two-unit samples for beam bodies, including the exact end of the segment. */
export function sampleBeam<T>(
  origin: Vec,
  direction: Vec,
  start: number,
  end: number,
  contactAt: (point: Vec) => T | null,
): { at: number; contact: T; point: Vec } | null {
  for (let at = start; at <= end; at = at < end && at + 2 > end ? end : at + 2) {
    const point = beamPoint(origin, direction, at);
    const contact = contactAt(point);
    if (contact !== null) {
      return { at, contact, point };
    }
  }
  return null;
}

/**
 * Where a beam first meets a scenery object where it is drawn (its silhouette, else its circle),
 * within the beam half-width: the bounding circle's entry, refined in 2-unit steps. Samples inside
 * the footprint of a point of interest the rock passes beneath count for nothing.
 */
export function sceneryEntry(
  flight: FlightState,
  origin: Vec,
  direction: Vec,
  range: number,
  frame: number,
  drawn: Silhouette | null,
  halfWidth: number,
  object: SpaceObject,
): number | null {
  const image = worldPoint(flightWorldContext(flight), origin, object);
  const bound = sceneryBound(object, halfWidth, drawn);
  const entry = rayCircle(origin, direction, range, image, bound);
  if (entry === null || !drawn) {
    return entry !== null && coveredContact(beamPoint(origin, direction, entry), object)
      ? null
      : entry;
  }
  const imageObject = flight.topology ? { ...object, ...image } : object;
  const exit = Math.min(range, entry + 2 * bound);
  return (
    sampleBeam(origin, direction, entry, exit, (point) =>
      coveredContact(point, object)
        ? null
        : halfWidth === BEAM.halfWidth
          ? outlineContact(drawn.frames[frame] ?? drawn.frames[0]!, imageObject, point, halfWidth)
          : worldSceneryContact(
              flightWorldContext(flight),
              imageObject,
              point,
              halfWidth,
              frame,
              drawn,
            ),
    )?.at ?? null
  );
}

/** Locate the first sampled contact and its actual drawn surface. */
export function outlineBeamStrike(
  line: { origin: Vec; heading: Vec; range: number; halfWidth: number },
  center: Vec,
  outline: Parts,
): { at: number; point: Vec } | null {
  const { halfWidth, heading, origin, range } = line;
  const bound = partsReach(worldParts(outline)) + halfWidth;
  const entry = rayCircle(origin, heading, range, center, bound);
  if (entry === null) {
    return null;
  }
  const hit = sampleBeam(origin, heading, entry, Math.min(range, entry + 2 * bound), (point) =>
    outlineContact(outline, center, point, halfWidth),
  );
  return (
    hit && {
      at: hit.at,
      point: impactSurface(
        { contact: hit.contact, projected: false, radius: halfWidth },
        hit.point,
      ),
    }
  );
}
