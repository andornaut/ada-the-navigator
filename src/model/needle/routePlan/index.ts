import type { Vec } from "../../../data/types.ts";
import { rotate } from "../../../lib/index.ts";
import { type WorldContext, worldPoint } from "../../world/index.ts";
import { inNeedleChannel, needleChainCourses, type NeedleLayout } from "../geometry.ts";

/** How many times as far from the Eye's exit as the authored site Crossbow may stand. */
const SITE_REACHES = [1, 1.5, 2, 3, 4, 6, 8];
/** The headings from the Eye's exit, in degrees from the authored site's. */
const SITE_TURNS = [0, 30, -30, 60, -60];

/**
 * Sites for Crossbow beyond the Eye's exit, the authored one first and then farther out, whose
 * formation, `reach` round it, stays out of every course.
 */
export function needleCadenceSites(
  world: WorldContext,
  courses: NeedleLayout,
  reach: number,
): readonly Vec[] {
  const { activity, eye } = courses;
  const exit = eye.path.at(-1)!;
  const authored = { x: eye.guardSite.x - exit.x, y: eye.guardSite.y - exit.y };
  const channels = [...needleChainCourses(courses), activity];
  return SITE_REACHES.flatMap((scale) =>
    SITE_TURNS.map((degrees) => {
      const offset = rotate((degrees * Math.PI) / 180, authored);
      return { x: exit.x + offset.x * scale, y: exit.y + offset.y * scale };
    }),
  ).filter((site) =>
    channels.every(
      (course) =>
        !inNeedleChannel({ radius: reach }, course, worldPoint(world, course.path[0]!, site)),
    ),
  );
}
