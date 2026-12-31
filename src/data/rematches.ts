import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import type { ConversationLine } from "./conversations.ts";
import type { GalaxyNumber } from "./types.ts";

/** A captain a rematch brings back in its story ship, and the lines of the fight. */
export interface Rematch {
  readonly approach: ConversationLine;
  readonly captain: string;
  /** The story boss's id, which gives the rebuilt ship its hull, weapons, escorts and move. */
  readonly id: string;
  readonly resolved: ConversationLine;
  readonly ship: string;
}

const boss = ({ captain, id, ship }: Pick<Rematch, "captain" | "id" | "ship">) => ({
  captain,
  id,
  ship,
});

/** Each galaxy's rematch (gameplay/quests.md "Captain rematches"). Phantom has none. */
export const REMATCHES: Readonly<Partial<Record<GalaxyNumber, Rematch>>> = {
  1: {
    ...boss(SUNFLOWER_CAPITAL_BOSS),
    approach: {
      speaker: "captainTally",
      text: "New ship. New count. One small pilot, who owes me a Hammer.",
    },
    resolved: { speaker: "astra", text: "Hammer's gone again. I make that one more for us." },
  },
  2: {
    ...boss(CARTWHEEL_CLAIM),
    approach: {
      speaker: "captainClaim",
      text: "I am reclaiming this space. I have the forms.",
    },
    resolved: { speaker: "astra", text: "The carrier's gone. So much for the forms." },
  },
  3: {
    ...boss(WHIRLPOOL_CAPITAL_BOSS),
    approach: {
      speaker: "captainSounder",
      text: "I know the sound of your engine now. This current is still mine.",
    },
    resolved: { speaker: "astra", text: "It's quiet again. The whales will be glad." },
  },
  4: {
    ...boss(NEEDLE_CADENCE),
    approach: {
      speaker: "captainCadence",
      text: "You again. Hold formation. This time, wait for my count.",
    },
    resolved: { speaker: "astra", text: "Crossbow's down. You had the better timing, Ada." },
  },
  5: {
    ...boss(ANDROMEDA_REDACT),
    approach: {
      speaker: "captainRedact",
      text: "Our last meeting never happened. Strike it from the log.",
    },
    resolved: { speaker: "astra", text: "I'm keeping this one in our log. Twice." },
  },
};

/** The rematch whose ship a job names. */
export const rematchOf = (ship: string): Rematch | undefined =>
  Object.values(REMATCHES).find((rematch) => rematch.ship === ship);
