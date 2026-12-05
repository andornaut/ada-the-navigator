import { describe, expect, it } from "vitest";

import { menuTree } from "./menuTree.ts";

const data = {
  closeLabel: "Close",
  labels: {
    achievements: "Achievements",
    backToTitle: "Back to title",
    cheats: "Cheats",
    settings: "Settings",
  },
  title: "Menu",
};

function menuStack(tree: ReturnType<typeof menuTree>) {
  const [stack, ...others] = tree.slots?.actions ?? [];
  if (stack?.kind !== "stack" || others.length > 0) {
    throw new Error("Expected one structural action stack");
  }
  return stack;
}

describe("production Menu tree", () => {
  it("keeps canonical keys/actions even when all labels are empty or identical", () => {
    const tree = menuTree({
      ...data,
      closeLabel: "",
      context: "nonplay",
      labels: { achievements: "Same", backToTitle: "", cheats: "Same", settings: "Same" },
    });
    expect(menuStack(tree).children.map((node) => node.key)).toEqual([
      "achievements",
      "cheats",
      "settings",
      "backToTitle",
      "close",
    ]);
    expect(JSON.stringify(tree)).not.toContain("onAction");
  });
});
