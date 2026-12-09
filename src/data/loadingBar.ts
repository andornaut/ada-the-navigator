import { hexColour } from "@andornaut/game-kit/runtime/colour";
import type { ProgressBarStyle } from "@andornaut/game-kit/runtime/progress";
import type { DomProgressTiming } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";

import { SCREEN } from "./screen.ts";
import { COLOURS } from "./uiColours.ts";

// The loading bar's look (art/layout.md "Loading bar"), its whole spec in LOADING_BAR: along the
// view's top edge at full width, insets ignored, 3 logical px high, above every UI layer
// including open modals. The cream fill runs on the ink track at 0.6 alpha, 2 high, with no frame
// showing, over an opaque ink rule 1 high that keeps a full bar visible on every galaxy's field.
// A measured load holds full for 250 ms and then fades out over 150 ms before its element is
// removed; work of unknown total shows a segment 30% of the width travelling across.
// Game Kit draws the alphas, hold and fade. The ink rule is inside its bar, so both fade together.
// The script bar (src/ui/loading/loadingBar.ts) and the Play page's pre-script bar
// (src/build/pages/bootProgress.ts) share this module, which imports nothing from the DOM so the
// build can evaluate it.
export const LOADING_BAR = {
  fadeMs: 150,
  fill: COLOURS.cream,
  // The fill and track, y 0 to 2.
  fillHeight: 2,
  fullMs: 250,
  height: 3,
  rule: COLOURS.ink,
  // The rule, y 2 to 3.
  ruleHeight: 1,
  segment: 0.3,
  track: COLOURS.ink,
  trackAlpha: 0.6,
} as const;

/** The kit's bar style: the frame never shows; the track at its alpha under the cream fill. */
export const BAR_STYLE: ProgressBarStyle = {
  border: 0,
  fills: [hexColour(LOADING_BAR.fill)],
  frame: hexColour(LOADING_BAR.track),
  frameAlpha: 0,
  track: hexColour(LOADING_BAR.track),
  trackAlpha: LOADING_BAR.trackAlpha,
};
/** The kit's bar timing: the hold and fade it draws, and the pending segment crossing every
 * 1.5 s, as in Chibi. */
export const BAR_TIMING: DomProgressTiming = {
  cycleMs: 1500,
  fadeMs: LOADING_BAR.fadeMs,
  fullMs: LOADING_BAR.fullMs,
  segment: LOADING_BAR.segment,
};
// The kit's bar, the fill and track band; the host holds it and the rule below, the whole height.
export const FRAME = { height: LOADING_BAR.height, width: SCREEN.width, x: 0, y: 0 } as const;
