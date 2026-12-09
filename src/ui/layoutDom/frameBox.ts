import type { Point, Rect } from "@andornaut/game-kit/runtime/rect";
import type { FrameTurn } from "@andornaut/game-kit/runtime/view/pagePoint";
import {
  type FrameAxes,
  frameBox,
  readFrameTurn,
} from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

// Boxes in the page frame's own axes come from game-kit's frameBox, which undoes the frame's turn.
// These helpers only offset its boxes from a host and place the device pixel grid along its axes.

/** element's frame box (game-kit frameBox) from host's frame top-left corner, in CSS px. */
export function frameBoxIn(axes: FrameAxes, host: Element, element: Element): Rect {
  const origin = frameBox(axes, host);
  const box = frameBox(axes, element);
  return { ...box, x: box.x - origin.x, y: box.y - origin.y };
}

/**
 * The device pixel grid along host's frame axes, for host's page box: a frame offset v CSS px from
 * host's top-left corner lies on a device pixel edge where origin + v * devicePixelRatio is whole,
 * on each axis. An axis the turn runs against the page's counts from the opposite page edge,
 * negated, which keeps the grid and its direction.
 */
export function frameDeviceOrigin(turn: FrameTurn, host: Rect, devicePixelRatio: number): Point {
  const along = (edge: number) => edge * devicePixelRatio;
  if (turn === 90) {
    return { x: along(host.y), y: -along(host.x + host.width) };
  }
  if (turn === -90) {
    return { x: -along(host.y + host.height), y: along(host.x) };
  }
  return { x: along(host.x), y: along(host.y) };
}

/**
 * The CSS px grid origin of element's frame axes: a frame offset v from element's top-left corner
 * lies on a device pixel edge where (origin + v) * devicePixelRatio is whole (frameDeviceOrigin at
 * a ratio of 1), on each axis.
 */
export function frameGridOrigin(element: Element): Point {
  return frameDeviceOrigin(
    readFrameTurn(element.ownerDocument),
    element.getBoundingClientRect(),
    1,
  );
}
