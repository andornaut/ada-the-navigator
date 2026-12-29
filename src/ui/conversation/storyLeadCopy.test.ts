import { expect, it } from "vitest";

import { CLAIM_ALLY_COPY } from "../../data/capitalBosses.ts";
import { SPEAKERS } from "../../data/conversations.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { ALLY_VISIT_COPY, PROJECT_FRIENDS, WHALE_VISIT_COPY } from "../../data/projectAllies.ts";
import { PROJECT_RELAYS } from "../../data/projects.ts";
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
      .concat(PROJECT_RELAYS.flatMap(({ lines }) => lines))
      .concat(Object.values(PROJECT_FRIENDS).flatMap(({ meeting }) => meeting))
      .concat(
        [ALLY_VISIT_COPY, WHALE_VISIT_COPY]
          .flatMap((copy) => [...copy.arrival, ...copy.farewell])
          .flatMap(({ answer, line }) => [
            { speaker: "ada", text: answer },
            // Every speaker at a first meeting but Ada stands on the right.
            { speaker: "whaleFamily", text: line },
          ]),
      )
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
