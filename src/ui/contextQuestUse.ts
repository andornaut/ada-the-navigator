import type { ControlSample } from "../input/index.ts";
import type { ContextQuestDetails } from "../model/index.ts";

/** Read the canonical getter only when an accepted Use sample is consumed. */
export function consumeContextQuestUse(
  current: () => ContextQuestDetails | null,
  open: (context: ContextQuestDetails) => boolean,
  sample: ControlSample,
): ControlSample {
  if (!sample.use) {
    return sample;
  }
  const context = current();
  if (!context || !open(context)) {
    return sample;
  }
  return { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
}
