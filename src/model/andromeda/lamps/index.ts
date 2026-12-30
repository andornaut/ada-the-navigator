import {
  ANDROMEDA_LAMPS,
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  type AndromedaLostShip,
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
  settlementById,
  settlementsNear,
  worldNearestSettlerStation,
} from "../places/index.ts";

// Andromeda's lamp lanes (gameplay/rules.md "Lamp lanes"). The flight's generation, enemies and
// protection read them here, so this module never imports the flight.

/** One lamp of a lane. */
export interface LaneLamp extends Vec {
  readonly id: string;
  readonly index: number;
  readonly lit: boolean;
  readonly ship: AndromedaLostShip;
  /** Where the lost ship waits, just short of the lamp. */
  readonly wait: Vec;
}

interface Lane {
  readonly home: Vec;
  readonly lamps: readonly Omit<LaneLamp, "lit">[];
  readonly ship: AndromedaLostShip;
  readonly site: Vec;
}

interface FlightLamps {
  readonly lamps: readonly LaneLamp[];
  readonly lights: readonly SpaceObject[];
  /** The dark lamp whose turn it is, while a lane is under way. */
  readonly next: LaneLamp | undefined;
}

type LampProgress = Pick<GalaxyProgress, "andromeda" | "requiredSites" | "stage">;

const NONE: FlightLamps = { lamps: [], lights: [], next: undefined };
const flightLamps = new WeakMap<FlightState, FlightLamps>();
const flightLanes = new WeakMap<FlightState, Map<AndromedaLostShip, Lane>>();
const firedAt = new WeakMap<FlightState, number>();

export const laneLamps = (flight: FlightState): readonly LaneLamp[] =>
  flightLamps.get(flight)?.lamps ?? NONE.lamps;

/** The lit lamps' lights, as the zones enemies keep out of. */
export const lampLights = (flight: FlightState): readonly SpaceObject[] =>
  flightLamps.get(flight)?.lights ?? NONE.lights;

export const nextLamp = (flight: FlightState): LaneLamp | undefined =>
  flightLamps.get(flight)?.next;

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
  const { bend, clearance, count, guard, placeGap, spacing } = ANDROMEDA_LAMPS;
  const homeward = worldDelta(world, site, home);
  const along = unit(homeward);
  const last =
    Math.hypot(homeward.x, homeward.y) - nearer.reach - clearance - ANDROMEDA_LAMPS.besideHome;
  const beacon = progress.requiredSites?.[ANDROMEDA_PLACES.beacon];
  const { settlement: parts, station: search } = progress.andromeda ?? {};
  const posts = [
    search && worldStationById(flightStationContext(flight), ECONOMY, 5, search),
    parts && settlementById(world, ECONOMY, parts),
  ].flatMap((outpost) => (outpost && beacon ? [pipPost(world, outpost, beacon)] : []));
  const kept = [
    ...(beacon ? [{ at: beacon, reach: placeGap }] : []),
    ...posts.map((at) => ({ at, reach: DESTINATION_EXCLUSION_RADIUS + clearance })),
    ...ANDROMEDA_LOST_SHIPS.flatMap((id) => {
      const at = progress.requiredSites?.[id];
      return at && id !== ship ? [{ at, reach: id === "secondLostShip" ? guard : placeGap }] : [];
    }),
    ...others.flatMap(({ lamps }) => lamps.map((at) => ({ at, reach: placeGap }))),
  ];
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
  const lamps = places.map((place, index) => {
    const way = unit(worldDelta(world, from, place));
    const wait = {
      x: place.x - way.x * ANDROMEDA_LAMPS.shipGap,
      y: place.y - way.y * ANDROMEDA_LAMPS.shipGap,
    };
    from = place;
    return { id: `lamp:${ship}:${index}`, index, ship, wait, x: place.x, y: place.y };
  });
  return { home, lamps, ship, site };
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
    flightLamps.delete(flight);
    return false;
  }
  let lanes = flightLanes.get(flight);
  if (!lanes) {
    lanes = new Map();
    flightLanes.set(flight, lanes);
  }
  const lamps: LaneLamp[] = [];
  let next: LaneLamp | undefined;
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
  const gained = !flightLamps.has(flight);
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
    next,
  });
  return gained;
}
