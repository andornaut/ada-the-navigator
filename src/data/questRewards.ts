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
