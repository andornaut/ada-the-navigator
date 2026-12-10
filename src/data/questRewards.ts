import { randomInt } from "@andornaut/game-kit/runtime/random";

/** An inclusive range of final Stardust amounts. */
export type RewardRange = readonly [low: number, high: number];

/** Ranged rewards draw in steps of this many Stardust (quests.md "Rewards"). */
export const REWARD_STEP = 5;

/** One amount from `range` in reward steps, each equally likely. */
export function drawReward(range: RewardRange, next: () => number): number {
  const [low, high] = range;
  return low + REWARD_STEP * randomInt(next, 0, Math.floor((high - low) / REWARD_STEP) + 1);
}

/** Whether `amount` is one of the amounts drawReward can give from `range`. */
export function inRewardRange(range: RewardRange, amount: unknown): boolean {
  const [low, high] = range;
  return (
    typeof amount === "number" &&
    amount >= low &&
    amount <= high &&
    (amount - low) % REWARD_STEP === 0
  );
}

/** A saved quote: its final Stardust amount, marked final so a save without the mark is rejected. */
export interface TaskReward {
  reward: number;
  readonly rewardIsFinal: true;
}
