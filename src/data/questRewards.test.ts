import { describe, expect, it } from "vitest";

import { JOB_REWARDS } from "./jobs.ts";
import { questReward, taskReward } from "./questRewards.ts";

describe("quest completion rewards", () => {
  it.each([
    [0, 0],
    [30, 150],
    [75, 300],
  ])("converts saved base %i to payout %i", (base, paid) => {
    expect(questReward(base)).toBe(paid);
  });

  it.each([
    [1, { deliveryLong: 150, deliveryShort: 100, hunt: 100, rescue: 150, survey: 75 }],
    [6, { rescue: 150, survey: 75 }],
  ] as const)("pays position %i's new job quotes directly", (position, paid) => {
    const quotes = JOB_REWARDS[position]!;
    expect(
      Object.fromEntries(
        Object.entries(quotes).map(([kind, reward]) => [
          kind,
          taskReward({ reward, rewardIsFinal: true }),
        ]),
      ),
    ).toEqual(paid);
  });
});
