/**
 * One flight step of Ada's Thread the Needle run (gameplay/rules.md): the rings she passes since
 * the previous step light in order, a pass that is too fast misses, and a miss or an out-of-order
 * ring ends a clean run.
 */
import { ECONOMY } from "../../data/economy.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { heldActivity } from "../activities.ts";
import { needleCourses, stepNeedleCourse } from "../needle/index.ts";
import type { FlightState, GameState } from "../types.ts";
import { shipTuning } from "../upgrades.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";

/** What one step of a Thread the Needle run did. */
export interface NeedleThreadStep {
  /** Whether the run is still clean. */
  readonly cleanRun: boolean;
  /** Whether the step lit the course's last ring. */
  readonly finished: boolean;
  /** Whether Ada passed a ring too fast to light it. */
  readonly missed: boolean;
  readonly noSpeedRejection: boolean;
}

/**
 * Steps the held Thread the Needle run from Ada's previous position to her current one, lighting
 * rings on the run as it goes; null while Ada holds no run or the course is not laid out.
 */
export function stepNeedleThread(
  content: GameContent,
  state: GameState,
  previousPosition: Vec,
  f: FlightState,
): NeedleThreadStep | null {
  const thread = heldActivity(f.galaxy, state);
  const layout = needleCourses(f);
  if (thread?.id !== "threadNeedle" || !layout) {
    return null;
  }
  const world = flightWorldContext(f);
  const from = worldPoint(world, layout.activity.path[0]!, previousPosition);
  const attempt = stepNeedleCourse(
    {
      checkOrder: thread.cleanRun === true,
      from,
      to: worldPoint(world, from, f.player),
      topSpeed: shipTuning(ECONOMY, content, f.levels).physics.maxSpeed,
      velocity: f.velocity,
    },
    layout.activity,
    thread.lit!,
  );
  thread.lit = attempt.lit;
  if (attempt.missed) {
    thread.noSpeedRejection = false;
  } else if (thread.noSpeedRejection === undefined && thread.cleanRun === true) {
    // A legacy run still eligible for its old clean bonus has no speed rejection.
    thread.noSpeedRejection = true;
  }
  if (thread.cleanRun && (attempt.missed || attempt.outOfOrder)) {
    thread.cleanRun = false;
  }
  return {
    cleanRun: thread.cleanRun === true,
    finished: thread.lit === layout.activity.gates.length,
    missed: attempt.missed,
    noSpeedRejection: thread.noSpeedRejection === true,
  };
}
