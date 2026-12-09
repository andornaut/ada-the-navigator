// The game-owned refusal timing and colour, drawn by the published DOM cue stylesheet.
import {
  type RefusalCue,
  refuse as playRefusal,
} from "@andornaut/game-kit/runtime/web/ui/dom/refusalCue";

import { COLOURS } from "./layout/index.ts";

export const REFUSAL = {
  color: COLOURS.refusalRed,
  durationMs: 320,
  shakePx: 3,
  stepMs: 80,
} as const;

/** The cue the DOM controls play and the Use disc's pose follows (the Kit's refusalPose). */
export const REFUSAL_CUE: RefusalCue = {
  shake: REFUSAL.shakePx,
  shakeShape: "alternate",
  stepMs: REFUSAL.stepMs,
  steps: REFUSAL.durationMs / REFUSAL.stepMs,
};

// The kit owns scheduling, restart and cleanup; callers may cancel when disposing a control.
export function refuse(element: HTMLElement, reducedMotion: boolean): () => void {
  element.style.setProperty("--ui-refusal-colour", REFUSAL.color);
  return playRefusal(REFUSAL_CUE, reducedMotion, element);
}
