import type { Point } from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { SHARED_SHIP_PHYSICS, type ShipPhysics } from "../../data/shipPhysics.ts";
import { direction, type ShipMotion, stepShipMotion, turnToward } from "../shipPhysics.ts";
import { magnitude, rotate } from "./course.ts";
import type { EnemyState } from "./enemyAi.ts";
import type { NavigationPose, NavigationQuery } from "./navigationQuery.ts";
import { navigationHorizon } from "./prediction.ts";

/** A predicted pose with the motion that carries it to the next sample. */
interface Sample extends NavigationPose {
  readonly motion: ShipMotion;
}

/** Predict the existing turn/acceleration/braking response before choosing an obstacle detour. */
export function avoidObstacles(
  physics: ShipPhysics,
  query: NavigationQuery,
  stepSeconds: number,
  speed: number,
  state: EnemyState,
  request: Point,
): Point {
  return steerAroundObstacles(physics, query, stepSeconds, speed, state, request).request;
}

/**
 * The obstacle-steered request, whether no course was clear (then the ship reverses its request
 * instead of stopping, gameplay/ships.md "Keep moving") and the side of the detour it took, if any.
 * A side taken within ENEMY_AVOIDANCE.sideHoldSeconds is tried at both berths before the other
 * side; else each berth takes the smallest detour, the ship's seeded side first.
 */
export function steerAroundObstacles(
  physics: ShipPhysics,
  query: NavigationQuery,
  stepSeconds: number,
  speed: number,
  state: EnemyState,
  request: Point,
): { blocked: boolean; request: Point; side?: -1 | 1 } {
  const share = Math.min(1, magnitude(request));
  if (!share || !speed) {
    return { blocked: false, request };
  }
  const horizon = navigationHorizon(physics);
  const pose = { facing: state.facing, position: state.position, time: 0 };
  if (!query.clear(pose, ENEMY_AVOIDANCE.passageClearance)) {
    const escape = query.escape(pose, ENEMY_AVOIDANCE.passageClearance);
    if (escape) {
      return { blocked: false, request: { x: escape.x * share, y: escape.y * share } };
    }
  }
  const desired = direction(request);
  // The prediction integrates the course at the runtime step, as the ship will fly it, up to
  // ENEMY_AVOIDANCE.integrationSteps steps; it checks the exact next runtime step first.
  const firstStep = Math.min(horizon, stepSeconds);
  const rest = horizon - firstStep;
  const integrationStep = Math.max(firstStep, rest / ENEMY_AVOIDANCE.integrationSteps);
  const samples = ENEMY_AVOIDANCE.predictionSamples;
  const safe = (course: Point, clearance: number): boolean => {
    const path: Sample[] = [
      {
        facing: { ...state.facing },
        motion: { heading: state.heading, velocity: { ...state.velocity } },
        position: { ...state.position },
        time: 0,
      },
    ];
    // Distance flown to each pose, for the sweep bound between checked poses.
    const flown = [0];
    for (let time = 0; time < horizon;) {
      const dt = time ? Math.min(integrationStep, horizon - time) : firstStep;
      if (dt <= 0) {
        break;
      }
      const from = path[path.length - 1]!;
      const motion = stepShipMotion(
        physics,
        dt,
        { maxSpeed: physics.maxSpeed, restHeading: from.facing },
        { direction: course, speed: speed * share },
        from.motion,
      );
      time += dt;
      const step = { x: motion.velocity.x * dt, y: motion.velocity.y * dt };
      path.push({
        facing: magnitude(motion.velocity)
          ? turnToward(dt, SHARED_SHIP_PHYSICS.hullTurnSeconds, motion.velocity, from.facing)
          : from.facing,
        motion,
        position: { x: from.position.x + step.x, y: from.position.y + step.y },
        time,
      });
      flown.push(flown[flown.length - 1]! + magnitude(step));
    }
    // Clearance is monotonic, so each pose remembers the widest margin it kept and the narrowest
    // it lost, and is not queried again for an answer they already give.
    const keptAt: number[] = [];
    const lostAt: number[] = [];
    const clear = (index: number, margin: number): boolean => {
      if (margin <= (keptAt[index] ?? -1)) {
        return true;
      }
      if (margin >= (lostAt[index] ?? Infinity)) {
        return false;
      }
      const result = query.clear(path[index]!, margin);
      if (result) {
        keptAt[index] = margin;
      } else {
        lostAt[index] = margin;
      }
      return result;
    };
    // Whether every pose from `from` to `to` keeps the berth. A pose between two checked poses is
    // on the path between them with one end's drawn heading, so it lies within the path's length,
    // plus the fastest obstacle's travel, of that end; a span whose ends keep that much more than
    // the berth keeps it throughout. Near the berth, every integrated pose in it is checked.
    const kept = (from: number, to: number): boolean => {
      const sweep =
        flown[to]! - flown[from]! + query.obstacleSpeed * (path[to]!.time - path[from]!.time);
      if (
        to - from > 1 &&
        sweep > ENEMY_AVOIDANCE.sweepResolution &&
        clear(from, clearance + sweep) &&
        clear(to, clearance + sweep)
      ) {
        return true;
      }
      for (let index = from + 1; index <= to; index++) {
        if (!clear(index, clearance)) {
          return false;
        }
      }
      return true;
    };
    // A ship already inside the berth must leave it without contact, then keep it.
    let cleared = clear(0, clearance);
    const last = path.length - 1;
    const checkpoints = [0, Math.min(1, last)];
    for (let sample = 1; sample < samples; sample++) {
      checkpoints.push(Math.max(1, Math.round((last * sample) / (samples - 1))));
    }
    for (let index = 1; index < checkpoints.length; index++) {
      const [from, to] = [checkpoints[index - 1]!, checkpoints[index]!];
      if (to <= from) {
        continue;
      }
      if (cleared) {
        if (!kept(from, to)) {
          return false;
        }
      } else {
        // Each pose meets moving obstacles at the same elapsed time, so relative motion counts.
        if (!clear(to, 0)) {
          return false;
        }
        cleared = clear(to, clearance);
      }
    }
    return cleared;
  };
  const held =
    state.avoidSide && state.age - state.avoidSide.at <= ENEMY_AVOIDANCE.sideHoldSeconds
      ? state.avoidSide.side
      : undefined;
  const side: -1 | 1 = held ?? (Math.cos(state.phase) >= 0 ? 1 : -1);
  const other: -1 | 1 = side === 1 ? -1 : 1;
  // Prefer the wide travel berth; a constrained passage retains its own non-contact clearance.
  const berths = [ENEMY_AVOIDANCE.clearance, ENEMY_AVOIDANCE.passageClearance];
  // A local detour must still make forward progress toward the existing navigation request.
  const steps: number[] = [];
  for (let step = 1; step < ENEMY_AVOIDANCE.steeringDirections / 4; step++) {
    steps.push(step);
  }
  const straight = (clearance: number) => ({ clearance, sign: undefined, step: 0 });
  const turns = (signs: readonly (-1 | 1)[], clearance: number) =>
    steps.flatMap((step) => signs.map((sign) => ({ clearance, sign, step })));
  // Each berth tries the request, then the smallest detour, the seeded side first. A held side is
  // tried at both berths before the other side.
  const courses = held
    ? [
        ...berths.flatMap((clearance) => [straight(clearance), ...turns([side], clearance)]),
        ...berths.flatMap((clearance) => turns([other], clearance)),
      ]
    : berths.flatMap((clearance) => [straight(clearance), ...turns([side, other], clearance)]);
  for (const { clearance, sign, step } of courses) {
    const course = sign
      ? rotate(desired, ((step * Math.PI * 2) / ENEMY_AVOIDANCE.steeringDirections) * sign)
      : desired;
    if (safe(course, clearance)) {
      const steered = { x: course.x * share, y: course.y * share };
      return sign
        ? { blocked: false, request: steered, side: sign }
        : { blocked: false, request: steered };
    }
  }
  // With no clear course the ship reverses rather than waiting for a request that never changes
  // while it stands still.
  return { blocked: true, request: { x: 0 - desired.x * share, y: 0 - desired.y * share } };
}
