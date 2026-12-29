import { WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { magnitude, toScreen } from "../lib/index.ts";

/** The charting line's dashes, in screen px along its path (gameplay/rules.md "Charting line"). */
const CHARTING_DASH = { off: 8, on: 12 } as const;

/**
 * World units from Ada within which the line can be on screen: the widest view's corner on the
 * isometric plane, and a dash past the edge.
 */
const REACH = Math.hypot(WIDEST_VIEW.width / 2, WIDEST_VIEW.height) / Math.SQRT2 + 40;

const TURN = 2 * Math.PI;
const ARCS = 8192;
const onCircle = (angle: number): Vec => ({
  x: CHARTING_RADIUS * Math.cos(angle),
  y: CHARTING_RADIUS * Math.sin(angle),
});

/** The projected circle's length on screen up to each of ARCS equal angles, the whole one last. */
const LENGTHS = (() => {
  const lengths = new Float64Array(ARCS + 1);
  for (let arc = 1; arc <= ARCS; arc++) {
    const from = toScreen(onCircle(((arc - 1) / ARCS) * TURN));
    const to = toScreen(onCircle((arc / ARCS) * TURN));
    lengths[arc] = lengths[arc - 1]! + magnitude({ x: to.x - from.x, y: to.y - from.y });
  }
  return lengths;
})();
const TOTAL = LENGTHS[ARCS]!;

/** A whole number of dashes, so the last gap meets the first dash. */
export const CHARTING_DASH_COUNT = Math.round(TOTAL / (CHARTING_DASH.on + CHARTING_DASH.off));
const PERIOD = TOTAL / CHARTING_DASH_COUNT;
const DASH = (PERIOD * CHARTING_DASH.on) / (CHARTING_DASH.on + CHARTING_DASH.off);

/** The screen length up to an angle from 0 to a whole turn. */
function lengthAt(angle: number): number {
  const at = (angle / TURN) * ARCS;
  const arc = Math.min(ARCS - 1, Math.floor(at));
  return LENGTHS[arc]! + (LENGTHS[arc + 1]! - LENGTHS[arc]!) * (at - arc);
}

/** The point of the circle at a screen length from 0 to the whole one. */
function pointAt(length: number): Vec {
  let low = 0;
  let high = ARCS;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (LENGTHS[middle]! <= length) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const part = (length - LENGTHS[low]!) / (LENGTHS[high]! - LENGTHS[low]!);
  return onCircle(((low + part) / ARCS) * TURN);
}

/**
 * The charting circle's dashes that may be on screen around Ada, each as its two world ends; none
 * away from the circle. Each keeps its place as she moves.
 */
export function chartingDashesNear({ x, y }: Vec): (readonly [Vec, Vec])[] {
  const distance = Math.hypot(x, y);
  if (Math.abs(distance - CHARTING_RADIUS) > REACH) {
    return [];
  }
  const halfArc = Math.acos(
    (distance ** 2 + CHARTING_RADIUS ** 2 - REACH ** 2) / (2 * distance * CHARTING_RADIUS),
  );
  // Angles from 0 to a whole turn; the end may pass it, by one turn at most.
  const from = (Math.atan2(y, x) - halfArc + TURN) % TURN;
  const to = from + 2 * halfArc;
  const end = to <= TURN ? lengthAt(to) : TOTAL + lengthAt(to - TURN);
  const dashes: (readonly [Vec, Vec])[] = [];
  for (let index = Math.floor(lengthAt(from) / PERIOD); index * PERIOD <= end; index++) {
    const start = (index % CHARTING_DASH_COUNT) * PERIOD;
    dashes.push([pointAt(start), pointAt(start + DASH)]);
  }
  return dashes;
}
