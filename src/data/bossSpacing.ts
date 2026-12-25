import { ANDROMEDA_REDACT, CARTWHEEL_CLAIM, NEEDLE_CADENCE } from "./capitalBosses.ts";
import { PHASER_AIM_SECONDS } from "./enemyCatalog.ts";
import type { EnemyWeapon } from "./types.ts";

/** Holds an attack of `weapon` until `seconds` after another mount of the ship starts one of `after`. */
export interface AttackGap {
  readonly after: EnemyWeapon;
  readonly seconds: number;
  readonly weapon: EnemyWeapon;
}

export interface BossSpacing {
  /** The weapon that goes before the others while both could fire. */
  readonly first?: EnemyWeapon;
  readonly gaps: readonly AttackGap[];
}

/**
 * How the bosses with the hardest hits keep them apart (gameplay/ships.md "Enemy weapons"). The
 * times do not change with the boss fire rate.
 */
export const BOSS_SPACING: Readonly<Record<string, BossSpacing | undefined>> = {
  [NEEDLE_CADENCE.id]: {
    first: "phaser",
    gaps: [
      { after: "heavyMissile", seconds: 1.5, weapon: "phaser" },
      { after: "phaser", seconds: 0.8, weapon: "heavyMissile" },
      { after: "scattershot", seconds: 1, weapon: "scattershot" },
    ],
  },
  [ANDROMEDA_REDACT.id]: {
    first: "phaser",
    gaps: [
      { after: "phaser", seconds: 1.25, weapon: "phaser" },
      { after: "scattershot", seconds: 1, weapon: "scattershot" },
      { after: "phaser", seconds: PHASER_AIM_SECONDS, weapon: "multiLaser" },
    ],
  },
  [CARTWHEEL_CLAIM.id]: {
    gaps: [
      { after: "scattershot", seconds: 1.25, weapon: "scattershot" },
      { after: "scattershot", seconds: 0.75, weapon: "laser" },
    ],
  },
};
