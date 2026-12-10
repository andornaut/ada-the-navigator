import { centredAt, type EdgeBox, type Size } from "@andornaut/game-kit/runtime/rect";

import {
  type ControlState,
  MOVE_STICK_GEOMETRY,
  type StickSide,
  stickVector,
} from "../input/index.ts";
import type { ControlVisibility } from "./deviceSettings.ts";
import { stickRestCentres } from "./layout/index.ts";
import {
  MOVE_KNOB_REACH,
  type Point,
  TOUCH_CHROME_FRAME,
  TOUCH_KNOB_FRAME,
  TOUCH_RING_OUTER_RADIUS,
  type TouchChromePose,
} from "./touchChrome.ts";

interface StickLayout extends Size {
  // The safe-area insets in logical px.
  readonly insets: EdgeBox;
  readonly visibility: ControlVisibility;
  readonly visible: boolean;
}

// Where one joystick's ring and knob are drawn: each part's top-left, in whole game pixels,
// and the tag it shows.
export interface StickView {
  readonly knob: Point;
  readonly knobPose: TouchChromePose;
  // The move stick's line runs from its origin toward the pointer while it is off the origin,
  // at most MOVE_STICK_GEOMETRY.reach long.
  // The aim stick has none.
  readonly line?: { readonly from: Point; readonly to: Point };
  readonly ring: Point;
  readonly ringPose: TouchChromePose;
}

// Drawing order, bottom to top: the speed line lies over the ring and under the knob.
export const STICK_DEPTHS = { knob: 10002, line: 10001, ring: 10000 } as const;

// The move ring lights its left or right marker only while the move direction is within 67.5
// degrees of that side: the unit direction's x is at least sin(22.5 degrees) that way.
export const MARKER_THRESHOLD = Math.sin(Math.PI / 8);

// The ring and knob frames, odd-sized, each drawn with its centre pixel on its centre.
const RING_SIZE = { height: TOUCH_CHROME_FRAME, width: TOUCH_CHROME_FRAME };
const KNOB_SIZE = { height: TOUCH_KNOB_FRAME, width: TOUCH_KNOB_FRAME };

const rounded = (point: Point): Point => ({ x: Math.round(point.x), y: Math.round(point.y) });

// The move line's end: the pointer, or the point MOVE_STICK_GEOMETRY.reach from the origin toward
// it when the pointer is farther.
function lineEnd(origin: Point, thumb: Point): Point {
  const dx = thumb.x - origin.x;
  const dy = thumb.y - origin.y;
  const length = Math.hypot(dx, dy);
  const reach = MOVE_STICK_GEOMETRY.reach;
  if (length <= reach) {
    return thumb;
  }
  return { x: origin.x + (dx * reach) / length, y: origin.y + (dy * reach) / length };
}

// The joysticks as drawn: a side is absent while hidden by its setting or while controls do not
// show. A held stick's ring centres on where its drag began; at rest it sits at its rest centre.
// The move knob moves in proportion to the sampled deflection, at most MOVE_KNOB_REACH pixels,
// so full strength puts its centre on the outer ring. The aim knob centres inside its input
// deadzone and reaches the outer ring at any active aim strength.
export function stickViews(
  layout: StickLayout,
  state: ControlState,
): Partial<Record<StickSide, StickView>> {
  const views: Partial<Record<StickSide, StickView>> = {};
  if (!layout.visible) {
    return views;
  }
  const rest = stickRestCentres(layout, layout.insets);
  for (const side of ["move", "aim"] as const) {
    if (!layout.visibility[side]) {
      continue;
    }
    const stick = state.stick(side);
    const centre = rounded(stick?.origin ?? rest[side]);
    let knob: Point;
    let ringPose: TouchChromePose = "rest";
    if (side === "move") {
      const sampled = stickVector(MOVE_STICK_GEOMETRY, {
        x: stick ? stick.position.x - stick.origin.x : 0,
        y: stick ? stick.position.y - stick.origin.y : 0,
      });
      // Strength controls the radius; direction follows the actual logical pointer.
      const dx = stick ? stick.position.x - stick.origin.x : 0;
      const dy = stick ? stick.position.y - stick.origin.y : 0;
      const distance = Math.hypot(dx, dy);
      const strength = Math.hypot(sampled.x, sampled.y);
      const reach = distance ? (strength * MOVE_KNOB_REACH) / distance : 0;
      knob = {
        x: centre.x + Math.round(dx * reach),
        y: centre.y + Math.round(dy * reach),
      };
      const across = strength ? sampled.x / strength : 0;
      ringPose =
        across <= -MARKER_THRESHOLD
          ? "held-left"
          : across >= MARKER_THRESHOLD
            ? "held-right"
            : "rest";
    } else {
      const sampled = state.stickSample("aim");
      const strength = Math.hypot(sampled.x, sampled.y);
      knob = strength
        ? {
            x: centre.x + Math.round((sampled.x / strength) * TOUCH_RING_OUTER_RADIUS),
            y: centre.y + Math.round((sampled.y / strength) * TOUCH_RING_OUTER_RADIUS),
          }
        : centre;
    }
    // The move line follows the pointer's direction and stops at the move reach, so a line
    // that stops growing shows full speed.
    const thumb = side === "move" ? stick?.position : undefined;
    views[side] = {
      knob: centredAt(KNOB_SIZE, knob),
      knobPose: stick ? "held" : "rest",
      ...(stick && thumb && (thumb.x !== stick.origin.x || thumb.y !== stick.origin.y)
        ? { line: { from: stick.origin, to: lineEnd(stick.origin, thumb) } }
        : {}),
      ring: centredAt(RING_SIZE, centre),
      ringPose,
    };
  }
  return views;
}
