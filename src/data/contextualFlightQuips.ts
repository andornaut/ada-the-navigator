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
    lines("penny", "Sniff, sniff.", "ada", "That basket is for the workshop."),
    lines("astra", "The food's safe in the hold.", "ada", "Penny would like to check."),
  ],
  2: [
    lines("penny", "Ruff!", "ada", "That one goes in the hold, Penny."),
    lines("ada", "Did you see that sparkle?", "astra", "We've got the ore aboard."),
  ],
  3: [
    lines("astra", "The current’s doing some of the work.", "ada", "I could get used to this."),
    lines("ada", "We're really moving now.", "astra", "We're going with the flow."),
  ],
  4: [
    lines("ada", "That last turn felt smoother.", "penny", "Huff."),
    lines("astra", "You had more room when you slowed down.", "ada", "I felt that."),
  ],
  5: [
    lines("astra", "The beacon’s holding steady.", "ada", "It’s good to see it lit."),
    lines("ada", "Look how far the light reaches.", "astra", "Travelers can find their way again."),
  ],
  6: [
    lines("penny", "Huff.", "astra", "I’d like to stay out here a little longer."),
    lines("ada", "Feels different out here now.", "astra", "We can take the long way home."),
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
