import { expect, test } from "vitest";

import { resourceFooterTree } from "./resourceTree.ts";

test("target footer orders Quest, tracking, Use, then Close", () => {
  const keys = resourceFooterTree(
    { closeLabel: "Close", questsLabel: "Quest" },
    "Untrack",
    "Dock",
  ).map((node) => node.key);
  expect(keys).toEqual(["quests", "track", "use:Dock", "dismiss"]);
});
