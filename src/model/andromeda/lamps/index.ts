import {
  ANDROMEDA_LAMPS,
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  type AndromedaLostShip,
  GLIM_LANE,
} from "../../../data/andromeda.ts";
import { ECONOMY } from "../../../data/economy.ts";
import { CURRENTS } from "../../../data/galaxyFeatures.ts";
import { DESTINATION_EXCLUSION_RADIUS } from "../../../data/ranges.ts";
import { SCREEN } from "../../../data/screen.ts";
import type { Vec } from "../../../data/types.ts";
import { bossMeterVisible } from "../../bossPursuit.ts";
import { worldInCurrent } from "../../currents.ts";
import { worldSpawnExclusions } from "../../spawn/targets/index.ts";
import { flightStationContext, worldStationById } from "../../stations/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "../../types.ts";
import {
  canonicalPosition,
  flightWorldContext,
  worldDelta,
  worldDistance,
} from "../../world/index.ts";
import { guideBeaconSlots } from "../guideBeacons/index.ts";
import {
  nearestSettlement,
  pipPost,
  settlementsNear,
  worldNearestSettlerStation,
} from "../places/index.ts";

// Andromeda's lamp lanes (gameplay/rules.md "Lamp lanes"). The flight's generation, enemies and
// protection read them here, so this module never imports the flight.

/** Whom a lane leads: a lost ship, or Ada to Glim in the friend's story. */
type LaneId = AndromedaLostShip | typeof GLIM_LANE;

/** One lamp of a lane. */
export interface LaneLamp<Ship extends LaneId = LaneId> extends Vec {
  readonly id: string;
  readonly index: number;
  readonly lit: boolean;
  readonly ship: Ship;
  /** Where the lost ship waits, just short of the lamp. */
  readonly wait: Vec;
}

interface Lane {
  readonly home: Vec;
  readonly lamps: readonly Omit<LaneLamp<AndromedaLostShip>, "lit">[];
  readonly site: Vec;
}

interface FlightLamps {
  readonly lamps: readonly LaneLamp[];
  readonly lights: readonly SpaceObject[];
  /** The dark lamp whose turn it is, while a lane is under way. */
  readonly next: LaneLamp<AndromedaLostShip> | undefined;
}

type LampProgress = Pick<GalaxyProgress, "andromeda" | "friendStory" | "requiredSites" | "stage">;

/** The lane of the friend's story, to the Last Lamp (gameplay/quests.md "Friends' stories"). */
interface GlimLane {
  readonly from: Vec;
  readonly lamps: readonly LaneLamp[];
  readonly place: Vec;
}

const NONE: FlightLamps = { lamps: [], lights: [], next: undefined };
const flightLamps = new WeakMap<FlightState, FlightLamps>();
const flightLanes = new WeakMap<FlightState, Map<AndromedaLostShip, Lane>>();
const lostLamps = new WeakMap<FlightState, Omit<FlightLamps, "lights">>();
const glimLanes = new WeakMap<FlightState, GlimLane>();
const firedAt = new WeakMap<FlightState, number>();

export const laneLamps = (flight: FlightState): readonly LaneLamp[] =>
  flightLamps.get(flight)?.lamps ?? NONE.lamps;

/** The lit lamps' lights, as the zones enemies keep out of. */
export const lampLights = (flight: FlightState): readonly SpaceObject[] =>
  flightLamps.get(flight)?.lights ?? NONE.lights;

export const nextLamp = (flight: FlightState): LaneLamp<AndromedaLostShip> | undefined =>
  flightLamps.get(flight)?.next;

/** The lane to Glim, once the story has one. */
export const glimLane = (flight: FlightState): GlimLane | undefined => glimLanes.get(flight);

/** What the lanes stand on, which no rock may take. */
export const lampGround = (flight: FlightState): readonly Vec[] => {
  const glim = glimLanes.get(flight);
  return glim ? [...laneLamps(flight), glim.place] : laneLamps(flight);
};

export const laneHome = (flight: FlightState, ship: AndromedaLostShip): Vec | undefined =>
  flightLanes.get(flight)?.get(ship)?.home;

/** The index of a lane's middle lamp, where its drones wait. */
export const middleLamp = (count: number): number => Math.floor(count / 2);

/** Ada fired: a lamp's light protects her again once she has held her fire. */
export function noteAdaFired(flight: FlightState): void {
  if (flightLamps.has(flight)) {
    firedAt.set(flight, flight.time);
  }
}

/** Whether a lit lamp protects Ada now (gameplay/rules.md "Protection"). */
export function lampProtects(flight: FlightState): boolean {
  const lights = lampLights(flight);
  if (
    lights.length === 0 ||
    flight.time - (firedAt.get(flight) ?? -Infinity) < ANDROMEDA_LAMPS.holdFireSeconds
  ) {
    return false;
  }
  const world = flightWorldContext(flight);
  return (
    lights.some((light) => worldDistance(world, light, flight.player) <= ANDROMEDA_LAMPS.light) &&
    !bossMeterVisible(flight)
  );
}

const unit = ({ x, y }: Vec): Vec => {
  const size = Math.hypot(x, y) || 1;
  return { x: x / size, y: y / size };
};

interface Kept {
  readonly at: Vec;
  readonly reach: number;
}

/** Reads what is seeded within `radius` of `centre` once, and tells which points a lamp may take. */
function openGround(
  flight: FlightState,
  kept: readonly Kept[],
  centre: Vec,
  radius: number,
): (point: Vec) => boolean {
  const world = flightWorldContext(flight);
  const { clearance } = ANDROMEDA_LAMPS;
  const outpost = DESTINATION_EXCLUSION_RADIUS + clearance;
  const beacon = 2 * clearance;
  const taken: readonly Kept[] = [
    ...kept,
    ...settlementsNear(world, ECONOMY, radius + outpost, centre).map((at) => ({
      at,
      reach: outpost,
    })),
    ...guideBeaconSlots(world, centre, radius + beacon).map(({ point }) => ({
      at: point,
      reach: beacon,
    })),
    // Mined-out fields still count, so a lamp never moves between flights.
    ...worldSpawnExclusions(world, 5, flight.seed, [], radius + clearance, centre).flatMap(
      ({ applies, shape }) =>
        applies.includes("rock") && shape.kind === "disc"
          ? [{ at: shape, reach: shape.radius + clearance }]
          : [],
    ),
  ];
  return (point) =>
    taken.every(({ at, reach }) => worldDistance(world, at, point) >= reach) &&
    !worldInCurrent(world, 5, CURRENTS.clearance, point);
}

/** The nearest place to `target` clear for a lamp, or `target` itself where none does. */
function nearestClear(flight: FlightState, kept: readonly Kept[], target: Vec): Vec {
  const { searchRings, searchStep } = ANDROMEDA_LAMPS;
  const clear = openGround(flight, kept, target, searchRings * searchStep);
  for (let ring = 0; ring <= searchRings; ring++) {
    const spokes = ring === 0 ? 1 : 16;
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = (spoke * 2 * Math.PI) / spokes;
      const point = {
        x: target.x + Math.cos(angle) * ring * searchStep,
        y: target.y + Math.sin(angle) * ring * searchStep,
      };
      canonicalPosition(flight, point);
      if (clear(point)) {
        return point;
      }
    }
  }
  return target;
}

/** The first lamp, at its distance from the ship on the clear side nearest home, in Ada's view. */
function firstLamp(flight: FlightState, kept: readonly Kept[], site: Vec, towards: Vec): Vec {
  const clear = openGround(flight, kept, site, ANDROMEDA_LAMPS.first);
  const homeward = Math.atan2(towards.y, towards.x);
  const at = (turn: number) => {
    const angle = homeward + (Math.ceil(turn / 2) * (turn % 2 ? 1 : -1) * Math.PI) / 16;
    const x = Math.cos(angle) * ANDROMEDA_LAMPS.first;
    const y = Math.sin(angle) * ANDROMEDA_LAMPS.first;
    return { dy: Math.abs(x + y) / 2, point: { x: site.x + x, y: site.y + y } };
  };
  const inView = Array.from({ length: 32 }, (_, turn) => at(turn)).filter(
    ({ dy }) => dy <= SCREEN.height / 2 - ANDROMEDA_LAMPS.viewMargin,
  );
  for (const { point } of inView) {
    canonicalPosition(flight, point);
    if (clear(point)) {
      return point;
    }
  }
  return inView[0]!.point;
}

interface Course<Ship extends LaneId> {
  /** The unit way from the site to the lane's end. */
  readonly along: Vec;
  readonly kept: readonly Kept[];
  /** From the site to the last lamp. */
  readonly last: number;
  readonly ship: Ship;
  readonly site: Vec;
}

/** Sets a lane's lamps along its course, in their order from the site. */
function placeLamps<Ship extends LaneId>(
  flight: FlightState,
  { along, kept, last, ship, site }: Course<Ship>,
): Omit<LaneLamp<Ship>, "lit">[] {
  const world = flightWorldContext(flight);
  const { bend, count, placeGap, spacing } = ANDROMEDA_LAMPS;
  const start = firstLamp(flight, kept, site, along);
  const places = [start];
  const offset = worldDelta(world, site, start);
  const target = { x: along.x * last, y: along.y * last };
  const span = Math.hypot(target.x - offset.x, target.y - offset.y);
  const gaps = Math.min(count[1], Math.max(count[0], Math.round(span / spacing) + 1)) - 1;
  for (let gap = 1; gap <= gaps; gap++) {
    const share = gap / gaps;
    // Each lamp but the first and last bends to the other side, less where lamps stand close.
    const side = gap === gaps ? 0 : (gap % 2 ? 1 : -1) * Math.min(bend, span / gaps / 3);
    const point = {
      x: site.x + offset.x + (target.x - offset.x) * share - along.y * side,
      y: site.y + offset.y + (target.y - offset.y) * share + along.x * side,
    };
    canonicalPosition(flight, point);
    const taken = [
      { at: site, reach: placeGap },
      ...kept,
      ...places.map((at) => ({ at, reach: placeGap })),
    ];
    places.push(nearestClear(flight, taken, point));
  }
  let from = site;
  return places.map((place, index) => {
    const way = unit(worldDelta(world, from, place));
    const wait = {
      x: place.x - way.x * ANDROMEDA_LAMPS.shipGap,
      y: place.y - way.y * ANDROMEDA_LAMPS.shipGap,
    };
    from = place;
    return { id: `lamp:${ship}:${index}`, index, ship, wait, x: place.x, y: place.y };
  });
}

/** A lost ship's lane, from its saved position alone. */
function planLane(
  flight: FlightState,
  progress: LampProgress,
  ship: AndromedaLostShip,
  others: readonly Lane[],
): Lane {
  const world = flightWorldContext(flight);
  const site = progress.requiredSites![ship]!;
  const station = worldNearestSettlerStation(world, ECONOMY, site);
  const settlement = nearestSettlement(world, ECONOMY, site);
  const nearer =
    worldDistance(world, site, station) <= worldDistance(world, site, settlement)
      ? { home: station, reach: ECONOMY.station.exclusionRadius }
      : { home: settlement, reach: DESTINATION_EXCLUSION_RADIUS };
  const { home } = nearer;
  const { clearance, guard, placeGap } = ANDROMEDA_LAMPS;
  const homeward = worldDelta(world, site, home);
  const along = unit(homeward);
  const last =
    Math.hypot(homeward.x, homeward.y) - nearer.reach - clearance - ANDROMEDA_LAMPS.besideHome;
  const beacon = progress.requiredSites?.[ANDROMEDA_PLACES.beacon];
  // Pip's place at the settlement lies within the ground every settlement keeps.
  const search = progress.andromeda?.station;
  const waits =
    search && beacon && worldStationById(flightStationContext(flight), ECONOMY, 5, search);
  const kept = [
    ...(beacon ? [{ at: beacon, reach: placeGap }] : []),
    ...(waits
      ? [{ at: pipPost(world, waits, beacon), reach: DESTINATION_EXCLUSION_RADIUS + clearance }]
      : []),
    ...ANDROMEDA_LOST_SHIPS.flatMap((id) => {
      const at = progress.requiredSites?.[id];
      return at && id !== ship ? [{ at, reach: id === "secondLostShip" ? guard : placeGap }] : [];
    }),
    ...others.flatMap(({ lamps }) => lamps.map((at) => ({ at, reach: placeGap }))),
  ];
  return { home, lamps: placeLamps(flight, { along, kept, last, ship, site }), site };
}

/** Publishes both kinds of lane for the flight, and returns whether it gained lamps. */
function publish(flight: FlightState): boolean {
  const lost = lostLamps.get(flight);
  const glim = glimLanes.get(flight);
  const before = laneLamps(flight).length;
  if (!lost && !glim) {
    flightLamps.delete(flight);
    return false;
  }
  const lamps = [...(lost?.lamps ?? []), ...(glim?.lamps ?? [])];
  flightLamps.set(flight, {
    lamps,
    lights: lamps
      .filter(({ lit }) => lit)
      .map(({ id, x, y }) => ({
        hp: 1,
        id,
        kind: "destination",
        radius: 0,
        role: ANDROMEDA_LAMPS.lightRole,
        x,
        y,
      })),
    next: lost?.next,
  });
  return lamps.length > before;
}

/**
 * Reads the lane to the Last Lamp and its lit lamps into the flight, from where Pip gave Ada the
 * letter. Every lamp is lit once the story's first step is over. Returns whether the flight
 * gained lamps.
 */
export function syncGlimLane(flight: FlightState, story: GalaxyProgress["friendStory"]): boolean {
  if (flight.galaxy !== 5 || !story?.lane) {
    glimLanes.delete(flight);
    return publish(flight);
  }
  const { place } = story;
  const { from, lit } = story.lane;
  const known = glimLanes.get(flight);
  let lamps: readonly Omit<LaneLamp, "lit">[] | undefined =
    known?.place === place ? known.lamps : undefined;
  if (!lamps) {
    const way = worldDelta(flightWorldContext(flight), from, place);
    // The first lamp stands near Pip, where a lost ship's lane can end.
    const beside = 2 * ANDROMEDA_LAMPS.clearance;
    const beacon = flight.world.notables[ANDROMEDA_PLACES.beacon];
    lamps = placeLamps(flight, {
      along: unit(way),
      kept: [
        { at: place, reach: beside },
        ...(beacon ? [{ at: beacon, reach: ANDROMEDA_LAMPS.placeGap }] : []),
        ...(lostLamps.get(flight)?.lamps ?? []).map((at) => ({ at, reach: beside })),
      ],
      last: Math.hypot(way.x, way.y) - ANDROMEDA_LAMPS.besideGlim,
      ship: GLIM_LANE,
      site: from,
    });
  }
  glimLanes.set(flight, {
    from,
    lamps: lamps.map((lamp) => ({ ...lamp, lit: story.step > 0 || lamp.index < lit })),
    place,
  });
  return publish(flight);
}

/**
 * Reads the save's lanes and lit lamps into the flight. A ship helped without a lane, in an
 * earlier save, has none. Returns whether the flight gained lamps.
 */
export function syncLamps(flight: FlightState, progress: LampProgress): boolean {
  const { lampsLit, lostShipsHelped: helped } = progress.andromeda ?? {};
  const sites = progress.requiredSites;
  if (
    flight.galaxy !== 5 ||
    helped === undefined ||
    ANDROMEDA_LOST_SHIPS.some((id) => !sites?.[id])
  ) {
    lostLamps.delete(flight);
    return syncGlimLane(flight, progress.friendStory);
  }
  let lanes = flightLanes.get(flight);
  if (!lanes) {
    lanes = new Map();
    flightLanes.set(flight, lanes);
  }
  const lamps: LaneLamp[] = [];
  let next: LaneLamp<AndromedaLostShip> | undefined;
  for (const [order, ship] of ANDROMEDA_LOST_SHIPS.entries()) {
    const known = lanes.get(ship);
    const lane =
      known?.site === sites![ship]
        ? known!
        : planLane(flight, progress, ship, order ? [lanes.get(ANDROMEDA_LOST_SHIPS[0])!] : []);
    lanes.set(ship, lane);
    const saved = lampsLit?.[ship];
    const home = order < helped;
    if (home && saved === undefined) {
      continue;
    }
    // The last lamp's light is what brings the ship home, so a lane under way keeps it dark.
    const lit = home ? lane.lamps.length : Math.min(saved ?? 0, lane.lamps.length - 1);
    for (const place of lane.lamps) {
      const lamp = { ...place, lit: place.index < lit };
      lamps.push(lamp);
      if (!home && saved !== undefined && place.index === lit) {
        next = lamp;
      }
    }
  }
  lostLamps.set(flight, { lamps, next });
  return syncGlimLane(flight, progress.friendStory);
}
