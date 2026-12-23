import { VIEW_SCALE_EVENT } from "../layout/core/index.ts";

let epoch = 0;
let listening = false;

/**
 * A count that rises whenever the game area's place or scale on the page may have changed: a
 * window resize or a view-scale change, which an inset change also sends. A layout measurement
 * taken at one count holds until the next. Without a window to report changes, every call rises.
 */
export function viewEpoch(): number {
  if (typeof globalThis.addEventListener !== "function") {
    return ++epoch;
  }
  if (!listening) {
    listening = true;
    const advance = () => {
      epoch++;
    };
    globalThis.addEventListener("resize", advance);
    globalThis.addEventListener(VIEW_SCALE_EVENT, advance);
  }
  return epoch;
}
