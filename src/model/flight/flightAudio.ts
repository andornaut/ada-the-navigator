import type { AsteroidSize } from "../../data/asteroidCatalog.ts";
import type { EnemyArchetype } from "../../data/enemyCatalog.ts";
import type { EnemyWeapon, Vec, Weapon } from "../../data/types.ts";
import { type Missile, missileOfBlast } from "../../data/weaponCatalog.ts";
import { viewEdgeDistance, type ViewExtent } from "../ai/index.ts";
import { asteroidSize } from "../asteroids.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";

/** The enemy releases that sound apart, in the order the later plays over the earlier. */
const ENEMY_RELEASE_CUES = ["other", "rapidMissile", "heavyMissile"] as const;
type EnemyReleaseCue = (typeof ENEMY_RELEASE_CUES)[number];

/** Whose missile exploded. */
type MissileOwner = "enemy" | "player";

export interface MissileExplosion {
  readonly missile: Missile;
  readonly owner: MissileOwner;
}

export interface FlightAudio {
  /** Ada bumped scenery. */
  collision?: true;
  /** Ada's shield fell to a bump, which sounds instead of the ordinary damage cue. */
  collisionDamage?: true;
  criticalShield?: true;
  defeats?: EnemyArchetype[];
  /** The enemy release that sounds this step. */
  enemyRelease?: EnemyReleaseCue;
  /**
   * The missile explosion that sounds this step, of those that hit nothing: an enemy's over Ada's,
   * then Heavy over Rapid.
   */
  explosion?: MissileExplosion;
  minePop?: true;
  ordinaryDamage?: true;
  /** The weapon whose volley or beam Ada released. */
  playerRelease?: Weapon;
  /** The rocks that broke in view. */
  rockBreaks?: { readonly id: string; readonly size: AsteroidSize }[];
  /** An enemy's missile struck a rock or other object, which it does not damage. */
  rockStruck?: true;
  /** Ada and an enemy closed hull to hull. */
  shipContact?: true;
}

// Receipts belong only to the current step. They do not travel with saved or streamed actors.
const receipts = new WeakMap<FlightState, FlightAudio>();
// The device-safe view of the current step. Without one, no positioned event is audible.
const views = new WeakMap<FlightState, ViewExtent>();

export function flightAudio(flight: FlightState): FlightAudio {
  let audio = receipts.get(flight);
  if (!audio) {
    audio = {};
    receipts.set(flight, audio);
  }
  return audio;
}

export function takeFlightAudio(flight: FlightState): FlightAudio | undefined {
  const audio = receipts.get(flight);
  receipts.delete(flight);
  return audio;
}

export function setAudibleView(view: ViewExtent, flight: FlightState): void {
  views.set(flight, view);
}

function inView(view: ViewExtent, flight: FlightState, point: Vec): boolean {
  const offset = worldDelta(flightWorldContext(flight), flight.player, point);
  return Math.hypot(offset.x, offset.y) <= viewEdgeDistance(view, offset);
}

function audible(flight: FlightState, point: Vec): boolean {
  const view = views.get(flight);
  return view !== undefined && inView(view, flight, point);
}

const explosionRank = ({ missile, owner }: MissileExplosion) =>
  (owner === "enemy" ? 2 : 0) + (missile === "heavyMissile" ? 1 : 0);

/** A missile exploded at `point` with this blast radius, and hit nothing. */
export function explosionCue(
  flight: FlightState,
  owner: MissileOwner,
  radius: number,
  point: Vec,
): void {
  if (!audible(flight, point)) {
    return;
  }
  const audio = flightAudio(flight);
  const explosion = { missile: missileOfBlast(radius), owner };
  if (!audio.explosion || explosionRank(explosion) > explosionRank(audio.explosion)) {
    audio.explosion = explosion;
  }
}

/** An enemy's missile struck a rock or other object at `point`. */
export function rockStruckCue(flight: FlightState, point: Vec): void {
  if (audible(flight, point)) {
    flightAudio(flight).rockStruck = true;
  }
}

export function minePopCue(flight: FlightState, point: Vec): void {
  if (audible(flight, point)) {
    flightAudio(flight).minePop = true;
  }
}

export function rockBreakCue(flight: FlightState, rock: SpaceObject): void {
  if (audible(flight, rock)) {
    (flightAudio(flight).rockBreaks ??= []).push({ id: rock.id, size: asteroidSize(rock) });
  }
}

/** Only a release inside the same device-safe view that steers enemy range is audible. */
export function enemyRelease(
  view: ViewExtent,
  flight: FlightState,
  muzzle: Vec,
  weapon?: EnemyWeapon,
): void {
  const cue = weapon === "heavyMissile" || weapon === "rapidMissile" ? weapon : "other";
  const heard = receipts.get(flight)?.enemyRelease;
  if (heard && ENEMY_RELEASE_CUES.indexOf(heard) >= ENEMY_RELEASE_CUES.indexOf(cue)) {
    return;
  }
  if (inView(view, flight, muzzle)) {
    flightAudio(flight).enemyRelease = cue;
  }
}
