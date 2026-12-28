import { ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import type { GalaxyNumber } from "./types.ts";

// Shared ranges in world units, centre to centre by the shortest wrapped displacement
// (gameplay/rules.md "Ranges"). Each range has one constant that every user reads.

/** Talk, Use, Dock, Deliver, Scan, Astra's hint and Tow attach. */
export const TALK_RANGE = 150;
/** Placement and enemy movement keep out of this radius round a friendly destination. */
export const DESTINATION_EXCLUSION_RADIUS = 150;
/** Placement and enemy movement keep out of this radius round a station. */
export const STATION_EXCLUSION_RADIUS = 320;
/** Ada within this of a station discovers it. */
export const STATION_DISCOVERY_RADIUS = 320;
/** No encounter is placed within this of a flight's start or any jump arrival. */
export const CALM_RADIUS = 2000;
/**
 * Ada within this of a place has approached it: a discovery cache lights, the hub replays a cut
 * scene.
 */
export const APPROACH_RADIUS = 160;
/** Every enemy's sight by route position, bosses included. */
const ENEMY_PERCEPTION: Readonly<Record<RoutePosition, number>> = {
  1: 1000,
  2: 1100,
  3: 1200,
  4: 1300,
  5: 1400,
  6: 1500,
};
/** How far a galaxy's enemies see: none sees or tracks Ada beyond it. */
export function enemyPerception(galaxy: GalaxyNumber): number {
  return ENEMY_PERCEPTION[ROUTE_POSITION[galaxy]];
}
/** Pack members within this distance of the member that spots Ada wake with it. */
export const PACK_ALERT_RADIUS = 600;
/** Every mobile enemy's pursuit leash from home. */
export const ENEMY_HOME_RADIUS = 2500;
/** A remote summons ends once Ada is this far from its cue point. */
export const SUMMONS_RELEASE_DISTANCE = 2500;
/** Active space around Ada, 5 chunks of 512; ordinary enemies despawn beyond it. */
export const SIMULATION_RADIUS = 2560;
/** Ada's greatest distance from a seeded placement that respawns its ordinary enemies. */
export const RESPAWN_RADIUS = 2048;

/** One radar level's ranges (gameplay/rules.md "Radar"). */
export interface RadarRanges {
  /** Off-screen markers for every enemy, seen or not. */
  readonly enemies: number;
  /**
   * Points of interest: Penny's sensing, the map's reveal radius, the station indicator, ordinary
   * off-screen markers, those of the required route guards and bosses Ada has identified, and the
   * tracked-visit discard.
   */
  readonly places: number;
}
/** Each radar level's ranges, from level 1. */
const RADAR_RANGES = [
  { enemies: 1000, places: 2500 },
  { enemies: 1350, places: 3000 },
  { enemies: 1700, places: 3500 },
  { enemies: 2050, places: 4000 },
  { enemies: 2400, places: 4500 },
] as const satisfies readonly RadarRanges[];
export const RADAR_LEVEL_COUNT = RADAR_RANGES.length;
/** The ranges at a radar level; levels outside the table clamp. */
export function radarRanges(level: number): RadarRanges {
  return RADAR_RANGES[Math.min(Math.max(level, 1), RADAR_LEVEL_COUNT) - 1]!;
}
/** The widest points of interest range of any level, which the grids round Ada are cut for. */
export const WIDEST_PLACES_RANGE = RADAR_RANGES[RADAR_LEVEL_COUNT - 1]!.places;

/** A mobile enemy's preferred range from Ada, centre to centre: it closes to `max` and backs off inside `min`. */
export interface PreferredRange {
  max: number;
  min: number;
}

/**
 * Each mobile archetype's preferred range (gameplay/ships.md "Behaviours"); named capital bosses
 * and the flagship hold the capital's. Each step the runtime caps `max` at the distance from Ada to
 * the visible game area's edge toward the ship.
 */
export const PREFERRED_RANGES = {
  capital: { max: 350, min: 100 },
  fighter: { max: 250, min: 100 },
  frigate: { max: 350, min: 100 },
  interceptor: { max: 300, min: 80 },
  retaliator: { max: 300, min: 100 },
  swarm: { max: 150, min: 80 },
} as const satisfies Readonly<Record<string, PreferredRange>>;

/** A remote summons ends this many seconds after its cue. */
export const SUMMONS_RELEASE_SECONDS = 30;
/** Each enemy checks line of sight to Ada at this interval, holding the last result between. */
export const SIGHT_CHECK_SECONDS = 0.1;
