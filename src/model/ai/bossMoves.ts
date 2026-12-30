import { clamp, clamp01 } from "@andornaut/game-kit/runtime/numbers";

import {
  BOSS_MOVE_PHYSICS,
  BOSS_MOVES,
  type BossMoveKind,
  bossMoveOf,
} from "../../data/bossMoves.ts";
import type { Point } from "../../data/enemyCatalog.ts";
import { ENEMY_KEEP_MOVING } from "../../data/enemyNavigation.ts";
import type { PreferredRange } from "../../data/ranges.ts";
import { SHIP_PHYSICS, type ShipPhysics } from "../../data/shipPhysics.ts";
import { magnitude, rotate } from "../../lib/index.ts";
import { direction as unit } from "../shipPhysics.ts";
import { seeded } from "./course.ts";
import type { NavigationQuery } from "./navigationQuery.ts";

/**
 * The stages of a move (gameplay/ships.md "Boss flight patterns"), from the wait for its interval
 * to the recovery after it. Going dark flies its middle stages in place of `go`.
 */
export const BOSS_MOVE_PHASES = [
  "wait",
  "setUp",
  "warn",
  "go",
  "fadeOut",
  "dark",
  "shimmer",
  "fadeIn",
  "recover",
] as const;
type BossMovePhase = (typeof BOSS_MOVE_PHASES)[number];

export interface BossMoveState {
  /** The seeded draws made in this fight, which seed the next. */
  draws: number;
  kind: BossMoveKind;
  /** Seconds left in the phase: a `go` or `dark` at its end stops at the next chance. */
  left: number;
  phase: BossMovePhase;
  /** The locked course of a charge or a mine line, a unit vector. */
  line?: Point;
  /** What is left to fly: world units along a line, or radians round Ada. */
  run?: number;
  /** The second leg of a current pass. */
  second?: true;
  /** Seconds spent in the phase. */
  spent: number;
  /** The side it flies round Ada on. */
  side?: -1 | 1;
}

/** A boss that has gone dark: nothing hits it, touches it or marks it. */
export function cloaked(enemy: { move?: BossMoveState } | undefined): boolean {
  const phase = enemy?.move?.phase;
  return phase === "fadeOut" || phase === "dark" || phase === "shimmer";
}

/** Whether a boss is in the middle of a move, which a wave launch waits for. */
export function inBossMove(enemy: { move?: BossMoveState }): boolean {
  return enemy.move !== undefined && enemy.move.phase !== "wait";
}

/** What a boss reads of the fight for its move. */
export interface BossMoveInput {
  /** The unit line from the boss to Ada, and the distance along it. */
  readonly aim: Point;
  /** Whether Ada is within its preferred range, on her screen: the move interval runs only then. */
  readonly bearing: boolean;
  /** Whether nothing solid, Ada included, is on the boss's place. */
  readonly clear: boolean;
  readonly distance: number;
  readonly dt: number;
  readonly id: string;
  /** The boss's top speed by its engines, and the share of it that they still give. */
  readonly maxSpeed: number;
  readonly onScreen: boolean;
  readonly playerVelocity: Point;
  readonly position: Point;
  readonly query: NavigationQuery | undefined;
  readonly range: PreferredRange;
  readonly thrust: number;
  readonly velocity: Point;
  readonly waves: number;
}

/** How a boss flies this step for its move; null leaves it to its manoeuvres. */
interface BossMoveFlight {
  /** It turns its hull to Ada rather than along its course. */
  readonly faces?: true;
  readonly physics: ShipPhysics;
  /** The course, a unit vector or a share of `speed`. */
  readonly request: Point;
  readonly speed: number;
}

const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
/** The side of the ship's line to Ada that `velocity` passes her on. */
const across = (aim: Point, velocity: Point): number => aim.x * velocity.y - aim.y * velocity.x;

/** World units between the points a course is checked at. */
const CHECK_STEP = 40;

/** How far along a line from `position` is clear of rocks, up to `length`. */
function clearLength(
  query: NavigationQuery,
  speed: number,
  length: number,
  line: Point,
  position: Point,
): number {
  for (let along = CHECK_STEP; along <= length; along += CHECK_STEP) {
    const at = { x: position.x + line.x * along, y: position.y + line.y * along };
    if (query({ position: at, time: along / speed }).gap < 0) {
      return along - CHECK_STEP;
    }
  }
  return length;
}

/** Whether an arc of `turn` radians round Ada on `side` is clear of rocks. */
function arcClear(
  input: BossMoveInput,
  query: NavigationQuery,
  speed: number,
  radius: number,
  turn: number,
  side: number,
): boolean {
  const { aim, distance, position } = input;
  const ada = { x: position.x + aim.x * distance, y: position.y + aim.y * distance };
  const steps = Math.ceil((turn * radius) / CHECK_STEP);
  for (let step = 1; step <= steps; step++) {
    const angle = (turn * step) / steps;
    const out = rotate(-side * angle, { x: -aim.x, y: -aim.y });
    const at = { x: ada.x + out.x * radius, y: ada.y + out.y * radius };
    if (query({ position: at, time: (angle * radius) / speed }).gap < 0) {
      return false;
    }
  }
  return true;
}

/** The radius a boss flies round Ada at: its distance, inside its preferred range. */
const orbit = ({ distance, range }: BossMoveInput): number => {
  const margin = (range.max - range.min) / 5;
  return clamp(range.min + margin, Math.max(range.min + margin, range.max - margin), distance);
};

/** The course round Ada on `side` at `radius`, corrected toward it. */
function round(aim: Point, distance: number, radius: number, side: number): Point {
  const out = clamp(-0.8, 0.8, (radius - distance) / 60);
  return unit({ x: -aim.y * side - aim.x * out, y: aim.x * side - aim.y * out });
}

/**
 * The mine line's course at `speed`: across Ada's course, ahead of her, as near to her as keeps
 * the preferred minimum from her while both fly on.
 */
function minesCourse(
  { aim, distance, playerVelocity, range }: BossMoveInput,
  side: number,
  speed: number,
): Point {
  const ahead = Math.sign(Math.round(across(aim, playerVelocity))) || side;
  const seconds = BOSS_MOVES.mineLine.length / speed;
  let course = aim;
  for (let turn = 0; turn <= Math.PI / 2; turn += Math.PI / 36) {
    course = rotate(ahead * turn, aim);
    const closing = {
      x: playerVelocity.x - course.x * speed,
      y: playerVelocity.y - course.y * speed,
    };
    const time = clamp(
      0,
      seconds,
      (-distance * dot(aim, closing)) / Math.max(1, dot(closing, closing)),
    );
    const nearest = Math.hypot(
      aim.x * distance + closing.x * time,
      aim.y * distance + closing.y * time,
    );
    if (nearest >= range.min * 1.3) {
      break;
    }
  }
  return course;
}

/**
 * One step of a boss's move: its next state, and how it flies when the move sets that. A boss with
 * no move, such as the flagship before its first wave, holds none.
 */
export function stepBossMove(
  input: BossMoveInput,
  held: BossMoveState | undefined,
): { flight: BossMoveFlight | null; move: BossMoveState | undefined } {
  const kind = bossMoveOf(input.id, input.waves);
  if (!kind && !(held && inBossMove({ move: held }))) {
    return { flight: null, move: undefined };
  }
  const { aim, distance, dt, maxSpeed, query, range, thrust, velocity } = input;
  /** Speeds follow the engine level, as the boss's own top speed does. */
  const engines = maxSpeed / SHIP_PHYSICS.capital.maxSpeed;
  const draw = (state: BossMoveState, least: number, most: number): number =>
    least + seeded(`${input.id}:move`, state.draws++) * (most - least);
  const wait = (state: BossMoveState): BossMoveState => {
    const next: BossMoveState = {
      draws: state.draws,
      kind: kind ?? state.kind,
      left: 0,
      phase: "wait",
      spent: 0,
    };
    next.left = draw(next, ...BOSS_MOVES.interval);
    return next;
  };
  const move: BossMoveState = held
    ? { ...held }
    : wait({ draws: 1, kind: kind!, left: 0, phase: "wait", spent: 0 });
  const enter = (phase: BossMovePhase, left: number): void => {
    move.phase = phase;
    move.spent = 0;
    move.left = left;
  };
  const physicsAt = (speed: number): ShipPhysics => ({
    ...SHIP_PHYSICS.capital,
    ...BOSS_MOVE_PHYSICS,
    maxSpeed: Math.max(maxSpeed, speed),
  });
  const flown = (speed: number, request: Point): BossMoveFlight => {
    const scaled = speed * engines * thrust;
    return { physics: physicsAt(scaled), request, speed: scaled };
  };
  /** Almost still: the minimum speed, on its present course or toward `to`. */
  const slow = (faces?: true, to?: Point): BossMoveFlight => {
    const course = to ?? (magnitude(velocity) ? unit(velocity) : { x: -aim.y, y: aim.x });
    return {
      ...(faces ? { faces } : {}),
      physics: physicsAt(magnitude(velocity)),
      request: {
        x: course.x * ENEMY_KEEP_MOVING.minimumShare,
        y: course.y * ENEMY_KEEP_MOVING.minimumShare,
      },
      speed: maxSpeed * thrust,
    };
  };
  const recover = (): { flight: BossMoveFlight; move: BossMoveState } => {
    enter("recover", BOSS_MOVES.recoverySeconds);
    return { flight: slow(), move };
  };
  const skip = (): { flight: null; move: BossMoveState } => ({ flight: null, move: wait(move) });
  /** The radians round Ada that this step swept. */
  const swept = (): number =>
    (Math.max(0, across(aim, velocity) * (move.side ?? 1)) * dt) / Math.max(1, distance);
  /** How far the straight course of a charge or a mine line is clear. */
  const straight = (of: "charge" | "mineLine", line: Point): number => {
    const { length, speed } = BOSS_MOVES[of];
    return query ? clearLength(query, speed * engines, length, line, input.position) : length;
  };
  /** Picks the side of an arc that rocks leave clear, its present one first. */
  const pickArc = (speed: number, turn: number): boolean => {
    const sides = across(aim, velocity) >= 0 ? ([1, -1] as const) : ([-1, 1] as const);
    const side = sides.find((each) =>
      arcClear(input, query!, speed * engines, orbit(input), turn, each),
    );
    move.run = turn;
    if (side) {
      move.side = side;
    }
    return side !== undefined;
  };

  move.spent += dt;
  move.left = Math.max(0, move.left - (move.phase === "wait" ? 0 : dt));
  switch (move.phase) {
    case "wait": {
      if (input.bearing) {
        move.left = Math.max(0, move.left - dt);
      }
      // A course is judged on a step that reads the rocks.
      if (move.left > 0 || !query || !input.onScreen) {
        return { flight: null, move };
      }
      move.kind = kind!;
      const open =
        kind === "aimAndDash"
          ? pickArc(BOSS_MOVES.dash.speed, BOSS_MOVES.dash.turn)
          : kind === "goDark"
            ? pickArc(BOSS_MOVES.goDark.speed, draw(move, ...BOSS_MOVES.goDark.turn))
            : kind === "charge"
              ? straight("charge", aim) > distance + BOSS_MOVES.charge.past
              : true;
      if (!open) {
        move.left = BOSS_MOVES.retrySeconds;
        return { flight: null, move };
      }
      if (kind === "aimAndDash") {
        enter("setUp", BOSS_MOVES.setUpSeconds);
      } else {
        enter("warn", BOSS_MOVES.warningSeconds);
      }
      return { flight: null, move };
    }
    case "setUp": {
      const edge = range.max - (range.max - range.min) / 5;
      if (move.left > 0 && distance < edge) {
        return { flight: flown(maxSpeed / engines, { x: -aim.x, y: -aim.y }), move };
      }
      enter("warn", BOSS_MOVES.warningSeconds);
      return { flight: slow(true), move };
    }
    case "warn": {
      if (move.left > 0) {
        // A charge sets off along its nose.
        return {
          flight:
            move.kind === "charge"
              ? slow(true, aim)
              : move.kind === "aimAndDash"
                ? slow(true)
                : null,
          move,
        };
      }
      if (move.kind === "goDark") {
        enter("fadeOut", BOSS_MOVES.fadeSeconds);
        return { flight: slow(), move };
      }
      move.side ??= across(aim, velocity) >= 0 ? 1 : -1;
      if (move.kind === "charge" || move.kind === "mineLine") {
        const { length, speed } = BOSS_MOVES[move.kind];
        move.line = move.kind === "charge" ? aim : minesCourse(input, move.side, speed * engines);
        // A rock on the line ends it short; a charge still passes through Ada's position.
        move.run = straight(move.kind, move.line);
        if (move.run < (move.kind === "charge" ? distance + BOSS_MOVES.charge.past : length / 2)) {
          return skip();
        }
        enter("go", (1.5 * length) / (speed * engines * Math.max(0.1, thrust)));
        if (move.kind === "charge") {
          return { flight: flown(speed, move.line), move };
        }
      } else {
        enter("go", 4);
      }
      return { flight: null, move };
    }
    case "go":
      break;
    case "fadeOut":
      if (move.left <= 0) {
        enter("dark", 0);
      }
      return { flight: slow(), move };
    case "dark": {
      move.run = Math.max(0, (move.run ?? 0) - swept());
      if (move.run <= 0 && input.clear && input.onScreen) {
        enter("shimmer", BOSS_MOVES.shimmerSeconds);
        return { flight: slow(), move };
      }
      return {
        flight: flown(BOSS_MOVES.goDark.speed, round(aim, distance, orbit(input), move.side ?? 1)),
        move,
      };
    }
    case "shimmer":
      // It shows itself only where nothing stands on its place.
      if (move.left <= 0 && input.clear && input.onScreen) {
        enter("fadeIn", BOSS_MOVES.fadeSeconds);
      } else if (!input.clear || !input.onScreen) {
        return {
          flight: flown(maxSpeed / engines, round(aim, distance, orbit(input), move.side ?? 1)),
          move,
        };
      }
      return { flight: slow(), move };
    case "fadeIn":
      return move.left <= 0 ? recover() : { flight: slow(), move };
    case "recover":
      return move.left <= 0 ? skip() : { flight: slow(), move };
  }

  switch (move.kind) {
    case "charge":
    case "mineLine": {
      move.run = Math.max(0, (move.run ?? 0) - dot(velocity, move.line!) * dt);
      return move.run <= 0 || move.left <= 0
        ? recover()
        : { flight: flown(BOSS_MOVES[move.kind].speed, move.line!), move };
    }
    case "aimAndDash": {
      move.run = Math.max(0, (move.run ?? 0) - swept());
      return move.run <= 0 || move.left <= 0
        ? recover()
        : {
            flight: flown(
              BOSS_MOVES.dash.speed,
              round(aim, distance, orbit(input), move.side ?? 1),
            ),
            move,
          };
    }
    case "currentPass": {
      const side = move.side ?? 1;
      const near = range.min * 1.3;
      const receding = dot(velocity, aim) < 0;
      if (move.left <= 0 || (receding && distance >= orbit({ ...input, distance: Infinity }))) {
        if (move.second) {
          return recover();
        }
        // It loops back past her other side.
        move.second = true;
        move.side = side === 1 ? -1 : 1;
        enter("go", 4);
        return { flight: flown(BOSS_MOVES.currentPass.speed, aim), move };
      }
      // The course aims beside her, bends round her at its nearest and then carries straight on.
      const bend = clamp01((near * 1.6 - distance) / (near * 0.6));
      const beside = unit({
        x: aim.x * distance - aim.y * near * side,
        y: aim.y * distance + aim.x * near * side,
      });
      const onward = receding ? unit(velocity) : beside;
      const course = unit({
        x: onward.x - aim.x * bend,
        y: onward.y - aim.y * bend,
      });
      return {
        flight: flown(BOSS_MOVES.currentPass.speed, magnitude(course) ? course : onward),
        move,
      };
    }
    default:
      return recover();
  }
}
