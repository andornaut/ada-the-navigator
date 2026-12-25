import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "./capitalBosses.ts";
import { PHANTOM_FLAGSHIP } from "./phantom.ts";

// Gameplay owns these values (gameplay/ships.md "Boss escorts").

/** Each boss's opening group and the ships of both its waves together, by the boss's ship id. */
export const BOSS_ESCORTS: ReadonlyMap<
  string,
  { readonly initial: number; readonly waves: number }
> = new Map([
  [SUNFLOWER_CAPITAL_BOSS.id, { initial: 2, waves: 0 }],
  [WHIRLPOOL_CAPITAL_BOSS.id, { initial: 3, waves: 0 }],
  [NEEDLE_CADENCE.id, { initial: 3, waves: 4 }],
  [ANDROMEDA_REDACT.id, { initial: 3, waves: 6 }],
  [CARTWHEEL_CLAIM.id, { initial: 4, waves: 6 }],
  [PHANTOM_FLAGSHIP, { initial: 4, waves: 8 }],
]);

/** The kinds escorts are drawn from, by their weights in the galaxy's roster. */
export const BOSS_ESCORT_KINDS = ["swarm", "fighter", "interceptor"] as const;

/** The most interceptors in the opening group or in one wave. */
export const BOSS_ESCORT_INTERCEPTORS = 1;

/** The shares of a boss's full hull at which its first and second wave fall due. */
export const BOSS_WAVE_HULLS = [0.66, 0.33] as const;

/** How long a wave's ships hold fire after they launch, in seconds. */
export const BOSS_WAVE_GRACE_SECONDS = 1.5;
