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
/** Every enemy's sight: no enemy sees or tracks Ada beyond it. */
export const ENEMY_PERCEPTION = 1000;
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
/** Off-screen markers for every enemy other than required route guards and bosses. */
export const ENEMY_MARKER_RANGE = 2560;
/**
 * The one shared sensing range: Penny's ordinary and hunt sensing, the map's reveal radius,
 * ordinary off-screen markers, required route guard and boss markers, the station indicator,
 * the tracked-visit discard and the lead-pacing route envelope and site search.
 */
export const TARGET_MARKER_RANGE = 3000;

/** Each range by its row in gameplay/rules.md "Ranges", for the table check. */
export const RANGE_TABLE: Readonly<Record<string, number>> = {
  // Rocks keep the destination exclusion radius clear of each launch and arrival point.
  "Arrival clearance": DESTINATION_EXCLUSION_RADIUS,
  "Calm radius": CALM_RADIUS,
  "Destination exclusion zone": DESTINATION_EXCLUSION_RADIUS,
  "Discovery cache light": APPROACH_RADIUS,
  "Enemy edge marker": ENEMY_MARKER_RANGE,
  "Guard and boss edge marker": TARGET_MARKER_RANGE,
  "Home radius": ENEMY_HOME_RADIUS,
  "Pack alert": PACK_ALERT_RADIUS,
  Perception: ENEMY_PERCEPTION,
  "Point of interest sensing": TARGET_MARKER_RANGE,
  Respawn: RESPAWN_RADIUS,
  "Simulation radius": SIMULATION_RADIUS,
  "Station discovery": STATION_DISCOVERY_RADIUS,
  "Station exclusion zone": STATION_EXCLUSION_RADIUS,
  "Summons release": SUMMONS_RELEASE_DISTANCE,
  "Talk range": TALK_RANGE,
};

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
