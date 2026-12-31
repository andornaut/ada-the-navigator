/**
 * One flight step of Ada's Thread the Needle run (gameplay/rules.md): the rings she passes since
 * the previous step light in order, a pass that is too fast misses, and a miss or an out-of-order
 * ring ends a clean run. The run's clock counts flight time from the first ring to the last
 * (gameplay/quests.md "Ring course clock").
 */
import { ECONOMY } from "../../data/economy.ts";
import { NEEDLE_COURSE_COPY } from "../../data/needleCopy.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { heldActivity } from "../activities.ts";
import { needleCourses, stepNeedleCourse } from "../needle/index.ts";
import { finishCourseTime } from "../ringCourseClock.ts";
import type { FlightState, GameState } from "../types.ts";
import { shipTuning } from "../upgrades.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";

/** What one step of a Thread the Needle run did. */
interface NeedleThreadStep {
  /** Whether the run is still clean. */
  readonly cleanRun: boolean;
  /** Whether the step lit the course's last ring. */
  readonly finished: boolean;
  /** Astra's line on the step that finishes a clean or timed run. */
  readonly finishLine?: string;
  /** Whether Ada passed a ring too fast to light it. */
  readonly missed: boolean;
}

/**
 * Steps the held Thread the Needle run from Ada's previous position to her current one, lighting
 * rings on the run and adding the step's `dt` seconds to its clock as it goes; null while Ada holds
 * no run or the course is not laid out.
 */
export function stepNeedleThread(
  content: GameContent,
  state: GameState,
  previousPosition: Vec,
  f: FlightState,
  dt: number,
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
  if (thread.seconds !== undefined) {
    thread.seconds += dt;
  } else if (thread.lit === 0 && attempt.lit > 0) {
    thread.seconds = 0;
  }
  thread.lit = attempt.lit;
  if (thread.cleanRun && (attempt.missed || attempt.outOfOrder)) {
    thread.cleanRun = false;
  }
  const cleanRun = thread.cleanRun === true;
  const finished = thread.lit === layout.activity.gates.length;
  const finishLine = finished
    ? [
        cleanRun ? NEEDLE_COURSE_COPY.cleanRunFinish : undefined,
        finishCourseTime(state.progress[4], thread.seconds),
      ]
        .filter((line) => line !== undefined)
        .join(" ")
    : "";
  return {
    cleanRun,
    finished,
    ...(finishLine ? { finishLine } : {}),
    missed: attempt.missed,
  };
}
