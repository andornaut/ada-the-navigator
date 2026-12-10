import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { JOB_REWARDS } from "./jobs.ts";
import { drawReward, inRewardRange, questReward, taskReward } from "./questRewards.ts";

describe("quest completion rewards", () => {
  it.each([
    [0, 0],
    [30, 150],
    [75, 300],
  ])("converts saved base %i to payout %i", (base, paid) => {
    expect(questReward(base)).toBe(paid);
  });

  it("pays a final quote directly", () => {
    expect(taskReward({ reward: 35, rewardIsFinal: true })).toBe(35);
  });

  it.each([
    [1, ["deliveryLong", "deliveryShort", "hunt", "rescue", "survey"]],
    [6, ["rescue", "survey"]],
  ] as const)(
    "draws position %i's job quotes from their ranges in steps of 5",
    (position, kinds) => {
      const quotes = JOB_REWARDS[position]!;
      expect(Object.keys(quotes).sort()).toEqual([...kinds]);
      for (const range of Object.values(quotes)) {
        const next = randomStream(position, "quotes");
        const amounts = new Set(Array.from({ length: 200 }, () => drawReward(range, next)));
        expect([...amounts].sort((a, b) => a - b)).toEqual([range[0], range[0] + 5, range[1]]);
      }
    },
  );

  it("recognizes exactly the amounts a range can give", () => {
    expect([15, 20, 22, 25, 30, 35, "25"].map((amount) => inRewardRange([20, 30], amount))).toEqual(
      [false, true, false, true, true, false, false],
    );
  });
});
