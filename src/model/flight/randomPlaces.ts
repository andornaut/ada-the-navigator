import { STORY_SPACING } from "../../data/storyPlaces.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { CHARTING_RADIUS } from "../explored.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { destinationClear, LATER_START_DISTANCE } from "./destinationPlacement.ts";
import { besideHostileStation } from "./firstStoryPlace.ts";

/** Draws before a galaxy counts as holding no site for a place. */
const DRAWS = 2000;

/** The first drawn position `clear` accepts; every position in the charting circle is equally likely. */
export function drawRandomPlace(next: () => number, clear: (point: Vec) => boolean): Vec {
  for (let index = 0; index < DRAWS; index++) {
    const angle = next() * Math.PI * 2;
    const radius = Math.sqrt(next()) * CHARTING_RADIUS;
    const point = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
    if (clear(point)) {
      return point;
    }
  }
  throw new RangeError("No clear site for a random story place");
}

/** Whether `point` keeps a random story place's distance from the flight start and `others`. */
export function randomPlaceSpaced(
  flight: FlightState,
  others: readonly Vec[],
  point: Vec,
): boolean {
  const world = flightWorldContext(flight);
  return (
    worldDistance(world, { x: 0, y: 0 }, point) >= LATER_START_DISTANCE &&
    others.every((other) => worldDistance(world, other, point) >= STORY_SPACING.least)
  );
}

/** Whether nothing seeded or placed crowds a body of `radius` at `point`. */
export function randomPlaceOpen(
  content: GameContent,
  flight: FlightState,
  point: Vec,
  radius = 0,
): boolean {
  return destinationClear(content, flight, point, radius) && !besideHostileStation(flight, point);
}
