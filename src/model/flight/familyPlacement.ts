import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { FAMILY_CURRENT_DISTANCE, STORY_PLACES, STORY_SPACING } from "../../data/storyPlaces.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { CHARTING_RADIUS } from "../../data/world.ts";
import {
  type Current,
  pointOnCurrent,
  worldCurrentsByCell,
  worldCurrentsNear,
  worldNearestOnCurrent,
} from "../currents.ts";
import { storyPlaceClear } from "../storyPlaces.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import {
  canonicalPosition,
  flightWorldContext,
  type WorldContext,
  worldDistance,
} from "../world/index.ts";
import {
  destinationClear,
  LATER_START_DISTANCE,
  placedStoryPlaces,
} from "./destinationPlacement.ts";

/** Arc step between the points tried along a current, and between those ridden down it. */
const ARC_STEP = 200;
/** World units a tried point keeps inside the limits of the family's distance band. */
const INSET = 5;
const GALAXY = 3;
export const FAMILY = "family";

/** The current whose centre line passes nearest a point, among those within the family's reach. */
function nearestCurrent(world: WorldContext, point: Vec): { arc: number; current: Current } | null {
  let best: { arc: number; current: Current } | null = null;
  let nearest: number = FAMILY_CURRENT_DISTANCE.most;
  for (const current of worldCurrentsNear(world, GALAXY, FAMILY_CURRENT_DISTANCE.most, point)) {
    const { arc, distance } = worldNearestOnCurrent(world, current, point);
    if (distance <= nearest) {
      nearest = distance;
      best = { arc, current };
    }
  }
  return best && nearest >= FAMILY_CURRENT_DISTANCE.least ? best : null;
}

/**
 * How much nearer to Marlo the whales' current carries Ada from where it passes the family at
 * `point`: zero when it leads away, or when no current passes within the family's distance.
 */
export function familyLead(world: WorldContext, marlo: Vec, point: Vec): number {
  const passing = nearestCurrent(world, point);
  if (!passing) {
    return 0;
  }
  const { arc, current } = passing;
  const from = worldDistance(world, marlo, pointOnCurrent(current, arc).point);
  let closest = from;
  for (let at = arc + ARC_STEP; at < current.length + ARC_STEP; at += ARC_STEP) {
    const { point: ridden } = pointOnCurrent(current, Math.min(at, current.length));
    closest = Math.min(closest, worldDistance(world, marlo, ridden));
  }
  return from - closest;
}

/**
 * The family's sites beside a current that leads back to Marlo, the longest lead first. Each
 * keeps the story place distances and the destination clearances (gameplay/rules.md "Features at
 * story places"); its formation is still to be fitted. An undefined entry ends a piece of the
 * search with no site.
 */
export function* familyCurrentSites(
  content: GameContent,
  flight: FlightState,
): Iterable<Vec | undefined> {
  const chapter = STORY_PLACES[GALAXY]!;
  const placed = new Map(placedStoryPlaces(flight, chapter.places));
  placed.delete(FAMILY);
  const marlo = placed.get(chapter.places[0]!);
  if (!marlo) {
    return;
  }
  const world = flightWorldContext(flight);
  const { least, most } = FAMILY_CURRENT_DISTANCE;
  const sites: { lead: number; point: Vec }[] = [];
  const reach = STORY_SPACING.longestLeg + most;
  for (const current of worldCurrentsByCell(world, GALAXY, reach, marlo)) {
    yield undefined;
    if (!current) {
      continue;
    }
    const inner = Math.max(least, current.width / 2 + CURRENTS.clearance) + INSET;
    const outer = most - INSET;
    for (let arc = 0; arc <= current.length; arc += ARC_STEP) {
      const { point: on, tangent } = pointOnCurrent(current, arc);
      for (const offset of [inner, (inner + outer) / 2, outer]) {
        for (const side of [offset, -offset]) {
          const point = { x: on.x - tangent.y * side, y: on.y + tangent.x * side };
          canonicalPosition(flight, point);
          if (
            Math.hypot(point.x, point.y) <= CHARTING_RADIUS &&
            worldDistance(world, { x: 0, y: 0 }, point) >= LATER_START_DISTANCE &&
            storyPlaceClear(world, chapter, placed, FAMILY, point)
          ) {
            const lead = familyLead(world, marlo, point);
            if (lead > 0) {
              sites.push({ lead, point });
            }
          }
        }
      }
    }
  }
  sites.sort((a, b) => b.lead - a.lead);
  const others = {
    ...flight,
    objects: flight.objects.filter(({ id }) => id !== FAMILY),
  };
  for (const { point } of sites) {
    if (destinationClear(content, others, point)) {
      yield point;
    } else {
      yield undefined;
    }
  }
}

/** Whether the save holds a story place where it is: Ada has found it, or a quest step shows it. */
function held(progress: GalaxyProgress, id: string): boolean {
  return (
    progress.introduced ||
    progress.questComplete ||
    progress.known.includes(id) ||
    progress.markerKnowledge?.[id] !== undefined
  );
}

/**
 * Whether the family still takes a site beside a current: it has none saved, or Ada has not found
 * it and its saved site has no current that leads back to Marlo.
 */
export function familySiteOpen(
  progress: GalaxyProgress,
  flight: FlightState,
  marlo: Vec | undefined,
): boolean {
  const saved = progress.requiredSites?.[FAMILY];
  return (
    !saved ||
    (!held(progress, FAMILY) &&
      marlo !== undefined &&
      familyLead(flightWorldContext(flight), marlo, saved) <= 0)
  );
}
