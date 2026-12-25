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
  resolved: {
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
  fieldLabel: "Ore field",
  id: "boss:cartwheel:outrigger-carrier",
  ship: "Outrigger Carrier",
} as const;

export const CARTWHEEL_CLAIM_CUES = {
  approach: {
    speaker: "captainClaim",
    text: "This field is under fleet claim. Miners, clear the area.",
  },
  resolved: {
    speaker: "astra",
    text: "The carrier’s gone. The miners can get back to work.",
  },
} as const satisfies Record<string, ConversationLine>;

export const NEEDLE_CADENCE = {
  captain: CAPITAL_CAPTAINS.captainCadence.name,
  id: "boss:needle:crossbow",
  ship: "Crossbow",
} as const;

export const WHIRLPOOL_CAPITAL_BOSS = {
  /** Ada within this of the disk's site wakes a formation idle inside the calm radius. */
  approach: 300,
  captain: CAPITAL_CAPTAINS.captainSounder.name,
  /** Sounder's two authored fighter escorts, one per pass. */
  escorts: 2,
  id: "route:holodisk:sounder",
  ship: "Manta Dreadnought",
  swarmPack: "route:holodisk:sounder:pack",
} as const;

export const WHIRLPOOL_BOSS_CUES = {
  approach: {
    speaker: "captainSounder",
    text: "I followed their calls. Stay out of this current.",
  },
  resolved: {
    speaker: "astra",
    text: "Sounder's out of the way. The disk is where the family said it would be.",
  },
} as const satisfies Record<string, ConversationLine>;
