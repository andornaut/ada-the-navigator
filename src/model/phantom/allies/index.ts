import WHALES from "../../../../public/art/friendly-whales.json" with { type: "json" };
import { CONTENT } from "../../../data/content.ts";
import { ENEMY_AIM, enemyDefinition } from "../../../data/enemyCatalog.ts";
import { enemyWeaponLevel } from "../../../data/enemyWeaponLevels.ts";
import { ROUTE_POSITION } from "../../../data/galaxies.ts";
import { ALLY_PATHS, PHANTOM_TUNING as T } from "../../../data/phantom.ts";
import type { GalaxyNumber, Vec, WeaponLevel } from "../../../data/types.ts";
import {
  definitionSpeed,
  npcWeaponAt,
  WEAPON_REACH,
  type WeaponDefinition,
} from "../../../data/weaponCatalog.ts";
import { add, distance, rotate, scale, subtract } from "../../../lib/index.ts";
import {
  aimDrift,
  aimSkill,
  hardpointOffset,
  leadPoint,
  recordVelocity,
  type VelocitySample,
  volleyAim,
  volleyRound,
  windowVelocity,
} from "../../ai/index.ts";
import {
  enterFlight,
  exitHeading,
  type FlightGoal,
  flyAlong,
  type FlyingShip,
  flyOut,
  flyTo,
  shipInView,
} from "../../friendlyFlight.ts";
import type { PhantomAllySpec } from "../../phantomAllyRoster.ts";
import { SHIP_REACH } from "../../shipBody.ts";
import { direction } from "../../shipPhysics.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldPoint } from "../../world/index.ts";
import { allyPath, spacedPlace } from "./paths.ts";

export {
  type AllyEligibility,
  campaignAllyRoster,
  phantomAllyRoster,
  type PhantomAllySpec,
} from "../../phantomAllyRoster.ts";

export interface PhantomAlly extends PhantomAllySpec, FlyingShip {
  fireIn: number;
  /** Seconds since it joined. */
  jumpAge: number;
}
/** An ally flying out. One without a velocity is of an older save, and is gone. */
export interface PhantomDeparture extends Vec {
  id: string;
  /** Seconds since it left. */
  age: number;
  facing?: Vec;
  velocity?: Vec;
  /** The way it leaves. */
  heading?: Vec;
}
/** The allies of the flight's fight and those flying out of it. */
export interface AllyWing {
  allies: PhantomAlly[];
  /** They talk with Ada, so those with nothing to fight stay close. */
  close?: true;
  departures?: PhantomDeparture[];
}
/**
 * The flight's allies: Phantom's in the finale, Cartwheel's in the Captain Claim fight, or a
 * project's ally visiting Ada.
 */
export const allyWing = (
  flight: Pick<FlightState, "allyVisit" | "claimAllies" | "phantom">,
): AllyWing | undefined => flight.phantom ?? flight.claimAllies ?? flight.allyVisit;

type AdaFlight = Pick<FlightState, "player" | "topology" | "velocity">;

/** How far an ally's drawn craft reaches: a whale's is wider than the ships'. */
const allyDrawnReach = (id: string): number =>
  whaleAlly(id) ? phantomWhaleReach(phantomWhaleKind({ id })) : SHIP_REACH;

/** The wing's next allies. Every other ally flies out from where it is. */
export function changeAllies(
  flight: AdaFlight,
  wing: AllyWing,
  next: readonly PhantomAlly[] = [],
): void {
  const flying = new Set(next.map((ally) => ally.id));
  const going = wing.allies.filter((ally) => !flying.has(ally.id));
  const leaving = new Set(going.map((ally) => ally.id));
  wing.departures = [
    ...(wing.departures ?? []).filter((ally) => !leaving.has(ally.id) && !flying.has(ally.id)),
    ...going.map(({ facing, id, velocity, x, y }) => ({
      age: 0,
      facing: { ...facing },
      heading: exitHeading(
        { at: flight.player, velocity: flight.velocity },
        { facing, velocity, x, y },
      ),
      id,
      velocity: { ...velocity },
      x,
      y,
    })),
  ].slice(-T.allies * 4);
  wing.allies = [...next];
}
/** Flies the leaving allies out and drops each once none of it can show. */
export function stepDepartures(seconds: number, flight: AdaFlight, wing: AllyWing): void {
  const world = flightWorldContext(flight);
  if (!wing.departures) {
    return;
  }
  wing.departures = wing.departures.filter((ally) => {
    const { facing, heading, velocity } = ally;
    if (!facing || !heading || !velocity) {
      return false;
    }
    Object.assign(ally, worldPoint(world, flight.player, ally));
    ally.age += Math.max(0, seconds);
    const ship = { facing, velocity, x: ally.x, y: ally.y };
    flyOut(Math.max(0, seconds), { age: ally.age, heading }, ship);
    Object.assign(ally, ship);
    return shipInView(flight.player, allyDrawnReach(ally.id), ally);
  });
}
/** The ally of `spec` on its way in: turned back if it was leaving, else from beyond the view. */
export function arrivingAlly(
  flight: Pick<FlightState, "player">,
  spec: PhantomAllySpec,
  place: Vec,
  leaving: readonly PhantomDeparture[] = [],
): PhantomAlly {
  const { facing, velocity, x, y } = leaving.find(({ id }) => id === spec.id) ?? {};
  const ship =
    facing && velocity && x !== undefined && y !== undefined
      ? { facing: { ...facing }, velocity: { ...velocity }, x, y }
      : enterFlight(
          flight.player,
          { reach: allyDrawnReach(spec.id), speed: CONTENT.tuning.physics.maxSpeed },
          place,
        );
  return { ...spec, ...ship, fireIn: 0, jumpAge: 0 };
}
export interface AllyFire {
  from: Vec;
  /** The unit line the shot is fired along, before it inherits `velocity`. */
  aim: Vec;
  ally: string;
  /** The ally's velocity at launch, which its shot inherits. */
  velocity: Vec;
  weapon: "laser";
  level: WeaponLevel;
}
type AllyWeapon = Pick<AllyFire, "level" | "weapon">;
/** An ally's reach with `weapon`: the ally share of Ada's. */
export const allyReach = (weapon: AllyFire["weapon"]): number =>
  WEAPON_REACH.ada[weapon] * T.allyReach;
/** An ally's weapon: an enemy's at that level, at the ally shares of its damage and Ada's reach. */
export function allyWeapon({ level, weapon }: AllyWeapon): WeaponDefinition {
  const definition = npcWeaponAt(weapon, level);
  return {
    ...definition,
    damageRatio: definition.damageRatio * T.allyDamage,
    rangeWorld: allyReach(weapon),
  };
}
/** Seconds between an ally's shots, the same in every galaxy: Ada's interval at the ally share. */
const allyInterval = (weapon: AllyWeapon): number =>
  allyWeapon(weapon).intervalSeconds / T.allyFireRate;
interface AllyTarget {
  readonly object: SpaceObject;
  /** The point on it the ally aims at. */
  readonly point: Vec;
}
/**
 * The velocity history of each ally's current target, for its aim. It is transient like Ada's: a
 * restored ally or a new target starts it from the target's current velocity.
 */
const aimHistories = new WeakMap<
  PhantomAlly,
  { readonly history: VelocitySample[]; readonly target: string }
>();
function targetHistory(dt: number, ally: PhantomAlly, object: SpaceObject): VelocitySample[] {
  let held = aimHistories.get(ally);
  if (held?.target !== object.id) {
    held = { history: [], target: object.id };
    aimHistories.set(ally, held);
  }
  recordVelocity(dt, object.enemy!.velocity, held.history);
  return held.history;
}
/**
 * An ally's line of fire: an ordinary enemy's aim (gameplay/ships.md "Enemy aim") at its target,
 * allowing for its own velocity, which the shot inherits.
 */
function allyAim(
  galaxy: GalaxyNumber,
  shot: AllyWeapon,
  ally: PhantomAlly,
  target: Vec,
  history: readonly VelocitySample[],
): Vec {
  const aim = ENEMY_AIM.aim[ROUTE_POSITION[galaxy]];
  const round = volleyRound(allyInterval(shot), 0, ally.jumpAge);
  const { error, mode } = volleyAim(aim, ally.id, shot.weapon, round, 0);
  const velocity =
    mode === "lead" || mode === "trend"
      ? windowVelocity(ENEMY_AIM.modeWindowSeconds[mode], history)
      : { x: 0, y: 0 };
  const speed = definitionSpeed(allyWeapon(shot));
  const point = leadPoint(ally, target, velocity, speed, aimSkill(aim, ally.id), {
    launch: ally.velocity,
  });
  return rotate(aimDrift(ally.id, ally.jumpAge) + error, direction(subtract(point, ally)));
}
/**
 * The allies of a turn: Marlo in every one, so that his song never stops, and the other slots
 * advancing through the rest of the roster. An ally that flies keeps its flight, and the others fly
 * in towards their paths.
 */
export function rotatePhantomAllies(
  roster: readonly PhantomAllySpec[],
  turn: number,
  flight: Pick<FlightState, "player" | "time">,
  { allies: flying, departures }: AllyWing = { allies: [] },
): PhantomAlly[] {
  const constant = roster.filter(({ id }) => id === "marlo");
  const rotating = roster.filter(({ id }) => id !== "marlo");
  const slots = T.allies - constant.length;
  const turnSpecs = Array.from(
    { length: Math.min(slots, rotating.length) },
    (_, index) => rotating[(turn * slots + index) % rotating.length]!,
  );
  const specs = [...constant, ...turnSpecs];
  return specs.map((spec) => {
    const place = add(flight.player, allyPath(specs, spec, flight).offset);
    return flying.find(({ id }) => id === spec.id) ?? arrivingAlly(flight, spec, place, departures);
  });
}
/** The nursery project's ally, a whale. */
const NURSERY_WHALE = "project:3:nurseryBeacon";
/** Whether an ally is a whale, by its id. */
export const whaleAlly = (id: string): boolean => id === "marlo" || id === NURSERY_WHALE;
/** The whale Art draws for a whale ally (art/allies.md): Marlo, or the nursery's adult. */
export function phantomWhaleKind(ally: Pick<PhantomAllySpec, "id">): "adult" | "whale" {
  return ally.id === "marlo" ? "whale" : "adult";
}

/** A whale kind's drawn reach: its largest footprint radius over every heading, world units. */
export function phantomWhaleReach(kind: "adult" | "whale"): number {
  const art = WHALES.kinds.find((entry) => entry.kind === kind)!;
  return Math.max(...art.headings.map(({ footprintRadius }) => footprintRadius));
}

/** An enemy an ally may fight. A retaliator no one has provoked is neutral, so allies spare it. */
function liveEnemy({ enemy, hp, kind }: SpaceObject): boolean {
  return (
    kind === "enemy" &&
    hp > 0 &&
    enemy !== undefined &&
    !enemy.disabled &&
    !enemy.fleeing &&
    (enemy.archetype !== "retaliator" || enemy.engaged)
  );
}
/**
 * What an ally fights: a live enemy within its roaming distance of Ada, never a capital. A chaser
 * takes the nearest heavy's nearest weapon mount and, with no heavy there, fights as an escort.
 */
function targetFor(ally: PhantomAlly, flight: FlightState): AllyTarget | undefined {
  const enemies = flight.objects
    .filter(
      (object) =>
        liveEnemy(object) &&
        object.enemy!.archetype !== "capital" &&
        distance(object, flight.player) <= T.allyRoam,
    )
    .sort((a, b) => distance(a, ally) - distance(b, ally));
  for (const object of ally.behavior === "chase" ? enemies : []) {
    const state = object.enemy!;
    const definition = enemyDefinition(flight.galaxy, state.archetype, object.id);
    const weapons = definition.hardpoints.filter(
      (part) =>
        part.kind === "weapon" &&
        state.hardpoints.some((held) => held.id === part.id && held.hp > 0),
    );
    const points = weapons
      .map((part) => {
        const offset = hardpointOffset(
          definition,
          (object.radius * 2) / definition.sizeRatio,
          state.facing,
          part,
        );
        return { x: object.x + offset.x, y: object.y + offset.y };
      })
      .sort((a, b) => distance(a, ally) - distance(b, ally));
    if (points.length) {
      return { object, point: points[0]! };
    }
  }
  const nearest = enemies[0];
  return nearest && { object: nearest, point: nearest };
}
/** How close an ally flies past its target before it turns to come back, world units. */
const PASS_DISTANCE = 60;
/** The share of Ada's top speed an ally keeps with its target in reach; it closes at all of it. */
const FIGHT_SPEED = 0.8;
/** An ally this far from Ada, as after a jump, flies in again from beyond the view. */
const LOST_DISTANCE = 1500;

/**
 * Where an ally with nothing to fight flies: to the place where it waits for Ada, else along its
 * path round her, clear of her and of the other allies.
 */
function restGoal(
  allies: readonly PhantomAlly[],
  flight: FlightState,
  ally: PhantomAlly,
): FlightGoal {
  const visit = flight.allyVisit;
  if (visit?.waiting) {
    const at = worldPoint(flightWorldContext(flight), flight.player, visit.place ?? ally);
    return { at, facing: direction(subtract(flight.player, ally)) };
  }
  const close = allyWing(flight)?.close;
  const { offset, velocity } = allyPath(allies, ally, { close, time: flight.time });
  const crafts = [
    { at: flight.player, reach: SHIP_REACH },
    ...allies
      .filter((other) => other !== ally)
      .map((other) => ({ at: other, reach: allyDrawnReach(other.id) })),
  ];
  // A whale keeps pace, so that the song still goes round Ada as she flies.
  const lags = !close && ally.behavior !== "whale";
  const { easeSeconds, share } = ALLY_PATHS.lag;
  return {
    at: spacedPlace(
      crafts,
      { at: ally, reach: allyDrawnReach(ally.id) },
      add(flight.player, offset),
    ),
    velocity: add(velocity, scale(lags ? share : 1, flight.velocity)),
    ...(lags ? { easeSeconds } : {}),
  };
}

/**
 * Flies an ally: past its target and round again while it fights within its roaming distance, else
 * to its goal.
 */
function flyAlly(
  ship: { readonly accelerationSeconds: number; readonly maxSpeed: number },
  dt: number,
  { player }: FlightState,
  { goal, target }: { readonly goal: FlightGoal; readonly target: Vec | undefined },
  ally: PhantomAlly,
): void {
  const acceleration = ship.maxSpeed / ship.accelerationSeconds;
  if (target && distance(ally, player) <= T.allyRoam) {
    const gap = distance(ally, target);
    const run = gap > PASS_DISTANCE ? subtract(target, ally) : ally.facing;
    const speed = ship.maxSpeed * (gap > allyReach("laser") ? 1 : FIGHT_SPEED);
    flyAlong(acceleration, dt, scale(speed, direction(run)), ally);
    return;
  }
  const maxSpeed = ship.maxSpeed * (ally.behavior === "whale" ? ALLY_PATHS.whaleSpeed : 1);
  flyTo({ acceleration, maxSpeed }, dt, goal, ally);
}

/** Allies live outside collision and targeting object lists; the engine owns their projectiles. */
export function stepPhantomAllies(
  ship: {
    maxSpeed: number;
    accelerationSeconds: number;
  },
  dt: number,
  flight: FlightState,
  allies: PhantomAlly[],
): AllyFire[] {
  const shots: AllyFire[] = [];
  const world = flightWorldContext(flight);
  for (const ally of allies) {
    // Beside Ada as she crosses the world's seam.
    Object.assign(ally, worldPoint(world, flight.player, { x: ally.x, y: ally.y }));
    const goal = restGoal(allies, flight, ally);
    if (distance(ally, flight.player) > LOST_DISTANCE) {
      const { facing, velocity, x, y } = arrivingAlly(flight, ally, goal.at);
      Object.assign(ally, { facing, velocity, x, y });
    }
    ally.jumpAge += dt;
    ally.fireIn = Math.max(0, ally.fireIn - dt);
    const target =
      ally.behavior === "whale" || flight.allyVisit?.waiting ? undefined : targetFor(ally, flight);
    const history = target && targetHistory(dt, ally, target.object);
    flyAlly(ship, dt, flight, { goal, target: target?.point }, ally);
    if (target && history && !ally.fireIn && distance(ally, target.point) <= allyReach("laser")) {
      const weapon = { level: enemyWeaponLevel(flight.galaxy), weapon: "laser" } as const;
      shots.push({
        ...weapon,
        aim: allyAim(flight.galaxy, weapon, ally, target.point, history),
        ally: ally.id,
        from: { x: ally.x, y: ally.y },
        velocity: { ...ally.velocity },
      });
      ally.fireIn = allyInterval(weapon);
    }
  }
  return shots;
}
export interface PhantomSong {
  readonly center: Vec;
  readonly radius: number;
}

/** The field of the whale who sings, which the nursery whale widens when she flies beside him. */
export function activePhantomSong(allies: readonly PhantomAlly[]): PhantomSong | undefined {
  const center = allies.find((ally) => ally.song);
  if (!center) {
    return undefined;
  }
  const nursery = allies.some((ally) => ally !== center && ally.id === NURSERY_WHALE);
  return { center, radius: T.songRadius * (nursery ? T.songNurseryScale : 1) };
}

/** Multiplies this frame's physics input without changing a catalog or a saved archetype. */
export function phantomSongSpeed(song: PhantomSong | undefined, point: Vec): number {
  return song && distance(song.center, point) <= song.radius ? T.songSpeed : 1;
}
