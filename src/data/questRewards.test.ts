import { describe, expect, it } from "vitest";

import { JOB_REWARDS } from "./jobs.ts";
import { questReward } from "./questRewards.ts";

describe("quest completion rewards", () => {
  it.each([
    [0, 0],
    [30, 150],
    [75, 300],
  ])("converts saved base %i to payout %i", (base, paid) => {
    expect(questReward(base)).toBe(paid);
  });

  it.each([
    [1, { deliveryLong: 300, deliveryShort: 200, hunt: 200, rescue: 300, survey: 150 }],
    [6, { rescue: 600, survey: 250 }],
  ] as const)("pays position %i's jobs %o", (position, paid) => {
    const bases = JOB_REWARDS[position]!;
    expect(
      Object.fromEntries(Object.entries(bases).map(([kind, base]) => [kind, questReward(base)])),
    ).toEqual(paid);
  });
});
