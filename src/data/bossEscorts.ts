import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { PHANTOM_FLAGSHIP } from "./phantom.ts";

// Gameplay owns these values (gameplay/ships.md "Boss escorts").

/** A wave: the share of the boss's full hull at which it falls due, and its ships. */
export interface BossWave {
  readonly hull: number;
  readonly ships: number;
}

/** Each boss's opening group and its waves in launch order, by the boss's ship id. */
export const BOSS_ESCORTS: ReadonlyMap<
  string,
  { readonly initial: number; readonly waves: readonly BossWave[] }
> = new Map([
  [SUNFLOWER_CAPITAL_BOSS.id, { initial: 3, waves: [] }],
  [WHIRLPOOL_CAPITAL_BOSS.id, { initial: 3, waves: [{ hull: 0.5, ships: 2 }] }],
  [NEEDLE_CADENCE.id, { initial: 3, waves: [{ hull: 0.5, ships: 3 }] }],
  [
    ANDROMEDA_REDACT.id,
    {
      initial: 3,
      waves: [
        { hull: 0.66, ships: 2 },
        { hull: 0.33, ships: 2 },
      ],
    },
  ],
  [
    CARTWHEEL_CLAIM.id,
    {
      initial: 3,
      waves: [
        { hull: 0.66, ships: 3 },
        { hull: 0.33, ships: 3 },
      ],
    },
  ],
  [
    PHANTOM_FLAGSHIP,
    {
      initial: 4,
      waves: [
        { hull: 0.66, ships: 4 },
        { hull: 0.33, ships: 6 },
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
