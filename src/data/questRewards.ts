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

/** Converts a persisted base quest reward to its displayed and paid Stardust amount. */
export function questReward(base: number): number {
  return 2 * (Math.ceil((2 * base) / 25) * 25);
}

/** A saved quote pays directly when its reward is marked as a final amount. */
export interface TaskReward {
  reward: number;
  readonly rewardIsFinal?: true;
}

export function taskReward({ reward, rewardIsFinal }: TaskReward): number {
  return rewardIsFinal ? reward : questReward(reward);
}
