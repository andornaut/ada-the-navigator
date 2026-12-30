/** The player's choice of how hard every fight is (gameplay/ships.md "Difficulty setting"). */
export const DIFFICULTIES = ["relaxed", "normal", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Losses to one boss after which Astra tells Ada about the setting. */
export const DIFFICULTY_HINT_LOSSES = 2;

export const DEFAULT_DIFFICULTY: Difficulty = "normal";

/** What the difficulty sets, for every enemy and every source of damage alike. */
export interface DifficultyTuning {
  /** The share of each hit's damage that Ada's shield takes. */
  readonly adaDamageShare: number;
  /** The share of its catalog hull HP that each enemy has. */
  readonly enemyHullShare: number;
  /** Seconds after Ada was last hit before the shield recharges, at every shield level. */
  readonly shieldRechargeDelay: number;
}

/** Every value elsewhere in the data is the Hard one. */
export const DIFFICULTY_TUNING: Readonly<Record<Difficulty, DifficultyTuning>> = {
  hard: { adaDamageShare: 1, enemyHullShare: 1, shieldRechargeDelay: 15 },
  normal: { adaDamageShare: 0.75, enemyHullShare: 0.75, shieldRechargeDelay: 10 },
  relaxed: { adaDamageShare: 0.5, enemyHullShare: 0.5, shieldRechargeDelay: 5 },
};
