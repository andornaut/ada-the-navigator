import { CAPITAL_CAPTAINS } from "./capitalCaptains.ts";
import type { ConversationLine } from "./conversations.ts";

/** Shared model-to-view contract for the current authored capital encounter. */
export interface CapitalBossHud {
  readonly id: string;
  readonly ship: string;
  readonly captain: string;
  readonly hull: number;
  readonly maxHull: number;
  readonly disabled: boolean;
  readonly surrendered?: true;
}

/**
 * The longest a boss's hull meter shows with no enemy ship on screen or shot in flight, in
 * seconds (gameplay/ships.md "Boss approach").
 */
export const BOSS_GAP_SECONDS = 10;

export const SUNFLOWER_CAPITAL_BOSS = {
  cacheId: "boss:sunflower:repair-cache",
  cacheLabel: "Ore cache",
  cacheOre: 50,
  captain: CAPITAL_CAPTAINS.captainTally.name,
  id: "boss:sunflower:hammer",
  routeId: "boss:sunflower:detour",
  ship: "Hammer",
} as const;

export const SUNFLOWER_BOSS_CUES = {
  approach: {
    speaker: "captainTally",
    text: "Food, parts, repairs. I counted three outposts. I didn't count on them working together.",
  },
  approachAfter: {
    speaker: "astra",
    text: "Its guns can't turn all the way round. Stay ahead of it and off to one side!",
  },
  resolved: {
    speaker: "astra",
    text: "Hammer's gone! The way to the workshop is clear.",
  },
  resolvedAfter: {
    speaker: "astra",
    text: `Head back to Hammer's patrol point for a cache of ${SUNFLOWER_CAPITAL_BOSS.cacheOre} Ore.`,
  },
} as const satisfies Record<string, ConversationLine>;

export const ANDROMEDA_REDACT = {
  captain: CAPITAL_CAPTAINS.captainRedact.name,
  id: "boss:andromeda:broad-wing",
  relayId: "boss:andromeda:relay",
  relayLabel: "Hidden relay",
  ship: "Broad Wing",
} as const;

export const CARTWHEEL_CLAIM = {
  captain: CAPITAL_CAPTAINS.captainClaim.name,
  id: "boss:cartwheel:outrigger-carrier",
  ship: "Outrigger Carrier",
} as const;

/** An ore field's label while a rock is left, and once every rock is destroyed. */
export const CARTWHEEL_FIELD_LABELS = { minedOut: "Mined out", open: "Ore field" } as const;

export const CARTWHEEL_CLAIM_CUES = {
  approach: {
    speaker: "captainClaim",
    text: "This field belongs to the fleet. Miners, clear the area.",
  },
  resolved: {
    speaker: "astra",
    text: "The carrier’s gone. The miners can get back to work.",
  },
  resolvedAfter: {
    speaker: "astra",
    text: "The field's open again. Those purple rocks are full of ore!",
  },
} as const satisfies Record<string, ConversationLine>;

/** Astra's reminder at the hub when only the carrier keeps the regulars from flying in. */
export const CARRIER_REMINDER = {
  speaker: "astra",
  text: "That carrier's still in the ore field. Let's clear it out before Mica flies in.",
} as const satisfies ConversationLine;

/** A line of the Captain Claim fight's allies; `withPip` lines need Pip among them. */
interface ClaimAllyLine extends ConversationLine {
  readonly withPip?: true;
}

/** What the allies of the Captain Claim fight say as they arrive, and with Ada before they leave. */
export const CLAIM_ALLY_COPY = {
  arrival: [
    { speaker: "miner", text: "You offered to fly with me, Ada. Now it's my turn." },
    { speaker: "pip", text: "Me too! And I flew carefully this time.", withPip: true },
  ],
  farewell: [
    { speaker: "ada", text: "We did it! Thanks for coming with me." },
    { speaker: "miner", text: "I'm glad we could fly together." },
    { speaker: "pip", text: "And I didn't bump into anything! Not even once!", withPip: true },
    { speaker: "ada", text: "That was great flying, Pip.", withPip: true },
    { speaker: "miner", text: "If you need company again, Ada, just call." },
    {
      speaker: "pip",
      text: "Me too! But I have mail to deliver first. Bye!",
      withPip: true,
    },
  ],
} as const satisfies Record<string, readonly ClaimAllyLine[]>;

export const NEEDLE_CADENCE = {
  captain: CAPITAL_CAPTAINS.captainCadence.name,
  id: "boss:needle:crossbow",
  ship: "Crossbow",
} as const;

export const WHIRLPOOL_CAPITAL_BOSS = {
  /** Ada within this of the disk's site wakes a formation idle inside the calm radius. */
  approach: 300,
  captain: CAPITAL_CAPTAINS.captainSounder.name,
  id: "route:holodisk:sounder",
  ship: "Manta Dreadnought",
} as const;

export const WHIRLPOOL_BOSS_CUES = {
  approach: {
    speaker: "captainSounder",
    text: "I followed their calls. Stay out of this current.",
  },
  resolved: {
    speaker: "astra",
    text: "Sounder's out of the way. The disk's right where the family said it was.",
  },
} as const satisfies Record<string, ConversationLine>;
