import { isPositive } from "@andornaut/game-kit/runtime/json";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import { clamp, clamp01, clampFromMinimum, lerp } from "@andornaut/game-kit/runtime/numbers";

import { type EnemyActorKind, shipCatalogEntry } from "../../data/enemyActors.ts";
import {
  type AimMode,
  closesForFrontGuns,
  ENEMY_AIM,
  type EnemyDefinition,
  enemyOnly,
  escortTuning,
  fightingRange,
  fireDamageRatio,
  type FireProfile,
  type HardpointDefinition,
  openingDefinition,
  type Point,
  type RetreatPolicy,
  RING_BOLTS,
  type TurretArc,
  volleyErrorRadians,
} from "../../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../../data/enemyDimensions.ts";
import { enemyEnginePhysics } from "../../data/enemyEngineLevels.ts";
import { type HeavyHullProfile, retaliatorVariant } from "../../data/enemyIdentity.ts";
import { MUZZLE_ART, muzzleArtForDefinition, muzzleLayout } from "../../data/enemyMuzzles.ts";
import {
  ENEMY_FORWARD_GUNS,
  ENEMY_KEEP_MOVING,
  ENEMY_MANOEUVRES,
  ENEMY_RETALIATION_SECONDS,
  ENEMY_SIGHT_LOSS,
  ENEMY_STEERING,
  ENEMY_STRAFE,
  ENEMY_SWARM_SPREAD,
  type ForwardGuns,
  MINING_HULLS,
  NOSE_BEAM,
  SIEGE_PATROL_SHARE,
} from "../../data/enemyNavigation.ts";
import { enemyRandom } from "../../data/enemyRandom.ts";
import type { PlatformWeapon } from "../../data/enemySignatures.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import type { RoutePosition } from "../../data/galaxies.ts";
import type { PreferredRange } from "../../data/ranges.ts";
import { SCREEN } from "../../data/screen.ts";
import { SHARED_SHIP_PHYSICS } from "../../data/shipPhysics.ts";
import type { WeaponLevel } from "../../data/types.ts";
import { add, magnitude, rotate, scale, subtract, toScreen } from "../../lib/index.ts";
import {
  fixedMuzzleOffset,
  hardpointAnchorOffset,
  interceptorMuzzleOffset,
  muzzleOffset,
} from "../muzzles.ts";
import { fanHeading } from "../playerProjectiles.ts";
import {
  INDUSTRIAL_HOME_RADIUS,
  retaliatorNavigation,
  type RetaliatorNavigationContext,
} from "../retaliatorNavigation.ts";
import {
  direction,
  hullOffset,
  speedFraction,
  stepShipMotion,
  turnToward,
} from "../shipPhysics.ts";
import { inTurretArc, waitingAim } from "../turretArc.ts";
import { type WorldContext, worldDelta, worldDistance, worldPoint } from "../world/index.ts";
import { type BossMoveState, cloaked, stepBossMove } from "./bossMoves.ts";
import { seeded } from "./course.ts";
import {
  edgeCourse,
  leadCourse,
  minerNeedsPick,
  type MinerRock,
  type MinerState,
  pickMinerRock,
  type TracedEdge,
} from "./edgeTrace.ts";
import {
  drawManoeuvre,
  manoeuvresOf,
  type ManoeuvreState,
  pressPace,
  pressStage,
  RETALIATOR_MANOEUVRES,
} from "./manoeuvres.ts";
import type { NavigationQuery } from "./navigationQuery.ts";
import { steerAroundObstacles } from "./obstacleNavigation.ts";
import { packAnchor, type PackMember, packSlot } from "./packRoute.ts";
import {
  type StationGuardAnchor,
  stationGuardPatrol,
  stationGuardPatrolRadius,
} from "./stationGuardPatrol.ts";

export interface HardpointState {
  /** Smoothed weapon aim; null until the weapon first has a target direction. */
  aim: Point | null;
  /** Bolts already fired in the current burst, for a weapon that fires bursts. */
  burst?: number;
  cooldown: number;
  hp: number;
  id: string;
}
/** Behaviour phase memory for hit-and-run retreats and strafing passes. */
export interface TacticState {
  /** Hull plus hardpoint hp at the previous step, so a drop shows a hit. */
  integrity: number;
  /**
   * `attack` presses in; `retreat` pulls away (hitAndRun); `pass` flies through to its closest
   * approach and `loop` carries on past it until the next approach (strafe).
   */
  phase: "attack" | "retreat" | "pass" | "loop";
  /** Seconds in the current phase. */
  seconds: number;
  /** Volleys fired in the current attack. */
  volleys: number;
}
/** One bounded retreat and its recovery cooldown, retained exactly across a saved flight. */
export interface RetreatState {
  away: Point;
  endedAt?: number;
  kind: "hitAndRun" | "morale";
  origin: Point;
  startedAt: number;
}
export interface EnemyState {
  age: number;
  /** Smoothed hull-weapon aim; null until the ship first has a target direction. */
  aim: Point | null;
  archetype: EnemyActorKind;
  /**
   * The turn, in radians, from the ship's request to the obstacle course it last chose; absent
   * when it chose its request. It holds until the ship next chooses (ENEMY_AVOIDANCE.courseSeconds).
   */
  avoidTurn?: number;
  /** The ship is near the view, where it meets other objects; absent while it passes them. */
  inView?: true;
  /**
   * Whether an engaged ship's fight has begun: one of its group has fired at Ada, or she has hit
   * one (gameplay/ships.md "Opening fire"). Its weapons have their opening reach until then. Absent
   * outside a fight; the fight of an engaged ship saved without it has begun.
   */
  inCombat?: boolean;
  /** This retaliator's spawn group has already shown its visual cue. */
  provocationCued?: true;
  /** The ship's age at its last hit; absent until one lands. */
  hitAt?: number;
  /**
   * The circling side a ship reversed to when it lost sight of Ada while fighting her, and the age
   * it reversed at; absent, it circles on its seeded side (circlingSide).
   */
  circleFlip?: { at: number; side: -1 | 1 };
  /**
   * A powered-down heavy, such as a placed wreck, a hulk or the surrendered flagship: it stops
   * attacking and steering, coasts to rest and no longer counts for battle (gameplay/ships.md
   * "Heavy hull and defeat").
   */
  disabled: boolean;
  engaged: boolean;
  /** The capital this ship escorts, or null. */
  escortOf: string | null;
  /** Unit hull facing; hardpoint offsets rotate with it. */
  facing: Point;
  fleeing: boolean;
  /**
   * The age at which the ship last fought Ada, seeing her within its fighting range; absent until
   * it first does. Within ENEMY_SIGHT_LOSS.graceSeconds of it the ship keeps that fight.
   */
  foughtAt?: number;
  /**
   * The flight time from which the hull still has to heal: ENEMY_RECOVERY_DELAY after its last
   * damage, then the time it last healed. Absent until it is damaged.
   */
  hullRecoversAt?: number;
  hardpoints: HardpointState[];
  /** Heavy mount phases have started; existing cooldowns and burst positions are authoritative. */
  firePhasesInitialized?: true;
  /** Smoothed movement heading; null at rest or with no movement request. */
  heading: Point | null;
  home: Point;
  readonly hullProfile?: HeavyHullProfile;
  /** Hull hp; a heavy's is its hull HP (gameplay/ships.md "Heavy hull and defeat"). */
  hp: number;
  id: string;
  /** Where the ship last saw Ada; an engaged ship steers here while she is unseen. */
  lastSeen: Point | null;
  /** A Mining Freighter's edge tracing; absent until its first pick. */
  miner?: MinerState;
  /** Seconds since the ship last saw Ada. */
  lastSeenAge: number;
  /**
   * The ship's last line-of-sight check to Ada within its perception: its age at the check and
   * whether the line was clear. The runtime checks at 10 Hz and holds the result between.
   */
  lineOfSight?: { age: number; clear: boolean };
  /** The manoeuvre it flies while it fights; absent outside a fight. */
  manoeuvre?: ManoeuvreState;
  /** A boss's own move and its clock; absent outside a fight (gameplay/ships.md). */
  move?: BossMoveState;
  packId: string | null;
  /**
   * A solo patrol's flipped direction and the age it flipped at, set when obstacle steering
   * finds no clear course; absent, the ship patrols on its seeded side.
   */
  patrolFlip?: { at: number; side: -1 | 1 };
  phase: number;
  /** A turret platform's weapon variant, drawn when it is placed. */
  readonly platformWeapon?: PlatformWeapon;
  position: Point;
  primaryCooldown: number;
  /**
   * The pursuit clock: seconds engaged while Ada is unseen or beyond firing range, reset to 0
   * while the ship fights her.
   */
  pursuitSeconds: number;
  /** Seconds since the current return began; 0 when not returning. */
  returnSeconds?: number;
  /** The return-to-home latch, set when a chase ends. */
  returning: boolean;
  retreat?: RetreatState;
  /** A disabled heavy Ada salvaged: powered down, passable and drawn dimmed. */
  salvaged: boolean;
  /** The second forward weapon's cooldown (EnemyDefinition.secondFire); absent means ready. */
  secondCooldown?: number;
  /** The active Phantom flagship has irreversibly surrendered. */
  surrendered?: true;
  tactic: TacticState;
  velocity: Point;
  /** How many escort waves this boss has launched; absent for none. */
  wavesReleased?: number;
  /** Equipped level resolved at spawn; legacy absence is interpreted by the loadout owner. */
  weaponLevel?: WeaponLevel;
}
export interface EnemyContext extends WorldContext {
  /** Time from the start of this step before an arriving group may begin firing. */
  fireDelay?: number;
  /** Validated exact route-site frame for local guard home patrol and return only. */
  stationGuardAnchor?: StationGuardAnchor;
  /** The industrial body's physical reach, present for industrial idle routes only. */
  retaliatorNavigation?: Pick<RetaliatorNavigationContext, "physicalReach">;
  /** Optional hull-clearance steering, separate from perception and weapon intent. */
  navigationQuery?: NavigationQuery;
  /** Whether a boss that has gone dark can show itself where it is; absent for any other ship. */
  placeClear?: boolean;
  /** The ship holds its last obstacle course this step instead of choosing one. */
  navigationHeld?: true;
  /**
   * A Mining Freighter's runtime facts: the qualifying rocks when it picks, and its traced
   * rock's edge while that rock is live and at rest.
   */
  miner?: { readonly candidates?: readonly MinerRock[]; readonly edge?: TracedEdge };
  /** The galaxy's encounter member spacing, the least gap on a pack's shared route. */
  packSpacing?: number;
  /** Holds off new sight aggression only; damage, summons and existing pursuit bypass it. */
  engagementHeld?: boolean;
  /** Local current velocity, in addition to the hull's retained physics velocity. */
  enemyDrift?: Point;
  dormantPackMembers?: Readonly<Record<string, number>>;
  adaWidth: number;
  /** The galaxy's Aim (ENEMY_AIM.aim). */
  aim: number;
  dt: number;
  initialPackSizes: Readonly<Record<string, number>>;
  /** Pre-movement live loaded pack counts, including disabled survivors. */
  loadedPackMembers?: Readonly<Record<string, number>>;
  peers: readonly EnemyState[];
  player: Point;
  /** Ada's actual wrapped displacement in this simulation slice, including current drift. */
  playerDisplacement?: Point;
  /** Ada's mean velocity over the Trend window (ENEMY_AIM.modeWindowSeconds.trend). */
  playerTrend: Point;
  /** Ada's mean velocity over the Lead window (ENEMY_AIM.modeWindowSeconds.lead). */
  playerVelocity: Point;
  /** Existing authored or escort leash for this actor. */
  pursuitHomeRadius?: number;
  /** The flight's route position, which sets each hull's design and spacing radius. */
  routePosition: RoutePosition;
  /**
   * A cued route guard (flight.ts cueGuards): it approaches Ada at full speed, past its
   * pursuit limits and holding its fire, until it is inside the current play view.
   */
  summoned?: boolean;
  /** The ship is out of view, where it passes through everything, so it steers around nothing. */
  passes?: boolean;
  /**
   * The ship belongs to a boss fighting Ada, so it knows where she is without seeing her, and
   * fires only on sight. `closes` is a boss that flies at its top speed while its hull is off
   * screen, `ends` one that turns home because she has left its perception.
   */
  pursuit?: "closes" | "ends" | "knows";
  /**
   * Where a summoned or pursuing ship flies to round the exclusion zones between it and Ada;
   * observations still use her actual position.
   */
  summonTarget?: Point;
  targetable: boolean;
  /**
   * The visible game area inside the device-safe insets around Ada: its edge caps each preferred
   * range, so a ship holding its range keeps its centre on screen.
   */
  view: ViewExtent;
  visibility: "visible" | "occluded" | "unknown";
}
export interface FireIntent {
  aim: Point;
  /** The weapon's damage at its level as a multiple of base shot damage. */
  damageRatio: number;
  delay: number;
  hardpointId: string | null;
  level: FireProfile["level"];
  origin: Point;
  /** A beam is a Phaser or lance shot, fired after its tell; a mine is laid where it starts. */
  projectile: FireProfile["projectile"];
  reach: FireProfile["reach"];
  speed: number;
  /** The volley's index, which picks the drawn barrel a turret with several fires from. */
  volley: number;
  weapon: FireProfile["weapon"];
}
export interface EnemyEffects {
  /** The hull is at 0 HP: the ship is destroyed. */
  defeated: boolean;
  /** Every weapon hardpoint is destroyed: the heavy stops attacking and steering. */
  disabled: boolean;
  disabledHardpoints: string[];
  /** True when every engine is disabled. */
  movementStopped: boolean;
  /** Fraction of engines still working: each gives an equal share of top speed. */
  thrust: number;
}
export interface EnemyIntent {
  aim: Point;
  effects: EnemyEffects;
  fire: FireIntent[];
  state: EnemyState;
  velocity: Point;
}

const unit = direction;
const UP: Point = { x: 0, y: -1 };

/** One recorded slice of Ada's velocity for aim. */
export interface VelocitySample {
  readonly dt: number;
  readonly velocity: Point;
}

/**
 * Appends Ada's `velocity` over `dt` more seconds to `history`, oldest first, keeping only the
 * samples the longest mode window (ENEMY_AIM.modeWindowSeconds.trend) still covers.
 */
export function recordVelocity(dt: number, velocity: Point, history: VelocitySample[]): void {
  if (!(dt > 0)) {
    return;
  }
  history.push({ dt, velocity: { ...velocity } });
  let covered = history.reduce((sum, sample) => sum + sample.dt, 0);
  while (history.length > 1 && covered - history[0]!.dt >= ENEMY_AIM.modeWindowSeconds.trend) {
    covered -= history.shift()!.dt;
  }
}

/**
 * Ada's mean velocity over the last `seconds` of `history`, or over all of it when it is shorter:
 * her displacement over that window divided by its length. Empty, she counts as at rest.
 */
export function windowVelocity(seconds: number, history: readonly VelocitySample[]): Point {
  let remaining = seconds;
  let covered = 0;
  const sum = { x: 0, y: 0 };
  for (let index = history.length - 1; index >= 0 && remaining > 0; index--) {
    const sample = history[index]!;
    const share = Math.min(sample.dt, remaining);
    sum.x += sample.velocity.x * share;
    sum.y += sample.velocity.y * share;
    covered += share;
    remaining -= share;
  }
  return covered > 0 ? { x: sum.x / covered, y: sum.y / covered } : { x: 0, y: 0 };
}

/**
 * A ship's Aim for its life: the galaxy's `aim` times 1 plus a seeded share up to
 * ENEMY_AIM.aimSpread either way, within [0, 1].
 */
export function aimSkill(aim: number, id: string): number {
  const spread = (seeded(id, 1) * 2 - 1) * ENEMY_AIM.aimSpread;
  return clamp01(aim * (1 + spread));
}

/**
 * How far the bearing of a point at `delta` turns in `seconds` at its `relative` velocity, in
 * radians: the angle a nose that takes that long to turn trails it by.
 */
function bearingTurn(seconds: number, relative: Point, delta: Point): number {
  const later = add(delta, scale(seconds, relative));
  return Math.atan2(delta.x * later.y - delta.y * later.x, delta.x * later.x + delta.y * later.y);
}

/** The weapons that never aim direct (gameplay/ships.md "Enemy aim"). */
const MISSILES: ReadonlySet<FireProfile["weapon"]> = new Set(["heavyMissile", "rapidMissile"]);

/**
 * The aim of the ship's next volley from the weapon `hardpointId` (null for its hull weapon), due
 * once `cooldown` runs out, with its round on the weapon's clock, offset by its firePhases share,
 * and its slot: its place in fire order among the weapons on its mode wheel.
 */
export function nextVolleyAim(
  aim: number,
  definition: EnemyDefinition,
  hardpointId: string | null,
  cooldown: number,
  state: Pick<EnemyState, "age" | "id">,
): VolleyAim & { readonly round: number; readonly slot: number } {
  const part =
    hardpointId === null ? null : definition.hardpoints.find((entry) => entry.id === hardpointId);
  const profile = part?.kind === "weapon" ? part.fire : definition.fire;
  const order = fireOrder(definition);
  const index = order.findIndex((entry) => entry.id === hardpointId);
  const interval = firingInterval(profile);
  // Weapons on one clock share rounds: each one's slot counts those before it on its clock and
  // its mode wheel.
  const missile = MISSILES.has(profile.weapon);
  const slot =
    index >= 0
      ? order
          .slice(0, index)
          .filter(
            (entry) =>
              firingInterval(entry.fire) === interval &&
              MISSILES.has(entry.fire.weapon) === missile,
          ).length
      : 0;
  const phase = (hardpointId !== null && firePhases(definition).get(hardpointId)) || 0;
  const round = volleyRound(interval, phase, state.age + Math.max(0, cooldown));
  const clock = `${state.id}:${interval}`;
  const drawn = volleyAim(aim, clock, profile.weapon, round, slot, definition.bossAim);
  return { ...drawn, round, slot };
}

/** One volley's aim: its mode and its random error either side of its line, in radians. */
export interface VolleyAim {
  readonly error: number;
  readonly mode: AimMode;
}

/**
 * The volley round of a weapon's volley at `time` seconds of the ship's age: its interval count,
 * less `phase`, its share of the interval (firePhases), so one cycle of every gun on a clock shares
 * a round.
 */
export function volleyRound(interval: number, phase: number, time: number): number {
  return Math.floor(time / interval - phase);
}

/**
 * The aim of volley `round` on the weapon clock `clock` (a ship's weapons sharing one firing
 * interval) from its weapon at `slot` on its mode wheel (a missile's, for Heavy and Rapid
 * Missiles, or a boss's): one seeded draw per round picks a start on the wheel and each weapon
 * takes the entry `slot` places on, so a volley brackets Ada. Its error is a seeded share of the
 * volley error at the galaxy's `aim` either way.
 */
export function volleyAim(
  aim: number,
  clock: string,
  weapon: FireProfile["weapon"],
  round: number,
  slot: number,
  boss = false,
): VolleyAim {
  const wheel: readonly AimMode[] = MISSILES.has(weapon)
    ? ENEMY_AIM.missileWheel
    : boss
      ? ENEMY_AIM.boss.modeWheel
      : ENEMY_AIM.modeWheel;
  const start = Math.floor(enemyRandom(`${clock}:volley:${round}`)() * wheel.length);
  const error =
    (enemyRandom(`${clock}:volley:${round}:${slot}`)() * 2 - 1) * volleyErrorRadians(aim);
  return { error, mode: wheel[(start + slot) % wheel.length]! };
}

/**
 * The sideways aim drift at `age` seconds, in radians: a smooth seeded swing of up to
 * ENEMY_AIM.driftRadians either way with period ENEMY_AIM.driftPeriod, never random per shot.
 */
export function aimDrift(id: string, age: number): number {
  const phase = seeded(id, 2) * Math.PI * 2;
  return ENEMY_AIM.driftRadians * Math.sin((age * Math.PI * 2) / ENEMY_AIM.driftPeriod + phase);
}

/**
 * Where a shot from `origin` at `speed` aims to meet a target moving at `velocity`: the target
 * led by `skill` of its movement until the shot arrives, never behind it and never more than
 * ENEMY_AIM.maxLeadSeconds of its movement. A shot that cannot catch the target takes the cap.
 * `overshoot` multiplies that lead. The shot also drifts with `launch`, the velocity it takes from
 * its ship, so the point allows for that drift.
 */
export function leadPoint(
  origin: Point,
  target: Point,
  velocity: Point,
  speed: number,
  skill: number,
  { launch = { x: 0, y: 0 }, overshoot = 1 }: { launch?: Point; overshoot?: number } = {},
): Point {
  const offset = { x: target.x - origin.x, y: target.y - origin.y };
  const closing = { x: velocity.x - launch.x, y: velocity.y - launch.y };
  // The arrival time t solves |offset + closing t| = speed t.
  const a = closing.x ** 2 + closing.y ** 2 - speed ** 2;
  const b = 2 * (offset.x * closing.x + offset.y * closing.y);
  const c = offset.x ** 2 + offset.y ** 2;
  let arrival: number = ENEMY_AIM.maxLeadSeconds;
  if (Math.abs(a) < 1e-9) {
    arrival = b < 0 ? -c / b : arrival;
  } else {
    const root = b * b - 4 * a * c;
    if (root >= 0) {
      const times = [(-b - Math.sqrt(root)) / (2 * a), (-b + Math.sqrt(root)) / (2 * a)];
      arrival = Math.min(...times.filter((time) => time >= 0), arrival);
    }
  }
  // The arrival time is within the lead limit, so the lead is before `overshoot` multiplies it.
  const lead = clamp01(skill) * arrival * overshoot;
  return {
    x: target.x + velocity.x * lead - launch.x * arrival,
    y: target.y + velocity.y * lead - launch.y * arrival,
  };
}

/** Current speed as a fraction of the enemy's maximum speed, clamped to [0, 1], for jets. */
export function enemySpeedFraction(
  definition: EnemyDefinition,
  state: Pick<EnemyState, "velocity">,
): number {
  return speedFraction(definition.physics.maxSpeed, state.velocity);
}

/** World-axis offset of a hardpoint from the hull centre for the given hull facing. */
export function hardpointOffset(
  definition: EnemyDefinition,
  adaWidth: number,
  facing: Point,
  part: Pick<HardpointDefinition, "offset">,
): Point {
  if ("id" in part && typeof part.id === "string") {
    const anchor = hardpointAnchorOffset(muzzleArtForDefinition(definition), part.id, facing);
    if (anchor) {
      return anchor;
    }
  }
  const width = definition.sizeRatio * adaWidth;
  return hullOffset(facing, { x: part.offset.x * width, y: part.offset.y * width });
}

/** A hull weapon's own port on an interceptor, or undefined for another ship. */
function hullPortOffset(
  definition: EnemyDefinition,
  weapon: FireProfile["weapon"],
  state: EnemyState,
): Point | undefined {
  return (definition.assetKey ?? state.archetype) === "interceptor"
    ? interceptorMuzzleOffset(weapon === "phaser" ? "phaser" : "laser", state.facing)
    : undefined;
}

/**
 * A weapon's fire line for the ship as it is now: from the drawn barrel tip `volley` picks when
 * its art defines muzzles, else from the hardpoint's (or the hull's) model origin, along the
 * weapon's current aim as a unit heading. Null for a weapon that has not aimed or is not fitted.
 */
export function enemyFireLine(
  definition: EnemyDefinition,
  adaWidth: number,
  hardpointId: string | null,
  volley: number,
  state: EnemyState,
): { aim: Point; origin: Point } | null {
  const part =
    hardpointId === null ? null : definition.hardpoints.find((entry) => entry.id === hardpointId);
  const aim =
    hardpointId === null
      ? state.aim
      : (state.hardpoints.find((entry) => entry.id === hardpointId)?.aim ?? null);
  if (!aim || !magnitude(aim) || part === undefined) {
    return null;
  }
  const art = muzzleArtForDefinition(definition) ?? MUZZLE_ART[state.archetype];
  const layout = muzzleLayout(definition, art);
  // A fixed front gun fires from its drawn shot origin; a turret from its barrel tip.
  const tip =
    (part === null
      ? hullPortOffset(definition, (definition.secondFire ?? definition.fire).weapon, state)
      : undefined) ??
    (part?.kind === "weapon" && part.fixed
      ? fixedMuzzleOffset(art, part.id, state.facing)
      : undefined) ??
    muzzleOffset(layout, hardpointId, state.facing, aim, volley);
  const offset = tip ?? (part ? hardpointOffset(definition, adaWidth, state.facing, part) : null);
  return {
    aim: unit(aim),
    origin: offset
      ? { x: state.position.x + offset.x, y: state.position.y + offset.y }
      : { ...state.position },
  };
}

/**
 * Whether a fixed forward weapon's unit line of fire lies within `arcRadians` either side of the
 * unit hull `facing`: the nose arc a fixed gun fires inside.
 */
export function withinNoseArc(arcRadians: number, facing: Point, line: Point): boolean {
  return line.x * facing.x + line.y * facing.y >= Math.cos(arcRadians);
}

/** Whether an enemy is destroyed: its hull at 0 HP, whatever its hardpoints. */
export function enemyDefeated(state: Pick<EnemyState, "hp">): boolean {
  return state.hp <= 0;
}

/** Hull plus hardpoint hp; a drop between steps means the ship was hit. */
export function enemyIntegrity(state: Pick<EnemyState, "hardpoints" | "hp">): number {
  return state.hardpoints.reduce((sum, part) => sum + part.hp, state.hp);
}

const freshTactic = (integrity: number): TacticState => ({
  integrity,
  phase: "attack",
  seconds: 0,
  volleys: 0,
});

export function enemyEffects(_definition: EnemyDefinition, state: EnemyState): EnemyEffects {
  return {
    defeated: enemyDefeated(state),
    disabled: state.salvaged || state.surrendered === true,
    disabledHardpoints: [],
    movementStopped: state.surrendered === true,
    thrust: 1,
  };
}

export function createEnemy(
  definition: EnemyDefinition,
  identity: {
    archetype: EnemyActorKind;
    escortOf?: string | null;
    hullProfile?: HeavyHullProfile;
    id: string;
    packId: string | null;
    phase: number;
    platformWeapon?: PlatformWeapon;
    weaponLevel?: WeaponLevel;
  },
  position: Point,
): EnemyState {
  return {
    age: 0,
    aim: null,
    ...identity,
    disabled: false,
    engaged: false,
    escortOf: identity.escortOf ?? null,
    facing: { ...UP },
    fleeing: false,
    hardpoints: definition.hardpoints.map((part) => ({
      aim: null,
      cooldown: 0,
      hp: part.hp,
      id: part.id,
    })),
    heading: null,
    home: { ...position },
    hp: definition.hp,
    lastSeen: null,
    lastSeenAge: 0,
    position: { ...position },
    primaryCooldown: 0,
    pursuitSeconds: 0,
    returnSeconds: 0,
    returning: false,
    salvaged: false,
    tactic: freshTactic(definition.hardpoints.reduce((sum, part) => sum + part.hp, definition.hp)),
    velocity: { x: 0, y: 0 },
  };
}

/** A retaliator that no attack on it or its spawn group has provoked: it is neutral to Ada. */
export function unprovoked(state: EnemyState): boolean {
  return (
    state.archetype === "retaliator" &&
    !state.engaged &&
    !state.provocationCued &&
    state.hitAt === undefined
  );
}

/**
 * Contacts on any part damage the hull. A hit engages the ship, wakes a returning ship that is
 * not fleeing, records its age and tells it where Ada was, `from`, as last seen there. A hit that
 * does not provoke only damages.
 */
export function damageEnemy(
  definition: EnemyDefinition,
  hit: {
    amount: number;
    /** Whether the hit begins the fight, as Ada's shots do. */
    begins?: boolean;
    from?: Point;
    hardpointId: string | null;
    provokes?: boolean;
  },
  state: EnemyState,
): EnemyState {
  if (
    !Number.isFinite(hit.amount) ||
    hit.amount <= 0 ||
    enemyDefeated(state) ||
    state.salvaged ||
    state.surrendered
  ) {
    return state;
  }
  return {
    ...state,
    disabled: false,
    ...(hit.provokes === false
      ? {}
      : { ...engagement(hit.begins !== false, hit.from, state), hitAt: state.age }),
    hp: Math.max(definition.hullFloor ?? 0, state.hp - hit.amount),
  };
}

/** Whether the ship's fight with Ada has begun (EnemyState.inCombat). */
function fightBegun(state: EnemyState): boolean {
  return state.inCombat ?? state.engaged;
}

/** Engages the ship, wakes it from a return unless it is fleeing and tells it where Ada was. */
function engagement(
  begins: boolean,
  from: Point | undefined,
  state: EnemyState,
): Partial<EnemyState> {
  const wake = state.returning && !state.fleeing;
  return {
    engaged: true,
    inCombat: begins || fightBegun(state),
    ...(wake ? { pursuitSeconds: 0, returnSeconds: 0, returning: false } : {}),
    ...(from ? { lastSeen: { x: from.x, y: from.y }, lastSeenAge: 0 } : {}),
  };
}

/**
 * Turns a live ship hostile without damaging it, as an attack on its retaliator spawn group does
 * (gameplay/ships.md "Ambient admission"): it engages as a hit would, learning that Ada was at `from`,
 * but records no hit, so it does not retaliate through her cover.
 */
export function provokeEnemy(from: Point, state: EnemyState): EnemyState {
  if (enemyDefeated(state) || state.disabled || state.salvaged || state.surrendered) {
    return state;
  }
  return { ...state, ...engagement(true, from, state) };
}

/** Within ENEMY_RETALIATION_SECONDS of its last hit, a ship knows where Ada is as though it sees her. */
function retaliating(state: EnemyState): boolean {
  return state.hitAt !== undefined && state.age - state.hitAt <= ENEMY_RETALIATION_SECONDS;
}

/** Push away from nearby live peers, strongest when closest. */
function separation(definition: EnemyDefinition, context: EnemyContext, state: EnemyState): Point {
  const push = { x: 0, y: 0 };
  if (context.passes) {
    return push;
  }
  for (const peer of context.peers) {
    if (peer.id === state.id || peer.hp <= 0) {
      continue;
    }
    const delta = worldDelta(context, peer.position, state.position);
    const length = magnitude(delta);
    if (length > 0 && length < definition.steering.separation) {
      const weight = 1 - length / definition.steering.separation;
      push.x += (delta.x / length) * weight;
      push.y += (delta.y / length) * weight;
    }
  }
  return push;
}

/** Steer to a point, slowing on approach so momentum cannot carry the ship around it. */
function arrive(
  definition: EnemyDefinition,
  context: WorldContext,
  maxSpeed: number,
  goal: Point,
  state: EnemyState,
): Point {
  const offset = worldDelta(context, state.position, goal);
  const distance = magnitude(offset);
  if (distance <= ENEMY_STEERING.arrivalRadius) {
    return { x: 0, y: 0 };
  }
  const arrival = Math.min(
    1,
    distance / Math.max(0.001, maxSpeed * definition.physics.brakingSeconds),
  );
  return { x: (offset.x / distance) * arrival, y: (offset.y / distance) * arrival };
}

/** How far inward a circling course turns from afar, relative to its sideways share. */
const LOOP_INWARD = 3;

/**
 * A unit course circling `point` at `radius` on `side` from `from`: sideways on the circle,
 * bending outward inside it and inward beyond it, at most LOOP_INWARD to one.
 */
function circling(
  context: WorldContext,
  point: Point,
  radius: number,
  side: number,
  from: Point,
  state: EnemyState,
): Point {
  const offset = worldDelta(context, point, from);
  const distance = magnitude(offset);
  const outward = distance
    ? scale(1 / distance, offset)
    : rotate(seeded(state.id, 15) * Math.PI * 2, UP);
  const correction = clamp(-LOOP_INWARD, 1, 1 - distance / radius);
  return unit({
    x: outward.x * correction - side * outward.y,
    y: outward.y * correction + side * outward.x,
  });
}

/**
 * A request that follows a moving `target` with `velocity`: its velocity as a share of `speed`
 * plus a closing term on the offset one velocity response time ahead, which reaches full speed
 * `brakingSeconds` of travel out, capped at 1.
 */
function follow(
  definition: EnemyDefinition,
  context: WorldContext,
  speed: number,
  target: Point,
  velocity: Point,
  state: EnemyState,
): Point {
  const reach = Math.max(0.001, speed * definition.physics.brakingSeconds);
  // The offset is taken where the ship and its target will be after the velocity response time,
  // so the ship's momentum does not carry it back and forth across the target.
  const response = definition.physics.accelerationSeconds;
  const offset = add(
    worldDelta(context, state.position, target),
    scale(response, subtract(velocity, state.velocity)),
  );
  const request = {
    x: velocity.x / Math.max(0.001, speed) + offset.x / reach,
    y: velocity.y / Math.max(0.001, speed) + offset.y / reach,
  };
  const size = magnitude(request);
  return size > 1 ? scale(1 / size, request) : request;
}

/** A noncombat course with the existing peer separation, at the same pace. */
function separated(
  definition: EnemyDefinition,
  context: EnemyContext,
  course: Point,
  state: EnemyState,
): Point {
  const pace = magnitude(course);
  const push = separation(definition, context, state);
  if (!pace || (!push.x && !push.y)) {
    return course;
  }
  const steered = unit({ x: course.x / pace + push.x, y: course.y / pace + push.y });
  return magnitude(steered) ? scale(pace, steered) : course;
}

/** A movable ship's request raised to ENEMY_KEEP_MOVING.minimumShare, along its facing at rest. */
function keepMoving(state: EnemyState, request: Point): Point {
  const share = magnitude(request);
  const floor = ENEMY_KEEP_MOVING.minimumShare;
  if (share >= floor) {
    return request;
  }
  const course = share ? scale(1 / share, request) : unit(state.facing);
  return scale(floor, magnitude(course) ? course : UP);
}

/** Whether a ship flies a mining hull, which traces asteroid edges while idle. */
const mining = (state: EnemyState): boolean => {
  const variant = retaliatorVariant(state);
  return variant !== undefined && MINING_HULLS.includes(variant);
};

/** A solo patrol's direction: its flipped side, else its seeded side. */
const patrolSide = (state: EnemyState): -1 | 1 =>
  state.patrolFlip?.side ?? (seeded(state.id, 14) < 0.5 ? -1 : 1);

/** A miner has reached its traced edge within this many edge offsets of the outline. */
const MINER_ARRIVAL = 3;

/** Seconds a flipped patrol keeps its new direction before obstacle steering may flip it again. */
const FLIP_SECONDS = 2;

/**
 * The live members of a ship's pack that fly its shared route, the ship included: two or more
 * ships sharing its pack id, less escorts with a live leader. Empty when the ship flies alone.
 */
function packMembers(context: EnemyContext, state: EnemyState): PackMember[] {
  if (state.packId === null) {
    return [];
  }
  const peers = context.peers.filter(
    (peer) =>
      peer.id !== state.id &&
      peer.packId === state.packId &&
      peer.hp > 0 &&
      !peer.disabled &&
      !escorted(context, peer),
  );
  if (!peers.length || escorted(context, state)) {
    return [];
  }
  return [state, ...peers].map((member) => ({
    age:
      member.id === state.id
        ? (context.peers.find((peer) => peer.id === state.id)?.age ?? state.age)
        : member.age,
    home: member.home,
    id: member.id,
    // The larger of its spacing radius and its collision radius.
    spacing: Math.max(
      spacingRadius(context.routePosition, member),
      (context.adaWidth / 2) * ENEMY_SIZE_RATIOS[member.archetype],
    ),
  }));
}

/**
 * A pack member's request on its pack's shared route through `anchor` (gameplay/ships.md "Keep
 * moving"), or null for a ship flying alone.
 */
function packCourse(
  definition: EnemyDefinition,
  context: EnemyContext,
  speed: number,
  anchor: Point | null,
  state: EnemyState,
): Point | null {
  const members = packMembers(context, state);
  if (!members.length || !definition.navigation || state.packId === null) {
    return null;
  }
  const combatShare = definition.behaviour.kind === "siege" ? SIEGE_PATROL_SHARE : 1;
  const pace = speed * definition.navigation.patrolShare * combatShare;
  const slot = packSlot(
    definition.navigation,
    { gap: ENEMY_KEEP_MOVING.packGap, memberSpacing: context.packSpacing ?? 0 },
    state.packId,
    anchor ?? packAnchor(context, state.home, members),
    pace,
    members,
    state.id,
  );
  return slot
    ? follow(definition, context, speed, slot.point, scale(pace, slot.tangent), state)
    : null;
}

/**
 * A leader's current top pace from its working engines at `position`'s engine level: its fight
 * speed while it sieges, else its patrol speed (with a siege leader's patrol share). None for a
 * ship without navigation.
 */
function leaderPace(position: RoutePosition, leader: EnemyState): number {
  const definition = shipCatalogEntry(leader.archetype);
  if (!definition?.navigation || leader.archetype === "hostileStation") {
    return 0;
  }
  const top =
    enemyEnginePhysics(position, leader.archetype).maxSpeed *
    enemyEffects(definition, leader).thrust;
  if (definition.behaviour.kind !== "siege") {
    return top * definition.navigation.patrolShare;
  }
  return (
    top *
    (leader.engaged && !leader.returning
      ? definition.behaviour.speedFraction
      : SIEGE_PATROL_SHARE * definition.navigation.patrolShare)
  );
}

/**
 * An escort's request on its leader's station ring: its station `gap` from the leader turns with
 * the leader's age on the leader's seeded side, so a leader's escorts keep their equal angles. The
 * ring moves each escort at the minimum share of its speed plus its leader's current top pace,
 * so it keeps the floor even when its leader moves against the ring.
 */
function escortRing(
  definition: EnemyDefinition,
  context: EnemyContext,
  speed: number,
  leader: EnemyState,
  state: EnemyState,
): Point {
  const gap = spacingRadius(context.routePosition, leader) + escortTuning.stationGap;
  const side = seeded(leader.id, 14) < 0.5 ? -1 : 1;
  const rate =
    (ENEMY_KEEP_MOVING.minimumShare * speed + leaderPace(context.routePosition, leader)) / gap;
  // It follows the station where the ring and its leader will be one velocity response time
  // ahead, so its lagging turn does not carry it wide of the ring.
  const lead = definition.physics.accelerationSeconds;
  const angle = state.phase + side * rate * (leader.age + lead);
  const radial = { x: Math.cos(angle), y: Math.sin(angle) };
  const station = add(add(leader.position, scale(lead, leader.velocity)), scale(gap, radial));
  const turning = scale(rate * gap, { x: -radial.y * side, y: radial.x * side });
  return follow(
    definition,
    context,
    speed,
    station,
    { x: leader.velocity.x + turning.x, y: leader.velocity.y + turning.y },
    state,
  );
}

/**
 * Smooth approach to a seeded ellipse passing through its anchor. The flow uses current
 * position and fixed ship identity, so resuming or changing frame rate never rerolls a route.
 */
function navigate(
  definition: EnemyDefinition,
  context: WorldContext,
  stationAnchor: StationGuardAnchor | undefined,
  anchor: Point,
  searching: boolean,
  state: EnemyState,
): Point {
  const tuning = definition.navigation;
  if (!tuning) {
    return { x: 0, y: 0 };
  }
  if (stationAnchor) {
    const course = stationGuardPatrol(
      context,
      stationAnchor,
      state.home,
      patrolSide(state),
      state.position,
    );
    const radius = stationGuardPatrolRadius(context, stationAnchor, state.home);
    const approach = easeProgress(
      "smoothstep",
      Math.abs(worldDistance(context, stationAnchor.center, state.position) - radius) /
        tuning.approachRadius,
    );
    const combatShare = definition.behaviour.kind === "siege" ? SIEGE_PATROL_SHARE : 1;
    const pace =
      combatShare *
      (searching
        ? tuning.patrolShare + (tuning.searchShare - tuning.patrolShare) * approach
        : tuning.patrolShare);
    return { x: course.x * pace, y: course.y * pace };
  }
  const radius =
    tuning.patrolRadius[0] +
    seeded(state.id, 11) * (tuning.patrolRadius[1] - tuning.patrolRadius[0]);
  const ellipse =
    tuning.ellipseRatio[0] +
    seeded(state.id, 12) * (tuning.ellipseRatio[1] - tuning.ellipseRatio[0]);
  const heading = state.phase + seeded(state.id, 13) * Math.PI * 2;
  const side = patrolSide(state);
  const offset = rotate(heading, { x: radius, y: 0 });
  const relative = worldDelta(context, anchor, state.position);
  const local = rotate(-heading, { x: relative.x - offset.x, y: relative.y - offset.y });
  const x = local.x / radius;
  const y = local.y / (radius * ellipse);
  const radial = Math.hypot(x, y);
  const correction = clamp(-1, 1, 1 - radial);
  const orbit = rotate(
    heading,
    unit({
      x: x * correction - side * y,
      y: (y * correction + side * x) * ellipse,
    }),
  );
  const approach = easeProgress("smoothstep", ((radial - 1) * radius) / tuning.approachRadius);
  const toward = unit(worldDelta(context, state.position, anchor));
  const course = unit({
    x: orbit.x * (1 - approach) + toward.x * approach,
    y: orbit.y * (1 - approach) + toward.y * approach,
  });
  const combatShare = definition.behaviour.kind === "siege" ? SIEGE_PATROL_SHARE : 1;
  const pace =
    combatShare *
    (searching
      ? tuning.patrolShare + (tuning.searchShare - tuning.patrolShare) * approach
      : tuning.patrolShare);
  // At the ellipse centre its tangent is undefined; the fixed route heading exits it smoothly.
  const nonzero = magnitude(course) ? course : rotate(heading, { x: 0, y: side });
  return { x: nonzero.x * pace, y: nonzero.y * pace };
}

/** The live capital an escort guards, if it is loaded and not disabled. */
function escorted(context: EnemyContext, state: EnemyState): EnemyState | undefined {
  return state.escortOf === null
    ? undefined
    : context.peers.find((peer) => peer.id === state.escortOf && peer.hp > 0 && !peer.disabled);
}

/**
 * The side a ship circles or passes Ada on, +1 or -1: the side it reversed to on losing sight of
 * her, else its side fixed by its phase.
 */
export const circlingSide = (state: EnemyState): number =>
  state.circleFlip?.side ?? (Math.cos(state.phase) >= 0 ? 1 : -1);

/** How far each edge of the visible game area lies from Ada, in screen px. */
export interface ViewExtent {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * The visible game area around Ada: the safe game area inside the device-safe insets, in
 * game-area px from its top-left corner (safeGameArea), with Ada at the game area's centre; without
 * one, the whole 720x360 game area, clipped to a smaller `viewport`.
 */
export function viewExtent(
  viewport: { readonly viewportHeight: number; readonly viewportWidth: number },
  safeArea?: {
    readonly height: number;
    readonly width: number;
    readonly x: number;
    readonly y: number;
  },
): ViewExtent {
  const height = Math.min(SCREEN.height, viewport.viewportHeight);
  const width = Math.min(SCREEN.width, viewport.viewportWidth);
  const area = safeArea ?? {
    height,
    width,
    x: (SCREEN.width - width) / 2,
    y: (SCREEN.height - height) / 2,
  };
  const centre = { x: SCREEN.width / 2, y: SCREEN.height / 2 };
  return {
    bottom: Math.max(0, area.y + area.height - centre.y),
    left: Math.max(0, centre.x - area.x),
    right: Math.max(0, area.x + area.width - centre.x),
    top: Math.max(0, centre.y - area.y),
  };
}

/** The distance from Ada to the edge of the visible game area `view` along the world direction `away`. */
export function viewEdgeDistance(view: ViewExtent, away: Point): number {
  const length = magnitude(away);
  if (!length) {
    return Infinity;
  }
  const screen = toScreen({ x: away.x / length, y: away.y / length });
  const across =
    screen.x > 0 ? view.right / screen.x : screen.x < 0 ? view.left / -screen.x : Infinity;
  const down =
    screen.y > 0 ? view.bottom / screen.y : screen.y < 0 ? view.top / -screen.y : Infinity;
  return Math.min(across, down);
}

/** Whether the hull of a ship at `position` is wholly outside the visible game area around Ada. */
export function hullOffScreen(
  context: Pick<EnemyContext, "player" | "routePosition" | "view" | "worldSide">,
  ship: EnemyState,
): boolean {
  const away = worldDelta(context, context.player, ship.position);
  return (
    magnitude(away) - spacingRadius(context.routePosition, ship) >
    viewEdgeDistance(context.view, away)
  );
}

/**
 * A preferred range for this step: its maximum capped at the distance from Ada to the visible
 * game area's edge toward the ship, `aim` being the unit line from the ship to her, never below
 * its minimum.
 */
export function heldRange(view: ViewExtent, aim: Point, range: PreferredRange): PreferredRange {
  const edge = viewEdgeDistance(view, { x: -aim.x, y: -aim.y });
  return { max: clampFromMinimum(range.min, range.max, edge), min: range.min };
}

/**
 * Steering that holds `range` from Ada along `aim`: straight in beyond its maximum, straight out
 * inside its minimum, and sideways on `side` across the range, blending through it.
 */
function holdRange(range: PreferredRange, aim: Point, distance: number, side: number): Point {
  const half = (range.max - range.min) / 2;
  const radial = half > 0 ? clamp(-1, 1, (distance - range.min - half) / half) : 0;
  const across = Math.sqrt(1 - radial * radial) * side;
  return { x: aim.x * radial - aim.y * across, y: aim.y * radial + aim.x * across };
}

/**
 * A movement request capped by its direction relative to the hull `facing`: full speed ahead,
 * `lateralShare` sideways and `reverseShare` straight back, along two half-ellipses between them.
 */
export function strafeLimited(guns: ForwardGuns, facing: Point, request: Point): Point {
  const size = magnitude(request);
  if (!size) {
    return request;
  }
  const ahead = (request.x * facing.x + request.y * facing.y) / size;
  const across = (request.y * facing.x - request.x * facing.y) / size;
  const cap =
    1 / Math.hypot(ahead / (ahead >= 0 ? 1 : guns.reverseShare), across / guns.lateralShare);
  return size <= cap ? request : { x: (request.x * cap) / size, y: (request.y * cap) / size };
}

const retreatActive = (state: EnemyState): boolean =>
  state.retreat !== undefined && state.retreat.endedAt === undefined;
const retreatReady = (definition: EnemyDefinition, state: EnemyState): boolean =>
  !state.retreat ||
  (state.retreat.endedAt !== undefined &&
    state.age - state.retreat.endedAt >= definition.retreats[state.retreat.kind].cooldownSeconds);
function beginRetreat(
  context: WorldContext,
  kind: RetreatState["kind"],
  state: EnemyState,
): RetreatState {
  const known = state.lastSeen ?? state.position;
  const away = unit(worldDelta(context, known, state.position));
  const fallback = unit(state.facing);
  return {
    away: magnitude(away) ? away : magnitude(fallback) ? fallback : { ...UP },
    kind,
    origin: { ...state.position },
    startedAt: state.age,
  };
}
function retreatCourse(policy: RetreatPolicy, state: EnemyState): Point {
  const retreat = state.retreat!;
  const curve =
    easeProgress("smoothstep", (state.age - retreat.startedAt) / policy.seconds) *
    policy.curveRadians;
  return rotate((seeded(state.id, 21) < 0.5 ? -1 : 1) * curve, retreat.away);
}

/**
 * Advances the behaviour phase. Hit-and-run pulls away after a hit or a burst within its
 * bounded retreat policy and cooldown. Strafe holds its course for a pass once it closes on Ada
 * within its preferred maximum (`range` this step), loops on once the range to her opens, past
 * closest approach, and turns back once its outward momentum would carry it to the maximum.
 * `relative` is its velocity relative to Ada's and `aim` the unit line to her. Leaving the
 * engagement resets to a fresh attack.
 */
function nextTactic(
  definition: EnemyDefinition,
  context: WorldContext,
  range: PreferredRange | undefined,
  next: EnemyState,
  aim: Point,
  distance: number,
  relative: Point,
  state: EnemyState,
): TacticState {
  const integrity = enemyIntegrity(next);
  const hit = integrity < state.tactic.integrity;
  const tactic: TacticState = {
    ...state.tactic,
    integrity,
    seconds: state.tactic.seconds + (next.age - state.age),
  };
  const enter = (phase: TacticState["phase"]): TacticState => ({
    ...tactic,
    phase,
    seconds: 0,
    volleys: 0,
  });
  if (!next.engaged || next.returning || next.fleeing) {
    return tactic.phase === "attack" && tactic.volleys === 0 ? tactic : enter("attack");
  }
  const behaviour = definition.behaviour;
  if (behaviour.kind === "hitAndRun") {
    if (retreatActive(next)) {
      return tactic.phase === "retreat" ? tactic : enter("retreat");
    }
    if (tactic.phase === "retreat") {
      return enter("attack");
    }
    // Beyond its preferred range it is already out, so it keeps attacking an Ada who backs away.
    if (
      retreatReady(definition, next) &&
      (hit || tactic.volleys >= behaviour.burstVolleys) &&
      (!range || distance <= range.max)
    ) {
      next.retreat = beginRetreat(context, "hitAndRun", next);
      return enter("retreat");
    }
  } else if (behaviour.kind === "strafe" && range) {
    const closing = relative.x * aim.x + relative.y * aim.y;
    if (tactic.phase === "attack" && closing > 0 && distance <= range.max) {
      return enter("pass");
    }
    // It turns back once its outward momentum would carry it to the maximum.
    if (
      (tactic.phase === "pass" || tactic.phase === "loop") &&
      distance - closing * ENEMY_STRAFE.turnBackTurns * definition.physics.turnSeconds >= range.max
    ) {
      return enter("attack");
    }
    if (tactic.phase === "pass" && closing < 0) {
      return enter("loop");
    }
  }
  return tactic;
}

/**
 * Desired movement as a fraction of maximum speed: a unit vector, or shorter on arrival. `aim`
 * points at Ada, or at her last-seen position while she is unseen, `distance` away. `seen` is
 * whether the ship fights her: it sees her, knows where she is, or keeps its fight through a brief
 * loss of sight.
 * `range` is its preferred range this step (heldRange). A stationary ship never moves.
 */
function steering(
  definition: EnemyDefinition,
  context: EnemyContext,
  maxSpeed: number,
  seen: boolean,
  range: PreferredRange | undefined,
  aim: Point,
  distance: number,
  state: EnemyState,
): Point {
  if (definition.behaviour.kind === "stationary") {
    return { x: 0, y: 0 };
  }
  const leader = escorted(context, state);
  if (state.returning) {
    if (!definition.navigation) {
      return arrive(definition, context, maxSpeed, state.home, state);
    }
    // A returning pack member makes for its place on the pack's route through home.
    return separated(
      definition,
      context,
      packCourse(definition, context, maxSpeed, null, state) ??
        navigate(definition, context, context.stationGuardAnchor, state.home, true, state),
      state,
    );
  }
  if (retreatActive(state)) {
    return retreatCourse(definition.retreats[state.retreat!.kind], state);
  }
  if (!state.engaged || !context.targetable) {
    const investigate =
      state.retreat?.endedAt !== undefined &&
      state.lastSeen !== null &&
      state.lastSeenAge < definition.pursuit.unseenSeconds;
    const peaceful =
      state.archetype === "retaliator" &&
      !state.engaged &&
      !state.fleeing &&
      !investigate &&
      !context.stationGuardAnchor &&
      definition.navigation !== null;
    // An idle Mining Freighter traces its picked rock's edge (gameplay/ships.md "Miners").
    const edge = context.miner?.edge;
    if (peaceful && mining(state) && state.miner?.rock && edge && definition.navigation) {
      const offset = spacingRadius(context.routePosition, state) + ENEMY_KEEP_MOVING.edgeGap;
      // It travels to the rock at its patrol pace and traces the edge at the minimum speed.
      const pace =
        edge.distance > MINER_ARRIVAL * offset
          ? definition.navigation.patrolShare
          : ENEMY_KEEP_MOVING.minimumShare;
      // Turning in by its velocity's lag around the curve keeps the hull on the edge.
      const course = leadCourse(
        pace * maxSpeed,
        definition.physics.accelerationSeconds,
        edge,
        edgeCourse(offset, patrolSide(state), edge),
      );
      return separated(definition, context, scale(pace, course), state);
    }
    // An idle escort with a live leader keeps its station ring.
    if (leader && !investigate && definition.navigation) {
      return separated(
        definition,
        context,
        escortRing(definition, context, maxSpeed, leader, state),
        state,
      );
    }
    const industrial =
      peaceful && !mining(state) && definition.navigation && context.retaliatorNavigation
        ? retaliatorNavigation(
            {
              ...context.retaliatorNavigation,
              navigation: definition.navigation,
              pursuit: { homeRadius: INDUSTRIAL_HOME_RADIUS },
              ...(context.worldSide === undefined ? {} : { worldSide: context.worldSide }),
            },
            state,
          )
        : undefined;
    const idleDefinition =
      industrial && definition.navigation
        ? {
            ...definition,
            navigation: { ...definition.navigation, patrolRadius: industrial.patrolRadius },
          }
        : definition;
    const pack =
      !industrial && !context.stationGuardAnchor
        ? packCourse(definition, context, maxSpeed, investigate ? state.lastSeen : null, state)
        : null;
    return separated(
      definition,
      context,
      pack ??
        navigate(
          idleDefinition,
          context,
          investigate ? undefined : context.stationGuardAnchor,
          investigate ? state.lastSeen! : (industrial?.anchor ?? state.home),
          investigate,
          state,
        ),
      state,
    );
  }
  const behaviour = definition.behaviour;
  if (!seen) {
    // An engaged ship that has lost sight of Ada searches where it last saw her, a pack on its
    // shared route through that point; a siege ship keeps to its slow advance.
    if (definition.navigation) {
      const pack =
        state.lastSeen && !leader
          ? packCourse(definition, context, maxSpeed, state.lastSeen, state)
          : null;
      return separated(
        definition,
        context,
        pack ??
          navigate(
            definition,
            context,
            state.lastSeen === null ? context.stationGuardAnchor : undefined,
            state.lastSeen ?? state.home,
            state.lastSeen !== null,
            state,
          ),
        state,
      );
    }
    if (!state.lastSeen) {
      return { x: 0, y: 0 };
    }
    const search = arrive(definition, context, maxSpeed, state.lastSeen, state);
    const pace = behaviour.kind === "siege" ? behaviour.speedFraction : 1;
    return { x: search.x * pace, y: search.y * pace };
  }
  const travel = context.playerDisplacement;
  if (
    state.archetype === "interceptor" &&
    state.escortOf === null &&
    distance > fightingRange(definition) &&
    travel
  ) {
    const outward = aim.x * travel.x + aim.y * travel.y;
    const { enemyDrift } = context;
    const enemyMotionX = state.velocity.x + (enemyDrift?.x ?? 0);
    const enemyMotionY = state.velocity.y + (enemyDrift?.y ?? 0);
    const closing = (aim.x * enemyMotionX + aim.y * enemyMotionY) * context.dt;
    if (outward > 0 && outward > closing) {
      return aim;
    }
  }
  const push = separation(definition, context, state);
  const toward = (scale: number): Point =>
    unit({ x: aim.x * scale + push.x, y: aim.y * scale + push.y });
  const side = circlingSide(state);
  /** Strafing across the range on the circling side, for a hold that separation cancels. */
  const along = { x: -aim.y * side, y: aim.x * side };
  // A hold begins turning against radial momentum over the velocity response time, so a narrow
  // range does not carry it in and out across the range.
  const closing = aim.x * state.velocity.x + aim.y * state.velocity.y;
  const gap = distance - closing * definition.physics.accelerationSeconds;
  /**
   * Holds `edges` from Ada, or presses in without a range. Peer separation that cancels the hold
   * leaves the ship strafing on its circling side. A pressing retaliator flies its press instead.
   */
  const hold = (edges = range): Point => {
    // Her velocity is known only while the ship sees her.
    const { x, y } = state.lastSeenAge === 0 ? context.playerVelocity : { x: 0, y: 0 };
    const leaving = aim.x * x + aim.y * y;
    const press = pressPace(
      range?.max ?? Infinity,
      gap + leaving * definition.physics.accelerationSeconds,
      leaving / maxSpeed,
      state.manoeuvre,
    );
    if (press !== undefined) {
      const course = { x: aim.x * press + push.x, y: aim.y * press + push.y };
      return scale(1 / Math.max(1, magnitude(course)), course);
    }
    if (!edges) {
      return toward(1);
    }
    const held = holdRange(edges, aim, gap, side);
    const course = unit({ x: held.x + push.x, y: held.y + push.y });
    return magnitude(course) ? course : along;
  };
  if (leader && !context.pursuit) {
    // Escorts circle their leader on its station ring and intercept Ada when she comes close
    // to it. A fighting boss's escorts fly their own behaviour.
    const hull = spacingRadius(context.routePosition, leader);
    const reach = worldDistance(context, leader.position, context.player);
    if (reach <= escortTuning.interceptRadius + hull) {
      return hold();
    }
    return escortRing(definition, context, maxSpeed, leader, state);
  }
  switch (behaviour.kind) {
    case "chase":
      return hold();
    case "swarm": {
      // Sinusoidal phase makes the hold erratic without query-dependent RNG.
      const wobble =
        Math.sin(state.age * ENEMY_STEERING.swarmWobbleRadiansPerSecond + state.phase) *
        definition.steering.wobble;
      // Off screen it only closes in.
      const drift = context.passes ? 0 : swarmDrift(definition, context, aim, distance, state);
      // Circling away from a neighbour it flies tighter, so it gains bearing; toward one, wider.
      const held = range
        ? holdRange(range, aim, gap - drift * side * ENEMY_SWARM_SPREAD.rangeShift, side)
        : aim;
      const sideways = drift * ENEMY_SWARM_SPREAD.sideways;
      return unit({
        x: held.x - held.y * wobble + push.x + aim.y * sideways,
        y: held.y + held.x * wobble + push.y - aim.x * sideways,
      });
    }
    case "hitAndRun":
      // The attack rushes to the near half of its range.
      return hold(range && { max: (range.min + range.max) / 2, min: range.min });
    case "strafe": {
      // Passes cross Ada at the preferred minimum.
      const floor = range?.min ?? 0;
      if (state.tactic.phase === "pass" || state.tactic.phase === "loop") {
        // A pass keeps its course, so momentum carries the ship past Ada before it loops back. A
        // pass bends its course to cross her at the floor's margin; a loop only bends away.
        const course = magnitude(state.velocity) ? unit(state.velocity) : aim;
        const along = Math.max(0, (aim.x * course.x + aim.y * course.y) * distance);
        const miss = {
          x: aim.x * distance - course.x * along,
          y: aim.y * distance - course.y * along,
        };
        const gap = magnitude(miss);
        const away = gap > 1e-9 ? { x: -miss.x / gap, y: -miss.y / gap } : { x: -aim.x, y: -aim.y };
        const margin = floor * ENEMY_STRAFE.floorMargin;
        const bend =
          clampFromMinimum(
            state.tactic.phase === "pass" ? -1 : 0,
            1,
            (margin - gap) / (margin - floor * ENEMY_STRAFE.floorBlendShare),
          ) * ENEMY_STRAFE.bendGain;
        return unit({ x: course.x + away.x * bend, y: course.y + away.y * bend });
      }
      // The approach aims beside Ada, so the pass goes by rather than at her.
      const offset = floor * ENEMY_STRAFE.passOffset * side;
      return unit({
        x: aim.x * distance - aim.y * offset + push.x,
        y: aim.y * distance + aim.x * offset + push.y,
      });
    }
    case "siege":
      break;
  }
  // Siege advances to its preferred range while the turrets fire, then flies its manoeuvres inside
  // it instead of pressing straight in.
  const pace =
    context.pursuit === "closes" && hullOffScreen(context, state) ? 1 : behaviour.speedFraction;
  const course =
    range && distance <= range.max
      ? manoeuvreCourse(definition, context, pace * maxSpeed, range, aim, distance, gap, state)
      : null;
  const advance = course ? unit({ x: course.x + push.x, y: course.y + push.y }) : toward(1);
  return scale(pace, magnitude(advance) ? advance : along);
}

/**
 * How far a swarm ship drifts round Ada, `distance` away along `aim`, from the swarm ships close
 * beside it in bearing: from -1 to 1, positive toward increasing angle, by its own seeded share.
 */
function swarmDrift(
  definition: EnemyDefinition,
  context: EnemyContext,
  aim: Point,
  distance: number,
  state: EnemyState,
): number {
  const player = add(state.position, scale(distance, aim));
  const reach = fightingRange(definition);
  let drift = 0;
  for (const peer of context.peers) {
    if (peer.id === state.id || peer.archetype !== "swarm" || !peer.engaged || peer.fleeing) {
      continue;
    }
    const out = worldDelta(context, player, peer.position);
    if (magnitude(out) > reach) {
      continue;
    }
    const angle = Math.atan2(aim.y * out.x - aim.x * out.y, -(aim.x * out.x + aim.y * out.y));
    const near = 1 - Math.abs(angle) / ENEMY_SWARM_SPREAD.bearing;
    if (near > 0) {
      drift += angle > 0 ? -near : near;
    }
  }
  return clamp(-1, 1, drift) * lerp(ENEMY_SWARM_SPREAD.leastShare, 1, seeded(state.id, 22));
}

/**
 * A heavy's course for its manoeuvre inside `range` of Ada, `distance` away along `aim` and `gap`
 * away once its momentum is spent (gameplay/ships.md "Heavy manoeuvres").
 */
function manoeuvreCourse(
  definition: EnemyDefinition,
  context: EnemyContext,
  speed: number,
  range: PreferredRange,
  aim: Point,
  distance: number,
  gap: number,
  state: EnemyState,
): Point {
  const side = circlingSide(state);
  const point = add(state.position, scale(distance, aim));
  /** The quarter of the range that backing off and facing hold, at its far and near edges. */
  const band = (range.max - range.min) / 4;
  switch (state.manoeuvre?.kind) {
    case "backOff":
      // Its momentum carries it a little past what it holds.
      return holdRange({ max: range.max - band / 4, min: range.max - band * 1.25 }, aim, gap, side);
    case "face":
      return holdRange({ max: range.min + band, min: range.min }, aim, gap, side);
    case "cutAcross": {
      const { playerVelocity } = context;
      const travel = magnitude(playerVelocity);
      if (travel < 1) {
        break;
      }
      // Where her course takes her, no nearer to her than the preferred minimum.
      const lead = Math.max(range.min, travel * ENEMY_MANOEUVRES.leadSeconds);
      const ahead = add(point, scale(lead / travel, playerVelocity));
      const course = follow(definition, context, speed, ahead, playerVelocity, state);
      // Near the preferred minimum it slides round her instead of closing further.
      const near = clamp01((range.min + band - gap) / band);
      const closing = Math.max(0, course.x * aim.x + course.y * aim.y);
      const out = near * closing + clamp01((range.min - gap) / band);
      return { x: course.x - aim.x * out, y: course.y - aim.y * out };
    }
  }
  // It circles around the middle of the range. It steers from where its momentum carries it over the
  // velocity response time, as a hold does, so the lagging turn of a fast heavy does not swing it
  // wide of the circle.
  const ahead = add(state.position, scale(definition.physics.accelerationSeconds, state.velocity));
  return circling(context, point, (range.min + range.max) / 2, side, ahead, state);
}

type WeaponHardpoint = HardpointDefinition & { kind: "weapon" };
const fireOrders = new WeakMap<EnemyDefinition, readonly WeaponHardpoint[]>();

/**
 * A ship's weapon hardpoints in fire order: a mounted heavy's fill order, then its fixed front
 * guns; otherwise their hardpoint order. Its clocks take their phases in this order (firePhases).
 */
export function fireOrder(definition: EnemyDefinition): readonly WeaponHardpoint[] {
  return getOrInsertComputed(definition, computeFireOrder, fireOrders);
}

function computeFireOrder(definition: EnemyDefinition): readonly WeaponHardpoint[] {
  const fill = definition.mounts
    ? [
        ...definition.mounts.fill,
        ...definition.hardpoints.flatMap((part) =>
          part.kind === "weapon" && part.fixed ? [part.id] : [],
        ),
      ]
    : definition.hardpoints.map((part) => part.id);
  return fill.flatMap((id) => {
    const part = definition.hardpoints.find((part) => part.id === id);
    return part?.kind === "weapon" ? [part] : [];
  });
}

const firePhaseMaps = new WeakMap<EnemyDefinition, ReadonlyMap<string, number>>();

/**
 * The share of its interval each weapon hardpoint waits before its first shot: guns with one
 * interval form a group, and gun j of k in group g of G waits (j + g / G) / k (gameplay/ships.md
 * "Enemy weapons"). A group so fires every interval / k, and the groups start apart.
 */
export function firePhases(definition: EnemyDefinition): ReadonlyMap<string, number> {
  return getOrInsertComputed(definition, computeFirePhases, firePhaseMaps);
}

function computeFirePhases(definition: EnemyDefinition): ReadonlyMap<string, number> {
  const groups = new Map<number, string[]>();
  for (const { fire, id } of fireOrder(definition)) {
    const interval = firingInterval(fire);
    groups.set(interval, [...(groups.get(interval) ?? []), id]);
  }
  return new Map(
    [...groups.values()].flatMap((guns, group) =>
      guns.map((id, gun) => [id, (gun + group / groups.size) / guns.length] as const),
    ),
  );
}

/**
 * How far a second hull gun starts behind the first: half the shorter interval, which keeps an
 * interval that is a multiple of the other apart too.
 */
function secondGunPhase(first: FireProfile, second: FireProfile): number {
  return Math.min(firingInterval(first), firingInterval(second)) / 2;
}

/** Keeps a ship's hull guns from firing for `seconds`, a second gun behind the first. */
export function holdHullFire(
  { fire, secondFire }: EnemyDefinition,
  seconds: number,
  state: EnemyState,
): void {
  state.primaryCooldown = seconds;
  if (secondFire) {
    state.secondCooldown = seconds + secondGunPhase(fire, secondFire);
  }
}

/** Rounded, since equal intervals reached by different divisions differ in their last digits. */
function firingInterval(profile: Pick<FireProfile, "interval">): number {
  return Math.max(0.01, Math.round(profile.interval * 1e12) / 1e12);
}

/** Pure rules: positions are supplied by the runtime after collision resolution. */
export function stepEnemy(
  ship: EnemyDefinition,
  context: EnemyContext,
  state: EnemyState,
): EnemyIntent {
  const begun = fightBegun(state);
  const definition = begun ? ship : openingDefinition(ship);
  if (!Number.isFinite(context.dt) || context.dt <= 0) {
    return {
      aim: { x: 0, y: 0 },
      effects: enemyEffects(definition, state),
      fire: [],
      state,
      velocity: { ...state.velocity },
    };
  }
  const effects = enemyEffects(definition, state);
  // Line of sight is capped at perception: nothing sees or tracks Ada beyond it, a summoned guard
  // included, which flies to where it last knew her. A hidden Ada's position is never read,
  // except by a ship she hit within ENEMY_RETALIATION_SECONDS, which knows it as though it saw her.
  const sightable = context.targetable && context.visibility === "visible";
  const summoned = context.summoned === true;
  const knows = context.targetable && context.pursuit !== undefined && context.pursuit !== "ends";
  const withinPerception =
    (sightable || summoned) &&
    worldDistance(context, state.position, context.player) <= definition.perception;
  const retaliation = context.targetable && retaliating(state);
  const observed = (sightable && withinPerception) || retaliation;
  const tracking = observed || knows || (summoned && withinPerception);
  const target = tracking ? context.player : (state.lastSeen ?? state.position);
  const delta = worldDelta(context, state.position, target);
  const aim = unit(delta);
  const distance = magnitude(delta);
  /** The ship sees Ada, within its perception. */
  const perceived = observed;
  /** A sight-aggressive ship sees Ada within its perception. */
  const sighted = perceived && definition.aggression === "sight" && !context.engagementHeld;
  /** The ship's fighting range: Ada is in its fight within it. */
  const reach = fightingRange(definition);
  /** The ship sees Ada within its fighting range. */
  const fighting = observed && distance <= reach;
  /** Its preferred range this step, capped by the visible game area toward it. */
  const range =
    definition.preferredRange && heldRange(context.view, aim, definition.preferredRange);
  const packSize = state.packId === null ? 0 : (context.initialPackSizes[state.packId] ?? 0);
  const alive =
    (context.loadedPackMembers === undefined
      ? context.peers.filter((peer) => peer.packId === state.packId && peer.hp > 0).length
      : state.packId === null
        ? 0
        : (context.loadedPackMembers[state.packId] ?? 0)) +
    (state.packId === null ? 0 : (context.dormantPackMembers?.[state.packId] ?? 0));
  const packFlee = packSize > 1 && 1 - alive / packSize >= definition.morale.packLossRatio;
  const next: EnemyState = {
    ...state,
    age: state.age + context.dt,
    disabled: effects.disabled,
    engaged:
      !effects.disabled && (state.engaged || summoned || sighted || (knows && !state.returning)),
    fleeing: state.fleeing,
    hardpoints: state.hardpoints.map((part) => ({ ...part })),
  };
  if (tracking) {
    next.lastSeen = { ...context.player };
    next.lastSeenAge = 0;
  } else {
    next.lastSeenAge += context.dt;
  }
  // A neutral ship has no fight to flee, and fleeing one would leave it hostile.
  const morale =
    !unprovoked(state) &&
    (packFlee ||
      (definition.morale.individualHpRatio > 0 &&
        state.hp / definition.hp <= definition.morale.individualHpRatio));
  if (
    !retreatActive(next) &&
    retreatReady(definition, next) &&
    (state.fleeing || (morale && !state.returning && (state.engaged || !state.retreat)))
  ) {
    next.retreat = beginRetreat(context, "morale", next);
  }
  let completedRetreat = false;
  if (retreatActive(next)) {
    const retreat = next.retreat!;
    const policy = definition.retreats[retreat.kind];
    if (
      next.age - retreat.startedAt >= policy.seconds ||
      worldDistance(context, retreat.origin, next.position) >= policy.distance
    ) {
      next.retreat = { ...retreat, endedAt: next.age };
      completedRetreat = true;
      next.engaged = false;
    }
  }
  next.fleeing = retreatActive(next) && next.retreat!.kind === "morale";
  const admitted = !context.engagementHeld;
  const recovering = next.retreat?.endedAt !== undefined;
  const reacquired = recovering && perceived && admitted;
  next.engaged = next.engaged || reacquired || summoned;
  const investigating = recovering && !next.engaged && next.lastSeen !== null && !state.returning;
  // Searching during recovery retains the finite pursuit clock and fixed last-seen knowledge.
  next.pursuitSeconds =
    (next.engaged || investigating || retreatActive(next)) && !fighting
      ? state.pursuitSeconds + context.dt
      : 0;
  const playerHomeDistance =
    observed || knows ? worldDistance(context, state.home, context.player) : 0;
  const homeDistance = worldDistance(context, state.home, state.position);
  const pursuit = definition.pursuit;
  /** The ship is beyond its home radius, or sees Ada beyond it: a chase cannot go on. */
  const homeRadius = context.pursuitHomeRadius ?? pursuit.homeRadius;
  const leashed = homeDistance >= homeRadius || playerHomeDistance > homeRadius;
  const returnSeconds = state.returning ? (state.returnSeconds ?? 0) + context.dt : 0;
  if (summoned) {
    next.returning = false;
    next.pursuitSeconds = 0;
  } else if (state.returning) {
    // A returning ship that is not fleeing re-engages on sight within perception once
    // rearmSeconds have passed and the chase could go on, a retaliator too, since it has fought
    // Ada. At home, a definite observation that does not see her (she is hidden or beyond
    // perception) also clears the latch without engaging.
    const rearm =
      !next.fleeing &&
      (perceived || knows) &&
      (!recovering || admitted) &&
      returnSeconds >= pursuit.rearmSeconds &&
      !leashed;
    const settled =
      homeDistance <= ENEMY_STEERING.arrivalRadius &&
      context.targetable &&
      context.visibility !== "unknown" &&
      !tracking;
    if (rearm || settled) {
      next.returning = false;
      next.pursuitSeconds = 0;
    }
    if (rearm) {
      next.engaged = true;
    }
  } else if (
    (next.engaged || investigating || retreatActive(next)) &&
    (next.pursuitSeconds >= pursuit.maxSeconds ||
      (context.pursuit === "ends" && !observed) ||
      leashed ||
      next.lastSeenAge >= pursuit.unseenSeconds)
  ) {
    next.returning = true;
  }
  if (next.returning) {
    next.engaged = false;
    if (retreatActive(next)) {
      next.retreat = { ...next.retreat!, endedAt: next.age };
      next.fleeing = false;
    }
  }
  next.returnSeconds = next.returning ? returnSeconds : 0;
  if (next.returning || !(next.engaged || investigating || retreatActive(next))) {
    delete next.inCombat;
  } else {
    next.inCombat = begun;
  }
  // An escort without a live capital fights by hitAndRun.
  const acting =
    state.escortOf !== null && !escorted(context, state)
      ? { ...definition, behaviour: definition.escortFallback }
      : definition;
  const flown = manoeuvresOf(acting, state.archetype);
  if (!flown || !next.engaged || next.returning || next.fleeing) {
    delete next.manoeuvre;
  } else if (flown === RETALIATOR_MANOEUVRES) {
    next.manoeuvre = pressStage(state.id, next.age, reach, distance, next.manoeuvre);
  } else if (
    !next.manoeuvre ||
    (next.manoeuvre.kind === "attackRun" ? completedRetreat : next.age >= next.manoeuvre.until)
  ) {
    next.manoeuvre = drawManoeuvre(
      flown,
      closesForFrontGuns(ship),
      state.id,
      next.age,
      next.manoeuvre,
    );
    if (next.manoeuvre.kind === "reverse") {
      next.circleFlip = { at: next.age, side: circlingSide(state) === 1 ? -1 : 1 };
    }
  }
  const running = next.manoeuvre?.kind === "attackRun";
  // A boss's own move sets how it flies between its manoeuvres. One that ends its fight in the dark
  // is at once in the open again.
  let moving: ReturnType<typeof stepBossMove>["flight"] = null;
  if (!next.engaged || next.returning || next.fleeing || effects.disabled || !effects.thrust) {
    delete next.move;
  } else if (range) {
    const stepped = stepBossMove(
      {
        aim,
        bearing:
          tracking &&
          !hullOffScreen(context, state) &&
          distance <= (definition.preferredRange?.max ?? range.max),
        clear: context.placeClear !== false,
        distance,
        dt: context.dt,
        id: state.id,
        maxSpeed: definition.physics.maxSpeed,
        onScreen: tracking && !hullOffScreen(context, state),
        playerVelocity: context.playerVelocity,
        position: state.position,
        query: context.navigationQuery,
        range,
        thrust: effects.thrust,
        velocity: state.velocity,
        waves: state.wavesReleased ?? 0,
      },
      state.move,
    );
    moving = stepped.flight;
    if (stepped.move) {
      next.move = stepped.move;
    } else {
      delete next.move;
    }
  }
  /** An attack run flies as hitAndRun from a fresh attack until its retreat ends. */
  const tacticFrom =
    running && next.manoeuvre!.at === next.age
      ? { ...state, tactic: freshTactic(enemyIntegrity(state)) }
      : state;
  const flying = running ? { ...acting, behaviour: definition.escortFallback } : acting;
  next.tactic = completedRetreat
    ? freshTactic(enemyIntegrity(next))
    : nextTactic(
        flying,
        context,
        range,
        next,
        aim,
        distance,
        {
          x: state.velocity.x - context.playerVelocity.x,
          y: state.velocity.y - context.playerVelocity.y,
        },
        tacticFrom,
      );
  /** A retreat or a strafe loop past closest approach breaks off. */
  const breakingOff = retreatActive(next) || next.tactic.phase === "loop";
  // A ship fighting Ada keeps that fight through a brief loss of sight or range, so a rock's shadow
  // edge or its range's edge does not flip its course and nose each step (gameplay/ships.md "Keep
  // moving"). It still fires only while it sees her within range; breaking off ends the fight.
  if (!next.engaged || next.returning || next.fleeing || breakingOff) {
    delete next.foughtAt;
  } else if (fighting) {
    next.foughtAt = next.age;
  }
  const fresh =
    context.targetable &&
    next.lastSeen !== null &&
    next.foughtAt !== undefined &&
    next.age - next.foughtAt <= ENEMY_SIGHT_LOSS.graceSeconds;
  /**
   * The ship fights Ada: it sees her, knows where she is, or keeps its fight through a brief loss
   * of sight.
   */
  const seen = observed || knows || fresh;
  // Losing sight of her while it fights, it reverses its circling side, so its strafe carries it
  // back out of the shadow it entered rather than on into it.
  if (
    fresh &&
    !observed &&
    state.lastSeenAge === 0 &&
    (!state.circleFlip || next.age - state.circleFlip.at >= ENEMY_SIGHT_LOSS.sideSeconds)
  ) {
    next.circleFlip = { at: next.age, side: circlingSide(state) === 1 ? -1 : 1 };
  }
  // Each working engine gives an equal share of top speed; losing one slows the ship through
  // its own physics, while its maximum speed still bounds saved momentum.
  const fullSpeed = moving?.physics.maxSpeed ?? definition.physics.maxSpeed;
  const speed = moving?.speed ?? fullSpeed * effects.thrust;
  // An idle Mining Freighter picks its next rock when its dwell ends or its rock is gone or
  // moving; the runtime supplies the qualifying rocks for that step.
  if (
    mining(next) &&
    definition.navigation &&
    !next.engaged &&
    !next.returning &&
    context.miner?.candidates &&
    minerNeedsPick(ENEMY_KEEP_MOVING, context.miner.edge !== undefined, state)
  ) {
    next.miner = pickMinerRock(context, ENEMY_KEEP_MOVING, context.miner.candidates, next);
  }
  // Its dwell runs from its arrival on the edge, so travel to a rock never eats into it.
  const minerEdge = context.miner?.edge;
  if (
    next.miner?.rock &&
    minerEdge &&
    minerEdge.distance >
      MINER_ARRIVAL * (spacingRadius(context.routePosition, next) + ENEMY_KEEP_MOVING.edgeGap)
  ) {
    next.miner = { ...next.miner, arrived: next.age };
  }
  // A disabled heavy stops steering and coasts to rest.
  // Out of Ada's sight, a pursuing ship flies straight for her, around the zones it keeps out of.
  const closing =
    context.pursuit !== undefined &&
    context.summonTarget !== undefined &&
    !next.returning &&
    !next.fleeing &&
    hullOffScreen(context, state);
  let request = effects.disabled
    ? { x: 0, y: 0 }
    : summoned
      ? unit(worldDelta(context, state.position, context.summonTarget ?? target))
      : moving
        ? moving.request
        : closing
          ? unit(worldDelta(context, state.position, context.summonTarget!))
          : steering(flying, context, speed, seen, range, aim, distance, next);
  // A tracing miner turns with its own turnSeconds, so it holds the edge's curve.
  const tracing =
    mining(next) &&
    next.miner?.rock &&
    context.miner?.edge !== undefined &&
    !next.engaged &&
    !next.returning &&
    !next.fleeing;
  const navigating =
    definition.navigation &&
    !summoned &&
    !tracing &&
    (next.returning || (!next.fleeing && (!next.engaged || !seen)));
  const physics = moving
    ? moving.physics
    : navigating
      ? {
          ...definition.physics,
          turnSeconds: Math.max(definition.physics.turnSeconds, definition.navigation!.turnSeconds),
        }
      : definition.physics;
  const skill = definition.bossAim ? ENEMY_AIM.boss.aim : aimSkill(context.aim, state.id);
  const drift = aimDrift(state.id, state.age);
  const nextVolley = (hardpointId: string | null, cooldown: number): VolleyAim =>
    nextVolleyAim(context.aim, definition, hardpointId, cooldown, state);
  /**
   * An aimed weapon's wanted line from `origin` for `volley`: a Direct volley aims at a seen Ada,
   * a Lead or Trend one leads her by the ship's Aim from her velocity over its mode's window at
   * its shot's speed, and an Overshoot one goes past the Lead point; then it turns by the drift and
   * the volley's error. Null when the origin is on the target.
   */
  const lineOfFire = (origin: Point, profile: FireProfile, volley: VolleyAim): Point | null => {
    // A hitscan beam aims at Ada directly.
    const beam = profile.projectile === "beam";
    const velocity =
      !observed || beam || volley.mode === "direct"
        ? { x: 0, y: 0 }
        : volley.mode === "trend"
          ? context.playerTrend
          : context.playerVelocity;
    const point = leadPoint(
      origin,
      worldPoint(context, origin, target),
      velocity,
      profile.projectileSpeed,
      skill,
      {
        // Bosses and interceptors allow for their own velocity, which only a shared weapon's
        // traveling shot takes.
        ...((definition.bossAim || definition.ownMotionAim) &&
        observed &&
        !beam &&
        !enemyOnly(profile.weapon)
          ? { launch: next.velocity }
          : {}),
        ...(volley.mode === "overshoot" ? { overshoot: ENEMY_AIM.boss.overshoot } : {}),
      },
    );
    const line = unit(worldDelta(context, origin, point));
    if (!magnitude(line)) {
      return null;
    }
    return beam ? line : rotate(drift + volley.error, line);
  };
  const guns = definition.guns;
  /** A fixed forward hull weapon, which fires along the facing within its arc. */
  const forward = guns.kind === "turrets" ? null : guns;
  const second = definition.hardpoints.length ? undefined : definition.secondFire;
  /** A second forward beam about to recharge: the nose settles on Ada herself until it starts. */
  const beamDue =
    second?.projectile === "beam" &&
    (state.secondCooldown ?? 0) <= NOSE_BEAM.settleSeconds &&
    distance <= (second.reach ?? 0);
  /** The aim point for the nose: Ada for a beam that is due, else the hull weapon's next volley's. */
  const wantedNose = beamDue
    ? aim
    : (lineOfFire(state.position, definition.fire, nextVolley(null, state.primaryCooldown)) ?? aim);
  const pointed =
    definition.ownMotionAim && observed
      ? rotate(
          bearingTurn(
            physics.aimTurnSeconds,
            subtract(context.playerVelocity, state.velocity),
            delta,
          ),
          wantedNose,
        )
      : wantedNose;
  // A forward-gun ship fighting Ada keeps its nose on her aim point; its velocity still follows
  // the tactic, its requested speed capped by direction relative to the facing.
  const holdNose =
    forward !== null &&
    !summoned &&
    !effects.defeated &&
    !effects.disabled &&
    !next.returning &&
    !next.fleeing &&
    !breakingOff &&
    next.engaged &&
    // It turns its nose to Ada as it closes in, so it is on her once a weapon reaches her.
    (observed || fresh);
  if (holdNose) {
    if (magnitude(pointed)) {
      next.facing = turnToward(context.dt, physics.aimTurnSeconds, pointed, state.facing);
    }
    request = strafeLimited(forward, next.facing, request);
  }
  // A ship that can move keeps moving at least at the minimum share; one without navigation
  // (a platform), engines or weapons stays as its physics leaves it. A pressing retaliator stands.
  const standing = holdNose && next.manoeuvre?.kind === "stand";
  if (
    !standing &&
    definition.navigation &&
    fullSpeed > 0 &&
    !effects.defeated &&
    !effects.disabled &&
    !effects.movementStopped
  ) {
    request = keepMoving(state, request);
  }
  // Out of Ada's sight, a boss fighting her and its ships push through rocks: steering around them
  // there can keep them off her screen.
  const steers =
    !effects.disabled &&
    !effects.movementStopped &&
    !(context.pursuit !== undefined && hullOffScreen(context, state));
  if (steers && context.navigationHeld) {
    if (state.avoidTurn !== undefined && magnitude(request)) {
      request = scale(Math.min(1, magnitude(request)), rotate(state.avoidTurn, direction(request)));
    }
  } else {
    delete next.avoidTurn;
  }
  if (context.navigationQuery && steers && !context.navigationHeld) {
    const steered = steerAroundObstacles(
      physics,
      context.navigationQuery,
      context.dt,
      speed,
      state,
      request,
      summoned || context.pursuit !== undefined,
    );
    if (steered.turn) {
      next.avoidTurn = steered.turn;
    }
    request = steered.request;
    // A patroller with no clear course flips its patrol direction instead of stopping.
    if (
      steered.blocked &&
      navigating &&
      (!state.patrolFlip || next.age - state.patrolFlip.at >= FLIP_SECONDS)
    ) {
      next.patrolFlip = { at: next.age, side: patrolSide(state) === 1 ? -1 : 1 };
    }
    // A manoeuvre with no clear course ends early: the next step draws another.
    if (
      steered.blocked &&
      next.manoeuvre &&
      !running &&
      next.age - next.manoeuvre.at >= ENEMY_MANOEUVRES.blockedSeconds
    ) {
      next.manoeuvre = { ...next.manoeuvre, until: next.age };
    }
  }
  if (
    effects.defeated ||
    (next.returning &&
      !definition.navigation &&
      homeDistance <= ENEMY_STEERING.arrivalRadius &&
      !effects.movementStopped)
  ) {
    next.velocity = { x: 0, y: 0 };
    next.heading = null;
  } else {
    // A heavy that has lost every engine has no thrust: it coasts to rest from its momentum.
    const thrust = effects.movementStopped
      ? { direction: { x: 0, y: 0 }, speed: 0 }
      : { direction: request, speed: speed * Math.min(1, magnitude(request)) };
    // A pressing retaliator reverses straight through rest: a turning heading would swing it aside.
    const pressing =
      holdNose && magnitude(request) > 0 && pressPace(Infinity, 0, 0, next.manoeuvre) !== undefined;
    // A ship holding its nose on Ada slides from rest straight onto its request.
    const motion = stepShipMotion(
      physics,
      context.dt,
      holdNose ? { maxSpeed: fullSpeed } : { maxSpeed: fullSpeed, restHeading: state.facing },
      thrust,
      { heading: pressing ? direction(request) : state.heading, velocity: state.velocity },
    );
    next.velocity = motion.velocity;
    next.heading = motion.heading;
    // Otherwise the hull turns toward its velocity with the short shared hullTurnSeconds, so
    // collision slides do not snap it, and keeps its facing at rest. The heading starts
    // from the hull, so velocity and hull swing round together.
    // A heavy's Face manoeuvre turns its hull and front guns to Ada instead; its hull swings to and
    // from her at its aiming pace.
    const heavyFight = definition.behaviour.kind === "siege" && next.manoeuvre !== undefined;
    const faces =
      heavyFight &&
      (moving
        ? moving.faces === true
        : next.manoeuvre!.kind === "face" && seen && range !== undefined && distance <= range.max);
    const hullLine = faces ? aim : motion.velocity;
    if (!holdNose && magnitude(hullLine)) {
      next.facing = turnToward(
        context.dt,
        heavyFight ? physics.aimTurnSeconds : SHARED_SHIP_PHYSICS.hullTurnSeconds,
        hullLine,
        state.facing,
      );
    }
  }
  const velocitySize = magnitude(next.velocity);
  if (velocitySize > fullSpeed && velocitySize > 0) {
    next.velocity = {
      x: (next.velocity.x * fullSpeed) / velocitySize,
      y: (next.velocity.y * fullSpeed) / velocitySize,
    };
  }
  const fire: FireIntent[] = [];
  // An engaged ship fires on or off screen, each weapon while its reach covers Ada.
  const fireDelay = context.fireDelay ?? 0;
  const engagedFire =
    fireDelay < context.dt &&
    !summoned &&
    !effects.defeated &&
    !effects.disabled &&
    !next.returning &&
    !next.fleeing &&
    !breakingOff &&
    next.engaged &&
    // A boss holds its fire from the start of its fade out to the end of its fade in.
    !cloaked(next) &&
    next.move?.phase !== "fadeIn" &&
    // A pressing retaliator holds its fire while it backs off.
    next.manoeuvre?.kind !== "withdraw" &&
    observed;
  const hullRadius = (definition.sizeRatio * context.adaWidth) / 2;
  /**
   * Whether `profile`'s reach from `origin` covers Ada: a ring burst's from the hull's edge, and a
   * weapon without a fixed reach, the charged lance or a mine layer, within the fighting range.
   */
  const covers = (origin: Point, profile: FireProfile): boolean => {
    if (profile.reach === null) {
      return distance <= reach;
    }
    if (profile.weapon === "ringBurst") {
      return distance - hullRadius <= profile.reach;
    }
    return worldDistance(context, origin, context.player) <= profile.reach;
  };
  // A fixed forward weapon fires only while its aim point is inside the nose arc.
  const canFire =
    engagedFire && (forward === null || withinNoseArc(forward.arcRadians, next.facing, wantedNose));
  // A turret whose art defines muzzles fires from the drawn barrel tip of the hull's drawn
  // heading and the top's drawn aim frame, cycling barrels by volley; the shot still flies along
  // the continuous aim. An interceptor has flush ports on its drawn hull instead.
  const art = muzzleArtForDefinition(definition) ?? MUZZLE_ART[state.archetype];
  const layout = muzzleLayout(definition, art);
  /**
   * Each weapon hardpoint, its muzzle on the hull as it faced at the start of the step (a fixed
   * front gun's drawn shot origin), and whether it may fire: once its reach covers Ada, a turret
   * only while she is in its arc, and a fixed front weapon only while its aim point is in the nose
   * arc, the hull never turning to it. `ready` leaves the turret's arc out: its clock runs on.
   */
  const mounts = definition.hardpoints.flatMap((part) => {
    if (part.kind !== "weapon") {
      return [];
    }
    const offset =
      (part.fixed ? fixedMuzzleOffset(art, part.id, state.facing) : undefined) ??
      hardpointOffset(definition, context.adaWidth, state.facing, part);
    const origin = { x: state.position.x + offset.x, y: state.position.y + offset.y };
    const cooldown = state.hardpoints.find((value) => value.id === part.id)?.cooldown ?? 0;
    const line = part.fixed ? lineOfFire(origin, part.fire, nextVolley(part.id, cooldown)) : null;
    const ready =
      (part.fixed
        ? engagedFire &&
          line !== null &&
          withinNoseArc(ENEMY_FORWARD_GUNS.arcRadians, next.facing, line)
        : canFire) && covers(origin, part.fire);
    const inArc = inTurretArc(part.arc, next.facing, aim);
    return [{ armed: ready && inArc, inArc, origin, part, ready }];
  });
  const primaryCovers = engagedFire && covers(state.position, definition.fire);
  const primaryArmed = canFire && primaryCovers;
  const secondCovers = second !== undefined && engagedFire && covers(state.position, second);
  const secondArmed =
    canFire &&
    secondCovers &&
    (second.projectile !== "beam" || withinNoseArc(NOSE_BEAM.arcRadians, next.facing, aim));
  const { primaryCooldown } = state;
  let secondCooldown = state.secondCooldown ?? 0;
  // Phases start at the first step any gun of a ship with several may fire.
  if (
    !state.firePhasesInitialized &&
    (mounts.some(({ ready }) => ready) || (second && (primaryArmed || secondArmed)))
  ) {
    // A legacy active clock or burst resumes as saved rather than receiving a second phase.
    const resumed =
      primaryCooldown > 0 ||
      secondCooldown > 0 ||
      state.hardpoints.some((part) => part.cooldown > 0 || (part.burst ?? 0) > 0);
    if (!resumed) {
      const phases = firePhases(definition);
      if (second) {
        secondCooldown = secondGunPhase(definition.fire, second);
      }
      for (const { part } of mounts) {
        const value = next.hardpoints.find((value) => value.id === part.id);
        if (value) {
          value.cooldown = phases.get(part.id)! * firingInterval(part.fire);
        }
      }
    }
    next.firePhasesInitialized = true;
  }
  // A lone hull gun recovers whether or not it can fire; several guns' clocks pause together.
  const pausing =
    definition.hardpoints.length > 0 || (second !== undefined && next.firePhasesInitialized);
  /** Turrets track their line of fire independently of the hull, turning with aimTurnSeconds. */
  const track = (
    origin: Point,
    current: Point | null,
    profile: FireProfile,
    volley: VolleyAim,
  ): Point | null => {
    const wanted = lineOfFire(origin, profile, volley);
    if (!wanted) {
      return current;
    }
    return current ? turnToward(context.dt, physics.aimTurnSeconds, wanted, current) : wanted;
  };
  /** A turret whose arc Ada is outside waits at the edge nearest her. */
  const wait = (arc: TurretArc, current: Point | null): Point => {
    const wanted = waitingAim(arc, next.facing, aim, current);
    return current ? turnToward(context.dt, physics.aimTurnSeconds, wanted, current) : wanted;
  };
  let volleys = 0;
  // A hull weapon with a `port` fires from that flush port's drawn muzzle.
  const spawn = (
    origin: Point,
    turret: string | null,
    weapon: FireProfile["weapon"],
    muzzleAim: Point,
    volley: number,
    port?: string,
  ) => {
    const offset =
      (port === undefined ? undefined : fixedMuzzleOffset(art, port, state.facing)) ??
      (turret === null ? hullPortOffset(definition, weapon, state) : undefined) ??
      muzzleOffset(layout, turret, state.facing, muzzleAim, volley);
    return offset ? { x: state.position.x + offset.x, y: state.position.y + offset.y } : origin;
  };
  /**
   * Fires each volley due this step while `armed` and returns the next cooldown and burst
   * position. A burst's bolts follow `gap` apart and its next burst starts `interval` after its
   * first. While `running`, an unarmed weapon's clock goes on and skips its volleys.
   */
  const cycle = (
    armed: boolean,
    profile: FireProfile,
    origin: Point,
    muzzleAim: Point,
    hardpointId: string | null,
    cooldown: number,
    burst = 0,
    port?: string,
    running = armed,
  ): { burst: number; cooldown: number } => {
    const interval = firingInterval(profile);
    const count = Math.max(1, profile.burst?.count ?? 1);
    const gap = clamp(0, interval / count, profile.burst?.gap ?? 0);
    if (!running) {
      return pausing
        ? { burst, cooldown }
        : { burst: 0, cooldown: Math.max(0, cooldown - context.dt) };
    }
    let delay = Math.max(fireDelay, cooldown);
    let bolt = Math.min(burst, count - 1);
    while (delay < context.dt) {
      const volley = Math.floor((state.age + delay) / interval) * count + bolt;
      const from = spawn(origin, hardpointId, profile.weapon, muzzleAim, volley, port);
      if (armed) {
        if (bolt === 0) {
          volleys++;
        }
        const shot = {
          damageRatio: fireDamageRatio(profile),
          delay,
          hardpointId,
          level: profile.level,
          projectile: profile.projectile,
          reach: profile.reach,
          speed: profile.projectileSpeed,
          volley,
          weapon: profile.weapon,
        };
        if (profile.weapon === "ringBurst") {
          // Bolts outward from the hull's edge, evenly around it, whatever the aim.
          const radius = (definition.sizeRatio * context.adaWidth) / 2;
          for (let index = 0; index < RING_BOLTS; index++) {
            const turn = (index / RING_BOLTS) * Math.PI * 2;
            const aim = { x: Math.cos(turn), y: Math.sin(turn) };
            const origin = {
              x: state.position.x + aim.x * radius,
              y: state.position.y + aim.y * radius,
            };
            fire.push({ ...shot, aim, origin });
          }
        } else {
          for (const [index, degrees] of profile.angles.entries()) {
            fire.push({
              ...shot,
              aim: fanHeading(muzzleAim, degrees),
              delay: delay + (profile.pelletDelays?.[index] ?? 0),
              origin: { ...from },
            });
          }
        }
      }
      bolt++;
      if (bolt < count) {
        delay += gap;
      } else {
        delay += interval - gap * (count - 1);
        bolt = 0;
      }
    }
    return { burst: bolt, cooldown: delay - context.dt };
  };
  // A fixed forward hull weapon aims along the facing; hardpoint weapons are turrets unless fixed.
  next.aim = forward
    ? { ...next.facing }
    : track(state.position, state.aim, definition.fire, nextVolley(null, state.primaryCooldown));
  const hullAim = next.aim ?? { x: 0, y: 0 };
  // Two hull guns share one clock, which runs while Ada is in reach of either. A gun due before
  // its nose is on her holds that clock, so the two keep their spacing and never catch up together.
  const due = (cooldown: number): boolean => Math.max(fireDelay, cooldown) < context.dt;
  const waiting =
    second !== undefined &&
    ((primaryCovers && !primaryArmed && due(primaryCooldown)) ||
      (secondCovers && !secondArmed && due(secondCooldown)));
  const hullClockRuns =
    second !== undefined &&
    next.firePhasesInitialized === true &&
    !waiting &&
    (primaryCovers || secondCovers);
  const primaryFires = primaryArmed && (!waiting || due(primaryCooldown));
  next.primaryCooldown = definition.hardpoints.length
    ? 0
    : cycle(
        primaryFires,
        definition.fire,
        state.position,
        hullAim,
        null,
        primaryCooldown,
        0,
        undefined,
        primaryFires || hullClockRuns,
      ).cooldown;
  if (second) {
    const secondFires = secondArmed && (!waiting || due(secondCooldown));
    next.secondCooldown = cycle(
      secondFires,
      second,
      state.position,
      hullAim,
      null,
      secondCooldown,
      0,
      definition.secondPort,
      secondFires || hullClockRuns,
    ).cooldown;
  }
  /**
   * Whether any gun with this interval may fire, or could but for its arc. Such guns share a clock
   * that runs while one of them can, so they stay evenly apart and one outside its arc skips its
   * turns.
   */
  const clockRuns = (interval: number): boolean => {
    for (const { part, ready } of mounts) {
      if (ready && firingInterval(part.fire) === interval) {
        return true;
      }
    }
    return false;
  };
  for (const { armed, inArc, origin, part } of mounts) {
    const value = next.hardpoints.find((entry) => entry.id === part.id);
    if (value) {
      // A fixed front weapon aims along the facing.
      value.aim = part.fixed
        ? { ...next.facing }
        : part.arc && !inArc
          ? wait(part.arc, value.aim)
          : track(origin, value.aim, part.fire, nextVolley(part.id, value.cooldown));
      const fired = cycle(
        armed,
        part.fire,
        origin,
        value.aim ?? { x: 0, y: 0 },
        part.id,
        value.cooldown,
        value.burst,
        undefined,
        armed || clockRuns(firingInterval(part.fire)),
      );
      value.cooldown = fired.cooldown;
      if (part.fire.burst) {
        value.burst = fired.burst;
      }
    }
  }
  if (fire.length) {
    next.inCombat = true;
  }
  if (next.tactic.phase === "attack") {
    next.tactic = { ...next.tactic, volleys: next.tactic.volleys + volleys };
  }
  return { aim: hullAim, effects, fire, state: next, velocity: next.velocity };
}

export interface BallisticDebris {
  id: string;
  position: Point;
  velocity: Point;
}

/** Debris has no perception, steering, targeting or firing state. */
export function stepDebris(dt: number, debris: BallisticDebris): BallisticDebris {
  if (!isPositive(dt)) {
    return debris;
  }
  return {
    ...debris,
    position: {
      x: debris.position.x + debris.velocity.x * dt,
      y: debris.position.y + debris.velocity.y * dt,
    },
    velocity: { ...debris.velocity },
  };
}
