// Thread the needle's clock and best time (gameplay/quests.md "Ring course clock").
import { NEEDLE_COURSE_COPY } from "../data/needleCopy.ts";
import { heldActivity } from "./activities.ts";
import { fill } from "./shop.ts";
import type { GalaxyProgress, GameState } from "./types.ts";

/** The ring course clock's times, in tenths of a second. */
export interface CourseClock {
  readonly best?: number;
  readonly time: number;
}

/** A course time as shown: seconds with one decimal. */
export function courseTimeText(tenths: number): string {
  return (tenths / 10).toFixed(1);
}

/** The best time's line in Quest Details and Elder Loom's offer, once there is one. */
export function courseBestLine({ courseBest }: Pick<GalaxyProgress, "courseBest">) {
  return courseBest === undefined
    ? undefined
    : fill(NEEDLE_COURSE_COPY.bestTime, { time: courseTimeText(courseBest) });
}

// Summed steps can land just short of a tenth.
const wholeTenths = (seconds: number): number => Math.floor(seconds * 10 + 1e-6);

/**
 * The held run's clock, at zero until its first ring. Null without a run, or on one saved past its
 * first ring before runs were timed.
 */
export function courseClock(state: Pick<GameState, "progress" | "tasks">): CourseClock | null {
  const thread = heldActivity(4, state);
  if (thread?.id !== "threadNeedle" || (thread.seconds === undefined && thread.lit !== 0)) {
    return null;
  }
  const best = state.progress[4].courseBest;
  return { ...(best === undefined ? {} : { best }), time: wholeTenths(thread.seconds ?? 0) };
}

/** Astra's line for a finished run, keeping its time if it is the best; undefined when untimed. */
export function finishCourseTime(
  progress: Pick<GalaxyProgress, "courseBest">,
  seconds: number | undefined,
): string | undefined {
  if (seconds === undefined) {
    return undefined;
  }
  const tenths = wholeTenths(seconds);
  const best = progress.courseBest;
  if (best !== undefined && tenths >= best) {
    return fill(NEEDLE_COURSE_COPY.finishOther, {
      best: courseTimeText(best),
      time: courseTimeText(tenths),
    });
  }
  progress.courseBest = tenths;
  return fill(best === undefined ? NEEDLE_COURSE_COPY.finishFirst : NEEDLE_COURSE_COPY.finishBest, {
    time: courseTimeText(tenths),
  });
}
