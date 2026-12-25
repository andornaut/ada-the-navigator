import type { Point } from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { SHARED_SHIP_PHYSICS, type ShipPhysics } from "../../data/shipPhysics.ts";
import { magnitude, rotate } from "../../lib/index.ts";
import { direction, type ShipMotion, stepShipMotion, turnToward } from "../shipPhysics.ts";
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
 * The obstacle-steered request, its turn in radians from the request when it is not the request's
 * own course, whether no course was clear and the side of the detour it took, if any. With no clear
 * course the ship reverses its request instead of stopping (gameplay/ships.md "Keep moving"); one
 * `chasing` Ada keeps its heading, or its request once that turns away from it.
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
  chasing = false,
): { blocked: boolean; request: Point; side?: -1 | 1; turn?: number } {
  const share = Math.min(1, magnitude(request));
  if (!share || !speed) {
    return { blocked: false, request };
  }
  const horizon = navigationHorizon(physics);
  const pose = { facing: state.facing, position: state.position, time: 0 };
  if (!query.clear(pose, ENEMY_AVOIDANCE.passageClearance)) {
    const escape = query.escape(pose, ENEMY_AVOIDANCE.passageClearance);
    if (escape) {
      return {
        blocked: false,
        request: { x: escape.x * share, y: escape.y * share },
        turn: Math.atan2(
          request.x * escape.y - request.y * escape.x,
          request.x * escape.x + request.y * escape.y,
        ),
      };
    }
  }
  const desired = direction(request);
  // The prediction integrates each course at the runtime step, as the ship will fly it, in at most
  // ENEMY_AVOIDANCE.integrationSteps steps; it checks the exact next runtime step first.
  const firstStep = Math.min(horizon, stepSeconds);
  const integrationStep = Math.max(
    firstStep,
    (horizon - firstStep) / ENEMY_AVOIDANCE.integrationSteps,
  );
  const times = [0];
  for (
    let time = firstStep;
    time > times.at(-1)!;
    time = Math.min(horizon, time + integrationStep)
  ) {
    times.push(time);
  }
  const last = times.length - 1;
  const samples = ENEMY_AVOIDANCE.predictionSamples;
  const checkpoints = [Math.min(1, last)];
  for (let sample = 1; sample < samples; sample++) {
    const index = Math.max(1, Math.round((last * sample) / (samples - 1)));
    if (index > checkpoints.at(-1)!) {
      checkpoints.push(index);
    }
  }
  /** A course's poses, integrated as far as a check has needed, and what each pose kept. */
  interface Course {
    readonly direction: Point;
    readonly flown: number[];
    readonly keptAt: number[];
    readonly lostAt: number[];
    readonly path: Sample[];
  }
  const start: Sample = {
    facing: { ...state.facing },
    motion: { heading: state.heading, velocity: { ...state.velocity } },
    position: { ...state.position },
    time: 0,
  };
  // Each course is integrated once for both berths.
  const integrated = new Map<number, Course>();
  const courseOf = (key: number, heading: Point): Course => {
    let course = integrated.get(key);
    if (!course) {
      course = { direction: heading, flown: [0], keptAt: [], lostAt: [], path: [start] };
      integrated.set(key, course);
    }
    return course;
  };
  const poseOf = (course: Course, index: number): Sample => {
    const { flown, path } = course;
    while (path.length <= index) {
      const from = path.at(-1)!;
      const dt = times[path.length]! - from.time;
      const motion = stepShipMotion(
        physics,
        dt,
        { maxSpeed: physics.maxSpeed, restHeading: from.facing },
        { direction: course.direction, speed: speed * share },
        from.motion,
      );
      const step = { x: motion.velocity.x * dt, y: motion.velocity.y * dt };
      path.push({
        facing: magnitude(motion.velocity)
          ? turnToward(dt, SHARED_SHIP_PHYSICS.hullTurnSeconds, motion.velocity, from.facing)
          : from.facing,
        motion,
        position: { x: from.position.x + step.x, y: from.position.y + step.y },
        time: times[path.length]!,
      });
      flown.push(flown.at(-1)! + magnitude(step));
    }
    return path[index]!;
  };
  // Clearance is monotonic, so each pose remembers the widest margin it kept and the narrowest
  // it lost, and is not queried again for an answer they already give. Each pose meets moving
  // obstacles at the same elapsed time, so relative motion counts.
  const clear = (course: Course, index: number, margin: number): boolean => {
    if (margin <= (course.keptAt[index] ?? -1)) {
      return true;
    }
    if (margin >= (course.lostAt[index] ?? Infinity)) {
      return false;
    }
    const result = query.clear(poseOf(course, index), margin);
    if (result) {
      course.keptAt[index] = margin;
    } else {
      course.lostAt[index] = margin;
    }
    return result;
  };
  const points = [0, ...checkpoints];
  const safe = (course: Course, clearance: number): boolean => {
    // How far the hull can move relative to the obstacles between poses `from` and `to`. A pose
    // between two checked poses is on the path between them with one end's drawn heading, so it
    // lies within that distance of that end.
    const sweep = (from: number, to: number): number => {
      poseOf(course, to);
      return (
        course.flown[to]! -
        course.flown[from]! +
        query.obstacleSpeed * (course.path[to]!.time - course.path[from]!.time)
      );
    };
    // A span longer than one step and the sweep resolution needs its ends to keep the sweep too.
    const wide = (from: number, to: number): number => {
      if (to - from <= 1) {
        return 0;
      }
      const distance = sweep(from, to);
      return distance > ENEMY_AVOIDANCE.sweepResolution ? distance : 0;
    };
    // A ship already inside the berth must leave it without contact, then keep it. Each checkpoint
    // is checked once at the berth plus the wider sweep of its two spans; only one that loses that
    // margin is checked at the berth alone, so a course that loses the berth fails at its first
    // lost checkpoint.
    let keptFrom = clear(course, 0, clearance) ? 0 : undefined;
    for (let index = 1; index < points.length; index++) {
      const at = points[index]!;
      if (keptFrom === undefined) {
        if (!clear(course, at, 0)) {
          return false;
        }
        if (clear(course, at, clearance)) {
          keptFrom = at;
        }
        continue;
      }
      const next = points[index + 1];
      const margin = Math.max(
        wide(points[index - 1]!, at),
        next === undefined ? 0 : wide(at, next),
      );
      if (!(margin && clear(course, at, clearance + margin)) && !clear(course, at, clearance)) {
        return false;
      }
    }
    if (keptFrom === undefined) {
      return false;
    }
    // A span keeps the berth throughout when both its ends keep it plus its sweep; near the berth,
    // every integrated pose in it is checked.
    for (let index = 1; index < points.length; index++) {
      const [from, to] = [points[index - 1]!, points[index]!];
      const margin = from < keptFrom ? 0 : wide(from, to);
      if (
        !margin ||
        (clear(course, from, clearance + margin) && clear(course, to, clearance + margin))
      ) {
        continue;
      }
      for (let pose = from + 1; pose < to; pose++) {
        if (!clear(course, pose, clearance)) {
          return false;
        }
      }
    }
    return true;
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
    const turn = ((step * Math.PI * 2) / ENEMY_AVOIDANCE.steeringDirections) * (sign ?? 0);
    const course = courseOf(sign ? sign * step : 0, sign ? rotate(turn, desired) : desired);
    if (safe(course, clearance)) {
      const steered = { x: course.direction.x * share, y: course.direction.y * share };
      return sign
        ? { blocked: false, request: steered, side: sign, turn }
        : { blocked: false, request: steered };
    }
  }
  if (chasing) {
    const { heading } = state;
    const ahead = heading && heading.x * desired.x + heading.y * desired.y > 0 ? heading : desired;
    return {
      blocked: true,
      request: { x: ahead.x * share, y: ahead.y * share },
      turn: Math.atan2(
        desired.x * ahead.y - desired.y * ahead.x,
        desired.x * ahead.x + desired.y * ahead.y,
      ),
    };
  }
  // With no clear course the ship reverses rather than waiting for a request that never changes
  // while it stands still.
  return {
    blocked: true,
    request: { x: 0 - desired.x * share, y: 0 - desired.y * share },
    turn: Math.PI,
  };
}
