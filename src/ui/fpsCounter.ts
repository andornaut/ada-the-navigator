import { mountFpsReadout } from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";

import { FPS_READOUT } from "../data/layout.ts";
import { UNLISTED_COLOURS } from "./layout/core/index.ts";

/** Readout refreshes, in ms; the frame rate itself is the game loop's. */
const REFRESH_MS = 500;

/** The readout's text while the game loop sleeps on an idle screen. */
export const FPS_IDLE_TEXT = "Idle";

/**
 * The Game Kit FPS readout, which the Kit places at the screen's bottom right, 8 CSS px in from
 * the safe-area edges, above every layer. Settings shows it using its device preference. `fps`
 * reads the game loop's measured frame rate, only while the loop runs.
 */
export function createFpsCounter(fps: () => number, document: Document) {
  return mountFpsReadout(
    {
      format: (rounded) => `${rounded} FPS`,
      idleText: FPS_IDLE_TEXT,
      intervalMs: REFRESH_MS,
      sample: fps,
      theme: {
        fontFamily: FPS_READOUT.fontFamily,
        label: FPS_READOUT.label,
        panel: UNLISTED_COLOURS.fpsPanel,
        text: UNLISTED_COLOURS.pageText,
      },
    },
    document,
  );
}
