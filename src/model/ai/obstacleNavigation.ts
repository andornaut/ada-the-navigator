import type { Point } from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import type { ShipPhysics } from "../../data/shipPhysics.ts";
import { magnitude, rotate } from "../../lib/index.ts";
import { direction, stepShipMotion } from "../shipPhysics.ts";
import type { EnemyState } from "./enemyAi.ts";
import type { NavigationQuery } from "./navigationQuery.ts";
import { navigationHorizon } from "./prediction.ts";

/** The signed turn in radians from one course to another. */
function turnBetween(from: Point, to: Point): number {
  return Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
}

/**
 * The obstacle-steered request, its turn in radians from the request when it is not the request's
 * own course, and whether no course was clear.
 *
 * Each course is flown ahead as the ship will fly it, the request first, then the smallest detour,
 * the ship's seeded side before the other. The ship takes the first that keeps ENEMY_AVOIDANCE.rockBuffer from every
 * rock, or that regains it without touching a rock's circle. Where none does the buffer yields, and
 * it takes the course that leaves the widest gap. Where every course meets a circle, a ship inside
 * a buffer flies straight away from that rock. Any other reverses its request instead of stopping
 * (gameplay/ships.md "Keep moving"), or, `chasing` Ada, keeps its heading, or its request once that
 * turns away from it.
 */
export function steerAroundObstacles(
  physics: ShipPhysics,
  query: NavigationQuery,
  stepSeconds: number,
  speed: number,
  state: EnemyState,
  request: Point,
  chasing = false,
): { blocked: boolean; request: Point; turn?: number } {
  const share = Math.min(1, magnitude(request));
  if (!share || !speed) {
    return { blocked: false, request };
  }
  const { integrationSteps, rockBuffer, steeringDirections } = ENEMY_AVOIDANCE;
  const desired = direction(request);
  const along = (course: Point): Point => ({ x: course.x * share, y: course.y * share });
  const horizon = navigationHorizon(physics);
  const start = query({ position: state.position, time: 0 });
  /** The narrowest gap along a course, and whether the course keeps or regains the buffer. */
  const fly = (course: Point): { free: boolean; narrowest: number } => {
    let { position } = state;
    let motion = { heading: state.heading, velocity: state.velocity };
    let kept = start.gap >= rockBuffer;
    let lost = false;
    let narrowest = Infinity;
    // The first step is the ship's next one.
    const first = Math.min(horizon, stepSeconds);
    const rest = Math.max(first, (horizon - first) / integrationSteps);
    for (let time = 0; time < horizon;) {
      const next = Math.min(horizon, time + (time ? rest : first));
      const dt = next - time;
      motion = stepShipMotion(
        physics,
        dt,
        { maxSpeed: physics.maxSpeed, restHeading: state.facing },
        { direction: course, speed: speed * share },
        motion,
      );
      const { velocity } = motion;
      position = { x: position.x + velocity.x * dt, y: position.y + velocity.y * dt };
      time = next;
      const { gap } = query({ position, time });
      narrowest = Math.min(narrowest, gap);
      lost ||= kept && gap < rockBuffer;
      kept ||= gap >= rockBuffer;
    }
    return { free: kept && !lost && narrowest >= 0, narrowest };
  };
  const side = Math.cos(state.phase) >= 0 ? 1 : -1;
  // The widest detour, a quarter turn, skirts a circle straight ahead.
  const turns = [0];
  for (let step = 1; step <= steeringDirections / 4; step++) {
    const turn = (side * step * Math.PI * 2) / steeringDirections;
    turns.push(turn, -turn);
  }
  let widest = 0;
  let chosen: number | undefined;
  for (const turn of turns) {
    const { free, narrowest } = fly(rotate(turn, desired));
    if (free) {
      chosen = turn;
      break;
    }
    if (narrowest > widest) {
      widest = narrowest;
      chosen = turn;
    }
  }
  if (chosen === 0) {
    return { blocked: false, request };
  }
  if (chosen !== undefined) {
    return {
      blocked: false,
      request: along(rotate(chosen, desired)),
      turn: chosen,
    };
  }
  if (start.gap < rockBuffer) {
    return { blocked: false, request: along(start.away), turn: turnBetween(desired, start.away) };
  }
  if (chasing) {
    const { heading } = state;
    const ahead = heading && heading.x * desired.x + heading.y * desired.y > 0 ? heading : desired;
    return { blocked: true, request: along(ahead), turn: turnBetween(desired, ahead) };
  }
  return { blocked: true, request: along({ x: 0 - desired.x, y: 0 - desired.y }), turn: Math.PI };
}
