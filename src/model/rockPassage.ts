import { destinationDrawn } from "../data/destinations.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { isNeedleCourseStart } from "../data/needle.ts";
import { type DrawnRect, POI_ART } from "../data/poiArt.ts";
import type { Vec } from "../data/types.ts";
import { placementRadius } from "./asteroids.ts";
import { hull, outlineContact, type Parts, partsReach, worldParts } from "./convex.ts";
import { enemyPhysicalBody } from "./enemyBody.ts";
import { liveEnemy } from "./geography.ts";
import type { FlightState, PassageSite, SpaceObject } from "./types.ts";
import {
  flightWorldContext,
  worldApart,
  type WorldContext,
  worldDistance,
  worldPoint,
} from "./world/index.ts";

/** A point of interest's drawn outline about its point, in screen px. */
interface PointOfInterest {
  readonly at: Vec;
  readonly outline: Parts;
}

const RECT_OUTLINES = new WeakMap<DrawnRect, Parts>();
function rectOutline(rect: DrawnRect): Parts {
  let outline = RECT_OUTLINES.get(rect);
  if (!outline) {
    const { bottom, left, right, top } = rect;
    outline = [
      hull([
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom },
      ]),
    ];
    RECT_OUTLINES.set(rect, outline);
  }
  return outline;
}

/** A square of side 2 `radius` about the point, for a destination without listed art. */
function radiusRect(radius: number): DrawnRect {
  return { bottom: radius, left: -radius, right: radius, top: -radius };
}

/**
 * The points of interest in flight and `sites`, each with its drawn outline: stations, drawn
 * destinations and course starts (outposts by their role, others by their radius), intact hostile stations and
 * turret platforms, and landmarks and sites that draw above rocks.
 */
function pointsOfInterest(flight: FlightState, sites: readonly PassageSite[]): PointOfInterest[] {
  const fromObjects = flight.objects.flatMap((object): PointOfInterest[] => {
    if (object.hp <= 0) {
      return [];
    }
    if (object.kind === "station") {
      return [{ at: object, outline: rectOutline(POI_ART.stations[flight.galaxy]) }];
    }
    if (object.kind === "destination") {
      // A course start draws nothing, but a rock over it still passes so none blocks the channel.
      if (!destinationDrawn(object.id) && !isNeedleCourseStart(object.id)) {
        return [];
      }
      const art =
        POI_ART.outposts[object.role ?? object.id] ??
        (object.id === "hub" ? POI_ART.stations[flight.galaxy] : undefined);
      return [{ at: object, outline: rectOutline(art ?? radiusRect(object.radius)) }];
    }
    const { enemy } = object;
    if (
      (enemy?.archetype === "hostileStation" || enemy?.archetype === "platform") &&
      liveEnemy(object)
    ) {
      const body = enemyPhysicalBody(ROUTE_POSITION[flight.galaxy], enemy);
      return [{ at: object, outline: body ?? rectOutline(radiusRect(object.radius)) }];
    }
    return [];
  });
  const fromSites = sites
    .filter(({ wreck }) => !wreck)
    .map((site) => ({ at: site, outline: rectOutline(POI_ART.landmarks[site.kind]) }));
  return [...fromObjects, ...fromSites];
}

/**
 * Whether an object is a rock that passes: a static or moving asteroid. Debris-river rocks and
 * the whale's quest debris keep their authored behaviour (gameplay/rules.md "Spawn targets"),
 * so the debris trapping the whale stays solid to Ada's shots.
 */
export function passableRock(object: SpaceObject): boolean {
  return (
    object.hp > 0 &&
    !object.river &&
    !object.id.startsWith("whale-debris:") &&
    (object.kind === "rock" || (object.kind === "debris" && object.asteroid !== undefined))
  );
}

/** The points of interest a rock passes beneath, and the margin about each footprint. */
interface Passage {
  readonly gap: number;
  readonly over: readonly PointOfInterest[];
  readonly world: WorldContext;
}

const PASSING = new WeakMap<object, Passage>();

/**
 * Records each rock whose footprint, with `gap`, overlaps a point of interest's drawn outline
 * (gameplay/rules.md "Spawn targets"), with the points of interest it overlaps: it draws
 * beneath them, and its contacts inside their footprints count for nothing until it no longer
 * overlaps. Call once per simulation step, before contacts; points of interest farther than
 * `range` from Ada, beyond the loaded rocks, are skipped.
 */
export function updateRockPassage(
  gap: number,
  range: number,
  sites: readonly PassageSite[],
  flight: FlightState,
): void {
  const world = flightWorldContext(flight);
  const points = pointsOfInterest(
    flight,
    sites.filter((site) => worldDistance(world, flight.player, site) <= range),
  );
  // outlineContact finds nothing at or beyond an outline's reach plus the radius.
  const reaches = points.map(({ outline }) => partsReach(worldParts(outline)));
  for (const object of flight.objects) {
    if (!passableRock(object)) {
      PASSING.delete(object);
      continue;
    }
    const radius = placementRadius(object) + gap;
    // Most rocks lie far from every point of interest, so the list is made at the first overlap.
    let over: PointOfInterest[] | undefined;
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      if (
        !worldApart(world, object, point.at, reaches[index]! + radius) &&
        outlineContact(point.outline, worldPoint(world, object, point.at), object, radius)
      ) {
        (over ??= []).push(point);
      }
    }
    if (over) {
      PASSING.set(object, { gap, over, world });
    } else {
      PASSING.delete(object);
    }
  }
}

/** Whether a rock passes beneath a point of interest now, so it draws beneath it. */
export function rockPassing(object: object): boolean {
  return PASSING.has(object);
}

/**
 * Whether a contact or hit at world `point` on `object` lies inside the footprint (drawn outline
 * plus the placement gap) of a point of interest the rock passes beneath, so it counts for
 * nothing: no collision, damage or ricochet. False for every object that is not passing.
 */
export function coveredContact(point: Vec, object: object): boolean {
  const passage = PASSING.get(object);
  return (
    passage !== undefined &&
    passage.over.some(
      ({ at, outline }) =>
        outlineContact(outline, worldPoint(passage.world, point, at), point, passage.gap) !== null,
    )
  );
}
