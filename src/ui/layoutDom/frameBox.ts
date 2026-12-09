import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { type FrameAxes, frameBox } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

// Boxes in the page frame's own axes come from game-kit's frameBox, which undoes the frame's turn.
// This helper only offsets its boxes from a host.

/** element's frame box (game-kit frameBox) from host's frame top-left corner, in CSS px. */
export function frameBoxIn(axes: FrameAxes, host: Element, element: Element): Rect {
  const origin = frameBox(axes, host);
  const box = frameBox(axes, element);
  return { ...box, x: box.x - origin.x, y: box.y - origin.y };
}
