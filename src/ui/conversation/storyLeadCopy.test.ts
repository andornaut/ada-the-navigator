import { expect, it } from "vitest";

import { CLAIM_ALLY_COPY } from "../../data/capitalBosses.ts";
import { SPEAKERS } from "../../data/conversations.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { storyLeadPool } from "../../data/storyLeads.ts";
import { BASE_VIEW, deviceLayout, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { lineCount } from "../../testing/textMetrics.ts";
import {
  CONVERSATION_BOX,
  conversationBoxRect,
  conversationSpeakerLayout,
} from "../layout/conversationBox.ts";

it.each([BASE_VIEW, NOTCH_VIEW])(
  "wraps Astra's leads and the allies' lines in two lines at most on $name",
  (device) => {
    const { insets, view } = deviceLayout(device);
    const { width } = conversationBoxRect(insets, view);
    const { size, weight } = CONVERSATION_BOX.text;
    const long = GALAXY_NUMBERS.flatMap((galaxy) => [
      ...storyLeadPool(galaxy, false),
      ...storyLeadPool(galaxy, true),
    ])
      .flatMap(({ lines }) => lines)
      .concat(Object.values(CLAIM_ALLY_COPY).flat())
      .filter(({ speaker, text }) => {
        const column = conversationSpeakerLayout(true, SPEAKERS[speaker].side, width).text.width;
        return (
          lineCount(text, size, weight >= 600 ? "bold" : "regular", () => column) >
          CONVERSATION_BOX.lines
        );
      });
    expect(long.map(({ text }) => text)).toEqual([]);
  },
);
