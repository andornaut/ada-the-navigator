import { randomStream } from "@andornaut/game-kit/runtime/random";

import {
  FIRST_STORY_DISTANCE,
  FIRST_STORY_PLACES,
  HOSTILE_STATION_CLEARANCE,
} from "../../data/firstStoryPlace.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import { STORY_PLACES } from "../../data/storyPlaces.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import {
  type Current,
  pointOnCurrent,
  worldCurrentsByCell,
  worldCurrentsNear,
  worldNearestOnCurrent,
} from "../currents.ts";
import { hostileStationSites } from "../hostileStations/index.ts";
import type { Pieces } from "../pieces.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import { canonicalPosition, flightWorldContext, worldDistance } from "../world/index.ts";
import { destinationClear, destinationCrowded } from "./destinationPlacement.ts";

/** Draws before a galaxy counts as holding no site; one in a few of them is clear. */
const DRAWS = 2000;
/** Rounding a saved point leaves it this close to the centre line it was drawn on. */
const CENTRE_LINE = 0.01;

/** Whether a current can trap Marlo, whose first story place stands on a centre line. */
const traps = (current: Current): boolean => !current.debris && current.length > 2 * CURRENTS.fade;

const inRange = (flight: FlightState, point: Vec): boolean => {
  const distance = worldDistance(flightWorldContext(flight), { x: 0, y: 0 }, point);
  return distance >= FIRST_STORY_DISTANCE.least && distance <= FIRST_STORY_DISTANCE.most;
};

/** Whether a hostile station's seeded site is near enough for its formation to attack Ada there. */
function besideHostileStation(flight: FlightState, point: Vec): boolean {
  const world = flightWorldContext(flight);
  const side = 2 * HOSTILE_STATION_CLEARANCE;
  return hostileStationSites(
    { ...world, galaxy: flight.galaxy, geographySeed: flight.seed },
    {
      height: side,
      width: side,
      x: point.x - HOSTILE_STATION_CLEARANCE,
      y: point.y - HOSTILE_STATION_CLEARANCE,
    },
  ).some((site) => worldDistance(world, site, point) < HOSTILE_STATION_CLEARANCE);
}

/** Whether the drawn first story place may stand at `point` (gameplay/rules.md). */
export function firstStorySiteClear(
  content: GameContent,
  flight: FlightState,
  point: Vec,
): boolean {
  if (!inRange(flight, point) || besideHostileStation(flight, point)) {
    return false;
  }
  if (!CURRENTS.galaxies.includes(flight.galaxy)) {
    return destinationClear(content, flight, point);
  }
  const world = flightWorldContext(flight);
  return (
    !destinationCrowded(content, flight, point) &&
    worldCurrentsNear(world, flight.galaxy, 0, point).some((current) => {
      const { arc, distance } = worldNearestOnCurrent(world, current, point);
      return (
        traps(current) &&
        distance <= CENTRE_LINE &&
        arc >= CURRENTS.fade &&
        arc <= current.length - CURRENTS.fade
      );
    })
  );
}

/**
 * The save's ordered sites for the galaxy's drawn first story place: every clear position in
 * range is equally likely, on a current's centre line in a galaxy with currents. An undefined
 * entry ends a piece of the search with no site.
 */
export function* firstStorySites(
  content: GameContent,
  flight: FlightState,
): Iterable<Vec | undefined> {
  const next = randomStream(flight.seed, `first-story-place:${flight.galaxy}`);
  const { least, most } = FIRST_STORY_DISTANCE;
  const currents: Current[] | null = CURRENTS.galaxies.includes(flight.galaxy) ? [] : null;
  if (currents) {
    const world = flightWorldContext(flight);
    for (const current of worldCurrentsByCell(world, flight.galaxy, most, { x: 0, y: 0 })) {
      if (current && traps(current)) {
        currents.push(current);
      }
      yield undefined;
    }
  }
  const open = (current: Current) => current.length - 2 * CURRENTS.fade;
  const total = currents?.reduce((sum, current) => sum + open(current), 0) ?? 0;
  if (currents && total <= 0) {
    return;
  }
  const draw = (): Vec => {
    if (!currents) {
      const angle = next() * Math.PI * 2;
      const radius = Math.sqrt(least ** 2 + next() * (most ** 2 - least ** 2));
      return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    }
    let along = next() * total;
    const current =
      currents.find((candidate) => {
        const length = open(candidate);
        if (along < length) {
          return true;
        }
        along -= length;
        return false;
      }) ?? currents[0]!;
    return pointOnCurrent(current, CURRENTS.fade + Math.min(along, open(current))).point;
  };
  for (let index = 0; index < DRAWS; index++) {
    const point = draw();
    canonicalPosition(flight, point);
    if (firstStorySiteClear(content, flight, point)) {
      yield point;
    } else {
      yield undefined;
    }
  }
}

/** Whether the save holds the first story place's position: on its local map, or its quest begun. */
function held(progress: GalaxyProgress, id: string): boolean {
  return (
    progress.introduced ||
    progress.questComplete ||
    progress.storyLead === id ||
    progress.known.includes(id) ||
    progress.markerKnowledge?.[id] !== undefined
  );
}

/**
 * Gives a galaxy's drawn first story place its site before a flight plans anything. A save that
 * holds a position keeps it. Any other site that breaks the rules gives way to a drawn one, and the
 * later places Ada has not found, measured from it, are planned again.
 */
export function* drawFirstStorySite(
  content: GameContent,
  progress: GalaxyProgress,
  flight: FlightState,
): Pieces {
  const id = FIRST_STORY_PLACES[flight.galaxy];
  if (id === undefined || held(progress, id)) {
    return;
  }
  const saved = progress.requiredSites?.[id];
  if (saved && firstStorySiteClear(content, flight, saved)) {
    return;
  }
  let point: Vec | undefined;
  for (point of firstStorySites(content, flight)) {
    if (point) {
      break;
    }
    yield;
  }
  if (!point) {
    throw new RangeError(`No clear site for first story place ${id}`);
  }
  const later = STORY_PLACES[flight.galaxy]!.places.filter(
    (place) => !progress.known.includes(place) && progress.markerKnowledge?.[place] === undefined,
  );
  progress.requiredSites = {
    ...Object.fromEntries(
      Object.entries(progress.requiredSites ?? {}).filter(([place]) => !later.includes(place)),
    ),
    [id]: point,
  };
}
