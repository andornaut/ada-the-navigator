import { describe, expect, it } from "vitest";

import { questsBodyTree } from "./questsBodyTree.ts";

describe("Quest body configuration", () => {
  it("does not invent description, route endpoints, future steps or rewards", () => {
    const tree = questsBodyTree({
      mode: "detail",
      objectives: [],
      objectivesName: "Objectives",
      reward: { name: undefined, text: undefined },
    });
    expect(tree.slots!.content![0]).toMatchObject({ slots: { content: [] } });
    expect(tree.slots!.content?.map(({ key }) => key)).toEqual(["objective", "reward"]);
    expect(tree.slots!.content![1]).toMatchObject({ props: { name: undefined, text: undefined } });
  });
});
