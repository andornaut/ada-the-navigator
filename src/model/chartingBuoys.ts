import { WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";

/**
 * Marker buoys round the whole charting circle, evenly spaced about 250 world units apart, so two
 * or three are in view wherever Ada crosses it (gameplay/rules.md "Charting circle buoys").
 */
export const CHARTING_BUOY_COUNT = 628;

/**
 * World units from Ada within which a buoy can be on screen: the widest view's corner on the
 * isometric plane, and a buoy's height past the edge.
 */
const REACH = Math.hypot(WIDEST_VIEW.width / 2, WIDEST_VIEW.height) / Math.SQRT2 + 40;

/** The buoys that may be on screen around Ada, derived from her angle; none away from the circle. */
export function chartingBuoysNear({ x, y }: Vec): Vec[] {
  const distance = Math.hypot(x, y);
  if (Math.abs(distance - CHARTING_RADIUS) > REACH) {
    return [];
  }
  const spacing = (2 * Math.PI) / CHARTING_BUOY_COUNT;
  const halfArc = Math.acos(
    (distance ** 2 + CHARTING_RADIUS ** 2 - REACH ** 2) / (2 * distance * CHARTING_RADIUS),
  );
  const angle = Math.atan2(y, x);
  const buoys: Vec[] = [];
  const last = Math.floor((angle + halfArc) / spacing);
  for (let index = Math.ceil((angle - halfArc) / spacing); index <= last; index++) {
    // One angle per buoy on either side of the half turn, so none shifts there.
    const at = ((index + CHARTING_BUOY_COUNT) % CHARTING_BUOY_COUNT) * spacing;
    buoys.push({ x: CHARTING_RADIUS * Math.cos(at), y: CHARTING_RADIUS * Math.sin(at) });
  }
  return buoys;
}
