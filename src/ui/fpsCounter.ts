import { mountFpsReadout } from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";

import { FPS_READOUT } from "../data/layout.ts";
import { UNLISTED_COLOURS } from "./layout/core/index.ts";

/** Readout refreshes, in ms; the frame rate itself is the game loop's. */
const REFRESH_MS = 500;

/**
 * The Game Kit FPS readout, which the Kit places at the screen's bottom right, 8 CSS px in from
 * the safe-area edges, above every layer. Settings shows it using its device preference. `fps`
 * reads the game loop's measured frame rate.
 */
export function createFpsCounter(fps: () => number, document: Document) {
  const readout = mountFpsReadout(
    {
      format: (rounded) => `${rounded} FPS`,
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
  let enabled = false;
  let active = true;
  const updateVisibility = () => readout.setVisible(enabled && active);
  return {
    dispose(): void {
      readout.dispose();
    },
    set(on: boolean): void {
      enabled = on;
      updateVisibility();
    },
    setActive(on: boolean): void {
      active = on;
      updateVisibility();
    },
  };
}
