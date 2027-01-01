import type { Conversation, ConversationLine, Mood } from "./conversations.ts";
import type { GalaxyNumber } from "./types.ts";

/** Astra's lead to a story place whose quest Ada has not started (gameplay/rules.md "Unfound story place"). */
export const STORY_LEAD_TUNING = {
  /** The mapped percentages a galaxy draws from, ends included. */
  mapped: { least: 10, most: 30 },
} as const;

const exchange = (
  astra: string,
  ada: string,
  mood?: Mood,
): readonly [ConversationLine, ConversationLine] => [
  { speaker: "astra", text: astra },
  { speaker: "ada", text: ada, ...(mood ? { mood } : {}) },
];

type Exchanges = Readonly<Record<GalaxyNumber, readonly (readonly ConversationLine[])[]>>;

/** Each galaxy's exchanges for a place Ada has not seen (gameplay/player-copy.md); one plays. */
const unseen: Exchanges = {
  1: [
    exchange(
      "There's a strange waypoint on our map. I think something's growing there.",
      "Growing? In space? Let's go and see!",
      "happy",
    ),
    exchange(
      "I'm picking up starlight, all gathered in one spot. I don't know why.",
      "Like the sunny spot in Grandma's garden. Let's look!",
      "happy",
    ),
  ],
  2: [
    exchange(
      "So many engines, all heading for one place. I've marked it for us.",
      "That many ships? It must be important!",
      "happy",
    ),
    exchange(
      "I hear drills, engines and a lot of voices. It's all coming from here.",
      "Let's go and meet them!",
      "happy",
    ),
  ],
  3: [
    exchange(
      "One long, low note, over and over. I've marked where it's coming from.",
      "It sounds sad. Let's find out who it is.",
    ),
    exchange(
      "The currents keep carrying a song from the same spot.",
      "Maybe someone's stuck. Let's go!",
    ),
  ],
  4: [
    exchange(
      "Someone keeps flying the same slow path. I've marked it.",
      "Like practicing a song. Let's go and watch!",
      "happy",
    ),
    exchange(
      "Odd waypoint, Navigator. Everything nearby moves slowly and carefully.",
      "Then we'll go carefully, too.",
    ),
  ],
  5: [
    exchange(
      "There's a dark gap where a light should be. I've marked it on our map.",
      "Someone could get lost there. Let's look.",
    ),
    exchange(
      "Ships keep turning back near this spot. We should investigate.",
      "Maybe they can't see the way. Let's go!",
    ),
  ],
  6: [
    exchange(
      "Drones keep circling the same spot. I've marked it. Be careful.",
      "They're guarding something. Let's find out what.",
    ),
    exchange(
      "A faint call for help. Something's blocking the rest of it.",
      "Then we'll go to them.",
    ),
  ],
};

/** Each galaxy's exchanges for a place she has seen without starting its quest. */
const seen: Exchanges = {
  1: [
    exchange(
      "We flew past the Growers' Outpost without saying hello.",
      "That's not very neighborly. Let's go back!",
    ),
    exchange(
      "Something at the Growers' Outpost is rattling. It sounds broken.",
      "Maybe we can help. Let's go and see!",
    ),
  ],
  2: [
    exchange(
      "We flew right past the mining hub. It has plenty of room to dock.",
      "Let's see who's there!",
      "happy",
    ),
    exchange(
      "The mining hub is still buzzing. We never stopped to say hello.",
      "Then let's stop now!",
      "happy",
    ),
  ],
  3: [
    exchange(
      "That whale we passed hasn't moved at all. I'm a little worried.",
      "Me too. Let's go back.",
    ),
    exchange(
      "That whale we saw is surrounded by rocks, Navigator.",
      "Then they can't get out! Let's help.",
    ),
  ],
  4: [
    exchange(
      "The Avi we passed is still out there, waiting and watching.",
      "Maybe for us! Let's say hello.",
      "happy",
    ),
    exchange(
      "Elder Loom teaches young pilots. We could ask for a lesson.",
      "I'd like that. Let's go!",
      "happy",
    ),
  ],
  5: [
    exchange(
      "The beacon we passed should be lit. Ships steer by it.",
      "Then let's find out what happened.",
    ),
    exchange("That beacon is still dark. I keep checking.", "Let's go and take a closer look."),
  ],
  6: [
    exchange(
      "The drones we passed are still circling that settlement.",
      "Then someone's stuck in there. Let's go.",
    ),
    exchange("Nobody can visit that settlement. The drones see to that.", "We'll visit. Let's go."),
  ],
};

/** The galaxy's one lead a save, whichever set its line comes from. */
export const storyLeadId = (galaxy: GalaxyNumber): string => `guidance:storyLead:${galaxy}`;

/** The galaxy's lead exchanges for a place Ada has or has not seen, as one pool; Astra's line sends her there. */
export function storyLeadPool(
  galaxy: GalaxyNumber,
  placeSeen: boolean,
  place?: string,
): readonly Conversation[] {
  const id = storyLeadId(galaxy);
  const pool = `${id}:${placeSeen ? "seen" : "unseen"}`;
  return (placeSeen ? seen : unseen)[galaxy].map((lines, index) => ({
    id: `${pool}:${index}`,
    lines: lines.map((line) =>
      place && line.speaker === "astra" ? { ...line, sendsTo: place } : line,
    ),
    pool,
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, id, kind: "chapter" },
  }));
}
