import { cssHexAlpha, hexColour } from "@andornaut/game-kit/runtime/colour";

import { COLOURS } from "../../../data/uiColours.ts";

export { COLOURS, UNLISTED_COLOURS } from "../../../data/uiColours.ts";

export function translucentInk(alpha: number): string {
  return cssHexAlpha(alpha, hexColour(COLOURS.ink));
}
