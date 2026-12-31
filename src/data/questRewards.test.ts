import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { JOB_REWARDS } from "./jobs.ts";
import { drawReward, inRewardRange } from "./questRewards.ts";

describe("quest rewards", () => {
  it.each([
    [1, ["bounty", "deliveryLong", "deliveryShort", "rematch", "rescue", "search", "survey"]],
    [6, ["bounty", "rescue", "survey"]],
  ] as const)(
    "draws position %i's job quotes from their ranges in steps of 5",
    (position, kinds) => {
      const quotes = JOB_REWARDS[position]!;
      expect(Object.keys(quotes).sort()).toEqual([...kinds]);
      for (const range of Object.values(quotes)) {
        const next = randomStream(position, "quotes");
        const amounts = new Set(Array.from({ length: 200 }, () => drawReward(range, next)));
        expect([...amounts].sort((a, b) => a - b)).toEqual(
          Array.from({ length: (range[1] - range[0]) / 5 + 1 }, (_, step) => range[0] + 5 * step),
        );
      }
    },
  );

  it("recognizes exactly the amounts a range can give", () => {
    expect([15, 20, 22, 25, 30, 35, "25"].map((amount) => inRewardRange([20, 30], amount))).toEqual(
      [false, true, false, true, true, false, false],
    );
  });
});
