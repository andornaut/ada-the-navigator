import { hexColour } from "@andornaut/game-kit/runtime/colour";

import { STORY_PANEL } from "../../data/layout.ts";

export const PAGE_DIVIDER_STYLE = {
  colour: hexColour(STORY_PANEL.rule.colour),
  thickness: STORY_PANEL.rule.width,
};
