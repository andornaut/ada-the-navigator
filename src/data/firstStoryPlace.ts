import { TARGET_MARKER_RANGE } from "./ranges.ts";
import type { GalaxyNumber } from "./types.ts";
import { CHARTING_RADIUS } from "./world.ts";

/** The first story places drawn at random once a save (gameplay/rules.md "First story place"). */
export const FIRST_STORY_PLACES: Readonly<Partial<Record<GalaxyNumber, string>>> = {
  1: "growers",
  2: "hub",
  3: "whale",
};

/** How far from the flight start a drawn first story place stands, in world units. */
export const FIRST_STORY_DISTANCE = { least: TARGET_MARKER_RANGE, most: CHARTING_RADIUS } as const;

/**
 * A drawn first story place keeps this far from every hostile station site, so none of its
 * formation sees Ada there: the defenders' distance from the station, their patrol reach and
 * their sight, then Ada's farthest point while she meets a ship moored at the hub.
 */
export const HOSTILE_STATION_CLEARANCE = 1850;
