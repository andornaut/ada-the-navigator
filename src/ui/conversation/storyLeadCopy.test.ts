import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_CONVERSATIONS,
  ANDROMEDA_PIP_SEARCH_LINE,
  ANDROMEDA_PIP_USE_LINES,
  ANDROMEDA_SEARCH_LINES,
} from "../../data/andromeda.ts";
import {
  CARTWHEEL_CLAIM_CUES,
  CLAIM_ALLY_COPY,
  SUNFLOWER_BOSS_CUES,
  WHIRLPOOL_BOSS_CUES,
} from "../../data/capitalBosses.ts";
import {
  contextualFlightQuips,
  contextualFlightReaction,
  FLIGHT_REACTION_EVENTS,
  type FlightReaction,
} from "../../data/contextualFlightQuips.ts";
import {
  type ConversationLine,
  CONVERSATIONS,
  INTERACTION_COPY,
  type InteractionTopic,
  MINER_CARRIER_LINES,
  rivetCallLines,
  SALVAGER_HAMMER_LINES,
  SPEAKERS,
} from "../../data/conversations.ts";
import { ECONOMY } from "../../data/economy.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { JOB_POOL } from "../../data/jobs.ts";
import { SETTLER_GREETING } from "../../data/keepers.ts";
import { LABELS } from "../../data/labels.ts";
import { LANDMARK_SCAN_COPY } from "../../data/landmarkScanCopy.ts";
import { LEAVING_LINES, LEAVING_STORY_LINES } from "../../data/leavingLines.ts";
import { NEEDLE_COPY } from "../../data/needleCopy.ts";
import { PHANTOM_COPY } from "../../data/phantom.ts";
import { poiAmbientLine, poiApproachPool } from "../../data/poiDiscoveryLore.ts";
import deck from "../../data/poiFlavourCopy.json" with { type: "json" };
import { PROJECT_RELAYS, PROJECT_THANKS } from "../../data/projects.ts";
import { REFUSAL_LINES } from "../../data/refusalLines.ts";
import {
  MINING_HUB_NAME,
  STATION_ALTERNATE_COLUMN_WORDS,
  STATION_NAME_WORDS,
} from "../../data/stationCopy.ts";
import { storyLeadPool } from "../../data/storyLeads.ts";
import { PHANTOM_BLOCKADE_RECOVERY_LINE } from "../../model/phantom/blockadeCue.ts";
import { fill } from "../../model/shop.ts";
import { BASE_VIEW, deviceLayout, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { everyLandmarkName } from "../../testing/landmarkNames.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";
import {
  CONVERSATION_BOX,
  conversationBoxRect,
  conversationSpeakerLayout,
} from "../layout/conversationBox.ts";
import { TEXT_BUTTON } from "../layout/core/controls.ts";
import { SPACING, TYPE } from "../layout/core/tokens.ts";
import {
  dialogueChoiceWidth,
  STORY_CHOICE_QUEST_ICON_SIZE,
  STORY_PANEL,
  storyPanelLayout,
} from "../layout/storyPage.ts";

const VIEWS = [BASE_VIEW, NOTCH_VIEW];
/** The width table has the straight apostrophe, and a control's name measures as its key. */
const drawn = (text: string) => text.replaceAll("\u2019", "'").replace(/\{(\w+)\}/gu, "$1");

type FlightLine = Pick<ConversationLine, "desktop" | "speaker" | "text">;
/** Every authored line under a `text` key of the flight copy deck, with its speaker. */
function deckLines(value: unknown): FlightLine[] {
  if (typeof value !== "object" || value === null) {
    return [];
  }
  return "text" in value && "speaker" in value
    ? [value as FlightLine]
    : Object.values(value).flatMap(deckLines);
}
const astra = (text: string): FlightLine => ({ speaker: "astra", text });
const widest = (names: readonly string[]) =>
  names.reduce((a, b) =>
    measure(b, CONVERSATION_BOX.text.size, "bold") > measure(a, CONVERSATION_BOX.text.size, "bold")
      ? b
      : a,
  );
/** A scan names the widest landmark, and its lead the widest station. */
const LANDMARK = widest(everyLandmarkName((key) => LABELS[key]));
const STATION = widest([
  MINING_HUB_NAME,
  ...[...STATION_NAME_WORDS, ...STATION_ALTERNATE_COLUMN_WORDS].flatMap((column) =>
    STATION_NAME_WORDS.map((row) => `${column} ${row} Station`),
  ),
]);
const SCAN_LINES = [
  fill(LANDMARK_SCAN_COPY.outcomeLead, { station: STATION }),
  fill(LANDMARK_SCAN_COPY.outcomeLeadHere, { station: STATION }),
  LANDMARK_SCAN_COPY.outcomePatrol,
  fill(LANDMARK_SCAN_COPY.outcomeQuest, {
    quest: fill(LABELS.surveyTitle, { landmark: LANDMARK }),
  }),
  fill(LANDMARK_SCAN_COPY.outcomeWreckUpgrade, { amount: ECONOMY.salvageStardust[1] }),
  fill(LANDMARK_SCAN_COPY.outcomeRemembered, { target: LANDMARK }),
  fill(LANDMARK_SCAN_COPY.outcomeScan, { target: LANDMARK }),
];
const FLIGHT_LINES: readonly FlightLine[] = [
  ...GALAXY_NUMBERS.flatMap((galaxy) => [
    ...storyLeadPool(galaxy, false),
    ...storyLeadPool(galaxy, true),
    ...contextualFlightQuips(galaxy),
    ...poiApproachPool(galaxy, "job"),
    ...poiApproachPool(galaxy, "landmark"),
    ...poiApproachPool(galaxy, "unknown"),
    poiAmbientLine(galaxy, false),
    poiAmbientLine(galaxy, true),
    ...(Object.keys(FLIGHT_REACTION_EVENTS) as FlightReaction[]).map((event) =>
      contextualFlightReaction(galaxy, event),
    ),
  ]).flatMap(({ lines }) => lines),
  ...[...CONVERSATIONS, ...PROJECT_RELAYS, ...PROJECT_THANKS].flatMap(({ lines }) => lines),
  ...deckLines(deck),
  ...deckLines([
    ANDROMEDA_PIP_SEARCH_LINE,
    ANDROMEDA_PIP_USE_LINES,
    ANDROMEDA_SEARCH_LINES,
    CARTWHEEL_CLAIM_CUES,
    CLAIM_ALLY_COPY,
    LEAVING_LINES,
    LEAVING_STORY_LINES,
    SUNFLOWER_BOSS_CUES,
    WHIRLPOOL_BOSS_CUES,
  ]),
  ...SETTLER_GREETING.map((text) => ({ speaker: "settler", text }) as FlightLine),
  ...[...Object.values(REFUSAL_LINES).flat(), LABELS.searchScanRetry, ...SCAN_LINES].map(astra),
  PHANTOM_BLOCKADE_RECOVERY_LINE,
  ...rivetCallLines("multiLaser", true),
  ...rivetCallLines("ammo", false),
];

interface CardCopy {
  readonly labels: readonly string[];
  readonly lines: readonly { readonly text: string }[];
}
const topicCopy = (topic: InteractionTopic): CardCopy[] => [
  { labels: [topic.label], lines: topic.lines },
  ...(topic.choices ?? []).flatMap(topicCopy),
];
const CARDS: readonly CardCopy[] = [
  ...[...Object.values(INTERACTION_COPY), ...Object.values(NEEDLE_COPY)].flatMap(
    ({ end, lines, topicExit, topics }) => [
      { labels: topicExit ? [topicExit.label] : [], lines: end ? [...lines, end] : lines },
      ...topics.flatMap(topicCopy),
    ],
  ),
  ...Object.values(ANDROMEDA_CONVERSATIONS).map((copy) => {
    const questions: readonly { readonly label: string; readonly text: string }[] =
      "questions" in copy ? copy.questions : [];
    return {
      labels: questions.map(({ label }) => label),
      lines: [...copy.lines, ...questions],
    };
  }),
  ...Object.values(PHANTOM_COPY).map(({ lines, topicExit, topics = [] }) => ({
    labels: [...(topicExit ? [topicExit.label] : []), ...topics.map(({ question }) => question)],
    lines: [...lines, ...topics.flatMap((topic) => topic.lines)],
  })),
  {
    labels: [],
    lines: [
      ...MINER_CARRIER_LINES,
      ...SALVAGER_HAMMER_LINES,
      ...[
        LABELS.activityFamily,
        LABELS.activityGrower,
        LABELS.activityLoom,
        LABELS.activityPip,
        LABELS.activityPipChoice,
        LABELS.activitySalvager,
        LABELS.activityWorkshop,
        ...Object.values(JOB_POOL).flatMap(({ craft }) =>
          craft.map((item) => fill(LABELS.rescueOffer, { craft: item })),
        ),
      ].map((text) => ({ text })),
    ],
  },
];

describe.each(VIEWS)("dialogue on $name", (device) => {
  const { insets, view } = deviceLayout(device);
  const inner = Math.floor(storyPanelLayout(insets, view).columns.width + 1e-3);

  it("wraps every in-flight line in two lines at most", () => {
    const { width } = conversationBoxRect(insets, view);
    const { size, weight } = CONVERSATION_BOX.text;
    const long = FLIGHT_LINES.flatMap(({ desktop, speaker, text }) => [
      { speaker, text },
      ...(desktop ? [{ speaker, text: desktop }] : []),
    ]).filter(({ speaker, text }) => {
      const column = conversationSpeakerLayout(true, SPEAKERS[speaker].side, width).text.width;
      return (
        lineCount(drawn(text), size, weight >= 600 ? "bold" : "regular", () => column) >
        CONVERSATION_BOX.lines
      );
    });
    expect([...new Set(long.map(({ text }) => text))]).toEqual([]);
  });

  it("wraps every conversation card line in two lines at most beside the portrait", () => {
    const column = inner - STORY_PANEL.portrait.frame - SPACING.gap;
    const long = CARDS.flatMap(({ lines }) => lines).filter(
      ({ text }) => lineCount(drawn(text), TYPE.story.size, "regular", () => column) > 2,
    );
    expect([...new Set(long.map(({ text }) => text))]).toEqual([]);
  });

  it("keeps every conversation card choice on one line with its checkmark", () => {
    const room =
      dialogueChoiceWidth(inner, Infinity) -
      2 * TEXT_BUTTON.inset -
      SPACING.markGap -
      STORY_CHOICE_QUEST_ICON_SIZE;
    const long = CARDS.flatMap(({ labels }) => labels).filter(
      (label) => measure(drawn(label), TEXT_BUTTON.label.size, "bold") > room,
    );
    expect(long).toEqual([]);
  });
});
