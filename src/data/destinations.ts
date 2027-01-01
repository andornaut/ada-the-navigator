import type { LandmarkKind } from "./jobs.ts";
import { isNeedleCourseStart } from "./needle.ts";

/**
 * A place's map symbol (art/map.md "Symbols"): a station, the mining hub, galaxy one's three
 * outposts by name, a character, a ship to find, any other story destination, the holodisk, each
 * landmark kind, or a held job's own spot.
 */
export type MapSymbol =
  | LandmarkKind
  | "destination"
  | "growers"
  | "holodisk"
  | "hostileStation"
  | "job"
  | "miningHub"
  | "person"
  | "salvagers"
  | "ship"
  | "station"
  | "workshop";

export interface DestinationData {
  /**
   * The Map kind, its symbol (art/map.md "Symbols", gameplay/player-copy.md "Map place panel").
   */
  readonly mapKind: MapSymbol;
  /**
   * Whether the destination draws in flight. Cartwheel's miner and visitors do not: their buoy
   * and moored craft stand for them. Needle's course starts have no entry and draw nothing
   * either (destinationDrawn).
   */
  readonly drawn: boolean;
  /**
   * Its name inside a sentence, as objectives and job titles use it: with its article, or a
   * character's own name (gameplay/quests.md "Repeatable activities"). Null for a place no
   * sentence names.
   */
  readonly sentence: string | null;
}

/**
 * Each story destination's data: galaxy one's outposts, the mining hub and the holodisk waypoint
 * take their own Map kinds, and every other story place the story-place chip. The characters and
 * ships of gameplay/rules.md "Place icons" take theirs, and a place without an entry the flag.
 */
export const DESTINATIONS: Readonly<Record<string, DestinationData>> = {
  elderLoom: { drawn: true, mapKind: "person", sentence: null },
  family: { drawn: true, mapKind: "person", sentence: "the whale family" },
  firstLostShip: { drawn: true, mapKind: "ship", sentence: null },
  growers: { drawn: true, mapKind: "growers", sentence: "the growers' outpost" },
  holodisk: { drawn: true, mapKind: "holodisk", sentence: null },
  hub: { drawn: true, mapKind: "miningHub", sentence: "the mining hub" },
  miner: { drawn: false, mapKind: "person", sentence: null },
  pip: { drawn: true, mapKind: "person", sentence: null },
  salvagers: { drawn: true, mapKind: "salvagers", sentence: "the salvagers' yard" },
  secondLostShip: { drawn: true, mapKind: "ship", sentence: null },
  visitors: { drawn: false, mapKind: "person", sentence: null },
  whale: { drawn: true, mapKind: "person", sentence: "Marlo" },
  workshop: { drawn: true, mapKind: "workshop", sentence: "the workshop" },
};

/** The sentence name for a procedural station Ada has yet to discover. */
export const STATION_SENTENCE = "the station";

const DELIVERY_KINDS: readonly MapSymbol[] = ["growers", "miningHub", "salvagers", "workshop"];

/**
 * Whether a story destination takes deliveries (gameplay/quests.md "Job types"): the outposts,
 * and the mining hub as a station-kind place. Other story places never do.
 */
export function deliveryDestination(id: string): boolean {
  const kind = DESTINATIONS[id]?.mapKind;
  return kind !== undefined && DELIVERY_KINDS.includes(kind);
}

/** Whether a symbol marks a friendly place to dock: a station or the mining hub. */
export const stationSymbol = (symbol: string | undefined): boolean =>
  symbol === "station" || symbol === "miningHub";

/**
 * Whether a destination draws in flight. Needle's course starts do not: their flag marker stands
 * for them. Any other destination without data draws.
 */
export function destinationDrawn(id: string): boolean {
  return !isNeedleCourseStart(id) && (DESTINATIONS[id]?.drawn ?? true);
}
