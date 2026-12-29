import WHALES from "../../../../public/art/friendly-whales.json" with { type: "json" };
import jumpData from "../../../../public/art/quantum-jump.json" with { type: "json" };
import { CALF } from "../../../data/activities.ts";
import { ENEMY_AIM, enemyDefinition } from "../../../data/enemyCatalog.ts";
import { enemyWeaponLevel } from "../../../data/enemyWeaponLevels.ts";
import { ROUTE_POSITION } from "../../../data/galaxies.ts";
import { PHANTOM_TUNING as T } from "../../../data/phantom.ts";
import type { GalaxyNumber, Vec, WeaponLevel } from "../../../data/types.ts";
import {
  definitionSpeed,
  npcWeaponAt,
  WEAPON_REACH,
  type WeaponDefinition,
} from "../../../data/weaponCatalog.ts";
import { distance, rotate, subtract } from "../../../lib/index.ts";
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
import type { PhantomAllySpec } from "../../phantomAllyRoster.ts";
import { direction } from "../../shipPhysics.ts";
import type { FlightState, SpaceObject } from "../../types.ts";
import { flightWorldContext, worldCoordinate } from "../../world/index.ts";

export {
  type AllyEligibility,
  campaignAllyRoster,
  phantomAllyRoster,
  type PhantomAllySpec,
} from "../../phantomAllyRoster.ts";

export interface PhantomAlly extends PhantomAllySpec, Vec {
  velocity: Vec;
  facing: Vec;
  fireIn: number;
  /** Transition age for the existing jump presentation. */
  jumpAge: number;
}
/** An ally playing its jump out where it left. */
export interface PhantomDeparture extends Vec {
  id: string;
  age: number;
  facing?: Vec;
}
/** The allies of the flight's fight and those jumping out of it. */
export interface AllyWing {
  allies: PhantomAlly[];
  departures?: PhantomDeparture[];
}
/**
 * The flight's allies: Phantom's in the finale, Cartwheel's in the Captain Claim fight, or a
 * project's ally visiting Ada.
 */
export const allyWing = (
  flight: Pick<FlightState, "allyVisit" | "claimAllies" | "phantom">,
): AllyWing | undefined => flight.phantom ?? flight.claimAllies ?? flight.allyVisit;

/** Every ally, except those of `staying`, jumps out from where it flies. */
export function departAllies(wing: AllyWing, staying: readonly PhantomAlly[] = []): void {
  const going = wing.allies.filter((ally) => !staying.includes(ally));
  const leaving = new Set(going.map((ally) => ally.id));
  wing.departures = [
    ...(wing.departures ?? []).filter((ally) => !leaving.has(ally.id)),
    ...going.map((ally) => ({
      age: 0,
      facing: { ...ally.facing },
      id: ally.id,
      x: ally.x,
      y: ally.y,
    })),
  ].slice(-T.allies * 4);
  wing.allies = [...staying];
}
/** Ages the jumps out and drops the finished ones. */
export function ageDepartures(seconds: number, wing: AllyWing): void {
  if (wing.departures) {
    for (const ally of wing.departures) {
      ally.age += Math.max(0, seconds);
    }
    wing.departures = wing.departures.filter((ally) => ally.age * 1000 < jumpData.durationMs);
  }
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
 * advancing through the rest of the roster. An ally of `flying` that stays keeps its flight.
 */
export function rotatePhantomAllies(
  roster: readonly PhantomAllySpec[],
  turn: number,
  flight: Pick<FlightState, "player" | "facing">,
  flying: readonly PhantomAlly[] = [],
): PhantomAlly[] {
  const constant = roster.filter(({ id }) => id === "marlo");
  const rotating = roster.filter(({ id }) => id !== "marlo");
  const slots = T.allies - constant.length;
  const turnSpecs = Array.from(
    { length: Math.min(slots, rotating.length) },
    (_, index) => rotating[(turn * slots + index) % rotating.length]!,
  );
  const allies = [...constant, ...turnSpecs].map(
    (spec): PhantomAlly =>
      flying.find(({ id }) => id === spec.id) ?? {
        ...spec,
        ...flight.player,
        facing: { x: 0, y: -1 },
        fireIn: 0,
        jumpAge: 0,
        velocity: { x: 0, y: 0 },
      },
  );
  const restingSlot = phantomAllyFormation(flight, allies);
  for (const ally of allies) {
    if (!flying.includes(ally)) {
      Object.assign(ally, restingSlot(ally));
    }
  }
  return allies;
}
/** Equal slots start behind Ada and expand for actual drawn neighbour footprints. */
export function phantomEscortSlot(
  player: Vec,
  heading: Vec,
  hullRadius: number,
  allies: readonly PhantomAlly[],
  index: number,
): Vec {
  const radius = Math.max(...allies.map((ally) => ally.radius), 0);
  const ring = Math.max(
    hullRadius + radius + T.formationGap,
    allies.length > 1 ? (2 * radius + T.neighborGap) / (2 * Math.sin(Math.PI / allies.length)) : 0,
  );
  const angle =
    Math.atan2(heading.y, heading.x) + Math.PI + (index * Math.PI * 2) / Math.max(1, allies.length);
  return { x: player.x + Math.cos(angle) * ring, y: player.y + Math.sin(angle) * ring };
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

/**
 * Whale allies side by side across Ada's heading, centred on her track: neighbouring drawn
 * whales stay `neighborGap` world units apart (gameplay/ships.md "Finale allies").
 */
export function phantomWhaleOffsets(whales: readonly Pick<PhantomAllySpec, "id">[]): number[] {
  const reaches = whales.map((whale) => phantomWhaleReach(phantomWhaleKind(whale)));
  const offsets: number[] = [];
  let at = 0;
  reaches.forEach((reach, index) => {
    at += index === 0 ? 0 : reaches[index - 1]! + T.neighborGap + reach;
    offsets.push(at);
  });
  const centre = ((offsets[0] ?? 0) + (offsets.at(-1) ?? 0)) / 2;
  return offsets.map((offset) => offset - centre);
}

/** The same role slots place arriving allies and receive them when they have no target. */
function phantomAllyFormation(
  flight: Pick<FlightState, "player" | "facing">,
  allies: readonly PhantomAlly[],
): (ally: PhantomAlly) => Vec {
  const escorts = allies.filter((ally) => ally.behavior !== "whale");
  const whales = allies.filter((ally) => ally.behavior === "whale");
  const heading = Math.hypot(flight.facing.x, flight.facing.y) ? flight.facing : { x: 0, y: -1 };
  return (ally) => {
    if (ally.behavior !== "whale") {
      return phantomEscortSlot(flight.player, heading, ally.radius, escorts, escorts.indexOf(ally));
    }
    const offset = phantomWhaleOffsets(whales)[whales.indexOf(ally)]!;
    return {
      x: flight.player.x - heading.x * T.whaleFollow - heading.y * offset,
      y: flight.player.y - heading.y * T.whaleFollow + heading.x * offset,
    };
  };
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
    ally.x = worldCoordinate(world, flight.player.x, ally.x);
    ally.y = worldCoordinate(world, flight.player.y, ally.y);
  }
  const restingSlot = phantomAllyFormation(flight, allies);
  for (const ally of allies) {
    ally.jumpAge += dt;
    ally.fireIn = Math.max(0, ally.fireIn - dt);
    const target = ally.behavior === "whale" ? undefined : targetFor(ally, flight);
    const history = target && targetHistory(dt, ally, target.object);
    const destination = target?.point ?? restingSlot(ally);
    const separation = distance(ally, destination);
    const cap = ship.maxSpeed * (ally.behavior === "whale" ? CALF.speedFraction : 1);
    const speed = Math.min(cap, separation);
    const desired = separation
      ? {
          x: ((destination.x - ally.x) * speed) / separation,
          y: ((destination.y - ally.y) * speed) / separation,
        }
      : { x: 0, y: 0 };
    const change = { x: desired.x - ally.velocity.x, y: desired.y - ally.velocity.y };
    const size = Math.hypot(change.x, change.y);
    const scale = size ? Math.min(1, (cap * dt) / ship.accelerationSeconds / size) : 0;
    ally.velocity.x += change.x * scale;
    ally.velocity.y += change.y * scale;
    ally.x += ally.velocity.x * dt;
    ally.y += ally.velocity.y * dt;
    if (Math.hypot(ally.velocity.x, ally.velocity.y) > 0.01) {
      ally.facing = {
        x: ally.velocity.x / Math.hypot(ally.velocity.x, ally.velocity.y),
        y: ally.velocity.y / Math.hypot(ally.velocity.x, ally.velocity.y),
      };
    }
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
