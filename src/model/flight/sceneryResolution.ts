import type { Vec } from "../../data/types.ts";
import { type Silhouette, worldSceneryBlocksSegment } from "../asteroids.ts";
import { closestOnSegment, type Contact } from "../convex.ts";
import { coveredContact, rockPassing } from "../rockPassage.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightWorldContext, worldApart, type WorldContext, worldPoint } from "../world/index.ts";

export interface SceneryResolution {
  readonly kinds: readonly string[];
  readonly drawnOf: (flight: FlightState, object: SpaceObject) => Silhouette | null;
  /** The widest reach `drawnOf` can return, which rules out far objects before it is asked. */
  readonly drawnReach?: number;
  readonly frameOf: (flight: FlightState, object: SpaceObject) => number;
}

/**
 * Whether a scenery object is certainly too far from `point` for a body of `reach` there to touch
 * it, whatever its silhouette: a screen reach spans at most sqrt(2) as much in the world. False
 * decides nothing.
 */
export function farScenery(
  scenery: Pick<SceneryResolution, "drawnReach">,
  world: WorldContext,
  reach: number,
  point: Vec,
  object: SpaceObject,
): boolean {
  return (
    scenery.drawnReach !== undefined &&
    worldApart(
      world,
      point,
      object,
      (Math.max(scenery.drawnReach, object.radius) + reach) * Math.SQRT2,
    )
  );
}

/**
 * Checks the live scenery against a segment in the caller's local chart. A rock passing beneath a
 * point of interest blocks it unless the segment's nearest approach to the rock lies inside the
 * point of interest's footprint.
 */
export function sceneryBlocksFlightSegment(
  scenery: SceneryResolution,
  world: WorldContext,
  flight: FlightState,
  segment: {
    readonly from: Vec;
    readonly to: Vec;
    readonly clearance: number;
    readonly excludedId?: string;
  },
): boolean {
  const { from, to } = segment;
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const reach = Math.hypot(to.x - from.x, to.y - from.y) / 2 + segment.clearance;
  return flight.objects.some(
    (object) =>
      !farScenery(scenery, world, reach, middle, object) &&
      scenery.kinds.includes(object.kind) &&
      object.hp > 0 &&
      object.id !== segment.excludedId &&
      !(
        rockPassing(object) &&
        coveredContact(
          closestOnSegment(worldPoint(world, segment.from, object), segment.from, segment.to),
          object,
        )
      ) &&
      worldSceneryBlocksSegment(
        world,
        object,
        segment.from,
        segment.to,
        segment.clearance,
        scenery.frameOf(flight, object),
        scenery.drawnOf(flight, object),
      ),
  );
}

/**
 * A body's overlap with a scenery object from `position`, at the object's current frame, with
 * the world point where they meet when the contact finds one.
 */
export type SceneryContactOf = (
  object: SpaceObject,
  position: Vec,
  frame: number,
  drawn: Silhouette | null,
) => (Contact & { readonly point?: Vec }) | null;

const SCENERY_PASSES = 16;
// The least share of a contact's normal a combined push may carry: below it the push would run
// past 50 times the contact's depth.
const SCENERY_COMBINED_MIN = 0.02;

/**
 * Pushes a body at `position` out of overlapping scenery, deepest contact first, reporting each
 * object's first contact with its velocity and identity. In a notch between two silhouette
 * parts the escape normals oppose, so pushing out of one part re-enters the other:
 * a push back against an escape normal already taken from that object goes along the
 * normalized sum of the two instead. A body still overlapping after SCENERY_PASSES has `undo`
 * return it to where its move began (its position, or the heading it turned from), and
 * onContact reflects it off the combined normal, so it bounces rather than freezing. Without an
 * undo it stays where the passes left it. A contact inside the footprint of a point of interest
 * a rock passes beneath counts for nothing. `reach` is how far the body extends from `position`,
 * its drawn outline's in screen px or its circle's in world units: with it, flight objects too
 * far to touch are skipped before `contactOf`. `additional` objects are always tested.
 */
export function resolveScenery(
  scenery: SceneryResolution,
  flight: FlightState,
  contactOf: SceneryContactOf,
  onContact: (normal: Vec, surface: Vec, object: SpaceObject) => void,
  position: Vec,
  undo?: () => void,
  additional: readonly SpaceObject[] = [],
  reach?: number,
): void {
  const world = flightWorldContext(flight);
  const touched = new Set<SpaceObject>();
  const escapes = new Map<SpaceObject, Vec[]>();
  let deepest: { contact: Contact; object: SpaceObject } | null = null;
  const consider = (bounded: boolean, object: SpaceObject): void => {
    if (
      (bounded && reach !== undefined && farScenery(scenery, world, reach, position, object)) ||
      !scenery.kinds.includes(object.kind) ||
      object.hp <= 0
    ) {
      return;
    }
    const drawn = scenery.drawnOf(flight, object);
    // A drawn object is met on the screen, whose offsets are at most sqrt(2) shorter than the
    // world's; a body's screen reach is at most sqrt(2) shorter than its world reach.
    if (
      bounded &&
      reach !== undefined &&
      worldApart(world, position, object, ((drawn?.reach ?? object.radius) + reach) * Math.SQRT2)
    ) {
      return;
    }
    const contact = contactOf(object, position, scenery.frameOf(flight, object), drawn);
    if (
      contact &&
      !coveredContact(contact.point ?? position, object) &&
      (!deepest || contact.depth > deepest.contact.depth)
    ) {
      deepest = { contact, object };
    }
  };
  const deepestAt = () => {
    deepest = null;
    for (const object of flight.objects) {
      consider(true, object);
    }
    for (const object of additional) {
      consider(false, object);
    }
    return deepest as { contact: Contact; object: SpaceObject } | null;
  };
  for (let pass = 0; pass < SCENERY_PASSES; pass++) {
    const deepest = deepestAt();
    if (!deepest) {
      return;
    }
    const { depth, normal } = deepest.contact;
    const taken = escapes.get(deepest.object) ?? [];
    escapes.set(deepest.object, [...taken, normal]);
    const opposed = taken.find((earlier) => earlier.x * normal.x + earlier.y * normal.y < 0);
    const both = opposed && combined([opposed, normal]);
    // Far enough along the combined normal to clear this contact; normals that nearly cancel
    // leave the alternation to the pass limit.
    const along = both ? both.x * normal.x + both.y * normal.y : 0;
    const [push, distance] =
      both && along > SCENERY_COMBINED_MIN
        ? [both, (depth + 0.01) / along]
        : [normal, depth + 0.01];
    position.x += push.x * distance;
    position.y += push.y * distance;
    if (!touched.has(deepest.object)) {
      touched.add(deepest.object);
      onContact(normal, deepest.object.velocity ?? { x: 0, y: 0 }, deepest.object);
    }
  }
  const stuck = undo && deepestAt();
  if (!stuck) {
    return;
  }
  const at = { ...position };
  undo();
  // The escape normals' mean direction, or back along the move where they mostly cancel.
  const taken = escapes.get(stuck.object) ?? [];
  const mean = combined(taken);
  const agree = mean
    ? taken.reduce((sum, d) => sum + d.x * mean.x + d.y * mean.y, 0) > taken.length / 2
    : false;
  const back = combined([{ x: position.x - at.x, y: position.y - at.y }]);
  const normal = (agree ? mean : back) ?? mean ?? stuck.contact.normal;
  onContact(normal, stuck.object.velocity ?? { x: 0, y: 0 }, stuck.object);
}

/** The unit sum of directions, or null when they cancel. */
function combined(directions: readonly Vec[]): Vec | null {
  const sum = directions.reduce((total, d) => ({ x: total.x + d.x, y: total.y + d.y }), {
    x: 0,
    y: 0,
  });
  const size = Math.hypot(sum.x, sum.y);
  return size > 1e-6 ? { x: sum.x / size, y: sum.y / size } : null;
}
