import { ANDROMEDA_PLACES } from "./andromeda.ts";
import { NEEDLE_PLACES } from "./needle.ts";
import { PHANTOM_DESTINATIONS } from "./phantom.ts";
import type { GalaxyNumber } from "./types.ts";
import { CHARTING_RADIUS } from "./world.ts";

/**
 * The place each galaxy's story is laid out from, drawn at random once a save (gameplay/rules.md
 * "First story place"). Andromeda's beacon keeps its guide line, so Pip is drawn a leg from it.
 */
export const FIRST_STORY_PLACES: Readonly<Partial<Record<GalaxyNumber, string>>> = {
  1: "growers",
  2: "hub",
  3: "whale",
  4: NEEDLE_PLACES[0],
  5: ANDROMEDA_PLACES.pip,
  6: PHANTOM_DESTINATIONS[0],
};

/** How far from the flight start a drawn first story place stands, in world units. */
export const FIRST_STORY_DISTANCE = { least: 3000, most: CHARTING_RADIUS } as const;

/**
 * A drawn first story place keeps this far from every hostile station site, so none of its
 * formation sees Ada there: the defenders' distance from the station, their patrol reach and
 * their sight, then Ada's farthest point while she meets a ship moored at the hub.
 */
export const HOSTILE_STATION_CLEARANCE = 2250;
