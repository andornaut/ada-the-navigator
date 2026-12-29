import { expect, it } from "vitest";

import { RIVET_GIFT_LINES } from "../../data/conversations.ts";
import { BASE_VIEW, deviceLayout, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { lineCount } from "../../testing/textMetrics.ts";
import { SPACING, TYPE } from "../layout/core/tokens.ts";
import { STORY_PANEL, storyPanelLayout } from "../layout/storyPage.ts";

it.each([BASE_VIEW, NOTCH_VIEW])("wraps Rivet's gift in two lines at most on $name", (device) => {
  const { insets, view } = deviceLayout(device);
  const column =
    Math.floor(storyPanelLayout(insets, view).columns.width + 1e-3) -
    STORY_PANEL.portrait.frame -
    SPACING.gap;
  const long = Object.values(RIVET_GIFT_LINES)
    .flatMap(({ delivery, later }) => [...delivery, ...later])
    .filter(({ text }) => lineCount(text, TYPE.story.size, "regular", () => column) > 2);
  expect(long.map(({ text }) => text)).toEqual([]);
});
