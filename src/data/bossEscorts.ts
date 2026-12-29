import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import type { ConversationLine } from "./conversations.ts";
import { PHANTOM_FLAGSHIP } from "./phantom.ts";

// Gameplay owns these values (gameplay/ships.md "Boss escorts").

/** A wave: the share of the boss's full hull at which it falls due, and its ships. */
export interface BossWave {
  readonly hull: number;
  readonly ships: number;
}

export interface BossEscorts {
  readonly initial: number;
  /** What the boss says as it launches each wave (gameplay/player-copy.md). */
  readonly waveLine: ConversationLine;
  readonly waves: readonly BossWave[];
}

/** Each boss's opening group and its waves in launch order, by the boss's ship id. */
export const BOSS_ESCORTS: ReadonlyMap<string, BossEscorts> = new Map<string, BossEscorts>([
  [
    SUNFLOWER_CAPITAL_BOSS.id,
    {
      initial: 2,
      waveLine: {
        speaker: "captainTally",
        text: "Launch one more escort! That should even the count.",
      },
      waves: [{ hull: 0.66, ships: 1 }],
    },
  ],
  [
    WHIRLPOOL_CAPITAL_BOSS.id,
    {
      initial: 2,
      waveLine: { speaker: "captainSounder", text: "Answer my call, escorts! Hold this current!" },
      waves: [{ hull: 0.66, ships: 2 }],
    },
  ],
  [
    NEEDLE_CADENCE.id,
    {
      initial: 3,
      waveLine: { speaker: "captainCadence", text: "Escorts, launch! Fire on my count!" },
      waves: [{ hull: 0.5, ships: 2 }],
    },
  ],
  [
    ANDROMEDA_REDACT.id,
    {
      initial: 3,
      waveLine: {
        speaker: "captainRedact",
        text: "Next patrol, launch! Drive them back into the dark!",
      },
      waves: [
        { hull: 0.75, ships: 1 },
        { hull: 0.5, ships: 1 },
        { hull: 0.25, ships: 1 },
      ],
    },
  ],
  [
    CARTWHEEL_CLAIM.id,
    {
      initial: 3,
      waveLine: { speaker: "captainClaim", text: "Release the fighters! Defend my claim!" },
      waves: [
        { hull: 0.75, ships: 1 },
        { hull: 0.5, ships: 2 },
        { hull: 0.25, ships: 3 },
      ],
    },
  ],
  [
    PHANTOM_FLAGSHIP,
    {
      initial: 4,
      waveLine: { speaker: "archie", text: "Release the drones! Defend your Admiral!" },
      waves: [
        { hull: 0.75, ships: 3 },
        { hull: 0.5, ships: 3 },
        { hull: 0.25, ships: 3 },
      ],
    },
  ],
]);

/** The kinds escorts are drawn from, by their weights in the galaxy's roster. */
export const BOSS_ESCORT_KINDS = ["swarm", "fighter", "interceptor"] as const;

/** The most interceptors in the opening group or in one wave. */
export const BOSS_ESCORT_INTERCEPTORS = 1;

/** How long a wave's ships hold fire after they launch, in seconds. */
export const BOSS_WAVE_GRACE_SECONDS = 1.5;
