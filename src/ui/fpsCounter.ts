import { mountFpsReadout } from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";

import { FPS_READOUT } from "../data/layout.ts";
import { UNLISTED_COLOURS } from "./layout/core/index.ts";

/** Readout refreshes, in ms; the frame rate itself is the game loop's. */
const REFRESH_MS = 500;

/** The readout's text while the game loop sleeps on an idle screen. */
export const FPS_IDLE_TEXT = "Idle";

/** The game loop's state, as frame demand reports it (src/game/frameDemand.ts LoopState). */
export type FpsLoopState = "hidden" | "idle" | "running";

/**
 * The Game Kit FPS readout, which the Kit places at the screen's bottom right, 8 CSS px in from
 * the safe-area edges, above every layer. Settings shows it using its device preference. `fps`
 * reads the game loop's measured frame rate while the loop runs. Once frame demand sleeps the
 * loop (`idle`) the readout shows FPS_IDLE_TEXT at once; while the page is hidden it keeps its
 * last value. Neither reads `fps`. Changing the state asks the game for nothing.
 */
export function createFpsCounter(fps: () => number, document: Document) {
  let enabled = false;
  let state: FpsLoopState = "running";
  let last: number | undefined;
  const readout = mountFpsReadout(
    {
      format: (rounded) => (state === "idle" ? FPS_IDLE_TEXT : `${rounded} FPS`),
      intervalMs: REFRESH_MS,
      sample: () => {
        if (state === "running" || last === undefined) {
          last = fps();
        }
        return last;
      },
      theme: {
        fontFamily: FPS_READOUT.fontFamily,
        label: FPS_READOUT.label,
        panel: UNLISTED_COLOURS.fpsPanel,
        text: UNLISTED_COLOURS.pageText,
      },
    },
    document,
  );
  return {
    dispose(): void {
      readout.dispose();
    },
    set(on: boolean): void {
      enabled = on;
      readout.setVisible(on);
    },
    setState(next: FpsLoopState): void {
      const repaint = next !== state && (next === "idle" || state === "idle");
      state = next;
      if (enabled && repaint) {
        // Showing the Kit readout again paints at once, so Idle and the rate after it need no
        // wait for the next refresh.
        readout.setVisible(false);
        readout.setVisible(true);
      }
    },
  };
}
