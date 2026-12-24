import type { Conversation, ConversationLine, Mood } from "./conversations.ts";
import type { GalaxyNumber } from "./types.ts";

/** Astra's lead to a story place Ada has not found (gameplay/rules.md "Unfound story place"). */
export const STORY_LEAD_TUNING = {
  /** The mapped percentages a galaxy draws from, ends included. */
  mapped: { least: 40, most: 60 },
} as const;

const exchange = (
  astra: string,
  ada: string,
  mood?: Mood,
): readonly [ConversationLine, ConversationLine] => [
  { speaker: "astra", text: astra },
  { speaker: "ada", text: ada, ...(mood ? { mood } : {}) },
];

/** Each galaxy's exchanges (gameplay/player-copy.md "Unfound story place"); one plays. */
const exchanges: Readonly<Record<GalaxyNumber, readonly (readonly ConversationLine[])[]>> = {
  1: [
    exchange(
      "A strange waypoint just appeared on our map. Something is growing there, I think.",
      "Growing? In space? Let's go and see!",
      "happy",
    ),
    exchange(
      "I'm picking up starlight, all gathered in one spot. I don't know why.",
      "Then let's investigate!",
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
      "I hear one long, low note, over and over. I've marked where it starts.",
      "It sounds sad. Let's find out who it is.",
    ),
    exchange(
      "The currents carry a song from this spot. It never moves.",
      "Maybe someone's stuck. Let's go!",
    ),
  ],
  4: [
    exchange(
      "Someone out there is flying the same slow line, again and again. I've marked it.",
      "Like practicing a song. Let's go and watch!",
      "happy",
    ),
    exchange(
      "A strange waypoint, Navigator. Everything near it moves very slowly and carefully.",
      "Then we'll go carefully, too.",
    ),
  ],
  5: [
    exchange(
      "There's a dark gap where a light should be. I've put it on our map.",
      "Someone could get lost there. Let's look.",
    ),
    exchange(
      "Ships keep turning back near this spot. We should investigate.",
      "Maybe they can't see the way. Let's go!",
    ),
  ],
  6: [
    exchange(
      "Drones are circling one spot and not leaving. I've marked it. Be careful.",
      "They're guarding something. Let's find out what.",
    ),
    exchange(
      "A faint call for help, Navigator. Something is blocking the rest of it.",
      "Then we'll go to them.",
    ),
  ],
};

export const storyLeadId = (galaxy: GalaxyNumber): string => `guidance:storyLead:${galaxy}`;

/** The galaxy's lead exchanges as one pool, heard once a save. */
export function storyLeadPool(galaxy: GalaxyNumber): readonly Conversation[] {
  const pool = storyLeadId(galaxy);
  return exchanges[galaxy].map((lines, index) => ({
    id: `${pool}:${index}`,
    lines,
    pool,
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, id: pool, kind: "chapter" },
  }));
}
