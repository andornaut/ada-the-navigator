import type { Conversation, ConversationLine } from "./conversations.ts";
import type { GalaxyNumber } from "./types.ts";

const lines = (
  first: ConversationLine["speaker"],
  firstText: string,
  second: ConversationLine["speaker"],
  secondText: string,
): readonly ConversationLine[] => [
  { speaker: first, text: firstText },
  { speaker: second, text: secondText },
];

const exchanges: Readonly<Record<GalaxyNumber, readonly (readonly ConversationLine[])[]>> = {
  1: [
    lines("penny", "Sniff, sniff.", "ada", "That's for the workshop, Penny."),
    lines(
      "astra",
      "The growers' food is safe in the hold.",
      "ada",
      "Penny thinks the workshop should share.",
    ),
  ],
  2: [
    lines("penny", "Ruff!", "ada", "That's a rock we get to keep, Penny."),
    lines("ada", "I could get the hang of this.", "astra", "The ore's in the hold."),
  ],
  3: [
    lines("astra", "The current’s doing some of the work.", "ada", "I could get used to this."),
    lines("ada", "Can we stay in it a little longer?", "astra", "As long as we're on course."),
  ],
  4: [
    lines("ada", "I made it through both!", "penny", "Huff."),
    lines("astra", "Both gates clear, Navigator.", "ada", "One at a time really works!"),
  ],
  5: [
    lines(
      "astra",
      "The beacon’s holding steady.",
      "ada",
      "That's the light the lost pilots needed.",
    ),
    lines(
      "ada",
      "I bet Pip is glad that light is back.",
      "astra",
      "Travelers can find their way again.",
    ),
  ],
  6: [
    lines("penny", "Huff.", "astra", "The routes are open. We can stay a little longer."),
    lines("ada", "I like it better without blockades.", "astra", "So do the crews going home."),
  ],
};

export const flightQuipId = (galaxy: GalaxyNumber): string => `flight:quip:${galaxy}`;

export function contextualFlightQuips(galaxy: GalaxyNumber): readonly Conversation[] {
  const pool = flightQuipId(galaxy);
  return exchanges[galaxy].map((lines, index) => ({
    id: `${pool}:${index}`,
    lines,
    pool,
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, id: pool, kind: "chapter" },
  }));
}

const reactions = {
  andromedaChart: lines(
    "astra",
    "Another point on the chart.",
    "ada",
    "Maybe it’ll help someone find their way home.",
  ),
  andromedaParcel: lines(
    "penny",
    "Ruff!",
    "ada",
    "Pip makes that look easy. I still had to check every turn.",
  ),
  cartwheelDeposit: lines(
    "penny",
    "Sniff, sniff.",
    "ada",
    "That's ore dust. Let me wipe your nose.",
  ),
  cartwheelMining: lines(
    "ada",
    "That's a lot of ore to get in one trip.",
    "astra",
    "The dock crew can take it from here.",
  ),
  needleCleanCourse: lines(
    "penny",
    "Huff.",
    "ada",
    "I know. I held my breath through that last ring too.",
  ),
  needleEye: lines(
    "ada",
    "I looked at one ring at a time. Then there weren't any left.",
    "astra",
    "Well flown, Navigator.",
  ),
  phantomRepair: lines("penny", "Ruff!", "ada", "That's one crate delivered. I'd do that again."),
  phantomSettlement: lines(
    "ada",
    "One little dot. That's where all those Blurbs live.",
    "astra",
    "They can leave that dock again.",
  ),
  rescue: lines("penny", "Huff.", "ada", "They’re safe now, Penny."),
  sunflowerCharts: lines("penny", "Ruff!", "ada", "If they paid for sniffing, you'd be rich."),
  sunflowerDelivery: lines(
    "penny",
    "Sniff, sniff.",
    "ada",
    "All delivered, Penny. You can stop checking the hold.",
  ),
  whirlpoolCurrent: lines("penny", "Huff.", "ada", "I think you wanted another lap."),
  whirlpoolReunion: lines(
    "ada",
    "They found each other. I hope we see them again.",
    "astra",
    "We can visit whenever you're ready.",
  ),
};

export type FlightReaction = keyof typeof reactions;

/**
 * Whether a reaction's event happens once a save or recurs (gameplay/player-copy.md "More
 * reactions to flight events"). A one-time event's exchange waits its turn for the optional slot;
 * a repeatable event's exchange is skipped while the slot is taken and recurs with its next event.
 */
export const FLIGHT_REACTION_EVENTS: Readonly<Record<FlightReaction, "oneTime" | "repeatable">> = {
  andromedaChart: "repeatable",
  andromedaParcel: "repeatable",
  cartwheelDeposit: "oneTime",
  cartwheelMining: "repeatable",
  needleCleanCourse: "repeatable",
  needleEye: "oneTime",
  phantomRepair: "repeatable",
  phantomSettlement: "oneTime",
  rescue: "repeatable",
  sunflowerCharts: "repeatable",
  sunflowerDelivery: "oneTime",
  whirlpoolCurrent: "repeatable",
  whirlpoolReunion: "oneTime",
};

export const flightReactionId = (event: FlightReaction): string => `flight:reaction:${event}`;

export function contextualFlightReaction(
  galaxy: GalaxyNumber,
  event: FlightReaction,
): Conversation {
  const id = flightReactionId(event);
  return {
    id,
    lines: reactions[event],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, id, kind: "chapter" },
  };
}
