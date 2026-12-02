import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { describe, expect, it } from "vitest";

import { type QuestFooterData, questsTree } from "./questsTree.ts";

const dismiss: QuestFooterData["dismiss"] = {
  actionId: "quest-close",
  intent: "close",
  label: "Close",
};
describe("native Quests footer configuration", () => {
  it("places one Kit pager node before the primary Close with the caller's page facts", () => {
    const tree = questsTree({ dismiss, pager: { page: 0, pages: 3 } });
    validateLayoutTree({ button: [], footer: ["controls"], pager: [] }, tree);
    expect(tree.slots!.controls).toEqual([
      { component: "pager", key: "pager", kind: "component", props: { page: 0, pages: 3 } },
      {
        component: "button",
        key: "dismiss",
        kind: "component",
        props: { action: "dismiss", actionId: "quest-close", label: "Close", role: "primary" },
      },
    ]);
    expect(tree.props.intent).toBe("close");
  });
  it.each(["back", "close"] as const)(
    "preserves the supplied %s dismissal without deriving origin",
    (intent) => {
      const tree = questsTree({
        dismiss: {
          actionId: intent === "back" ? "quest-back" : "quest-close",
          intent,
          label: intent === "back" ? "Back" : "Close",
        },
      });
      expect(tree.slots!.controls).toHaveLength(1);
      expect(tree.props.intent).toBe(intent);
      expect(tree.slots!.controls![0]).toMatchObject({
        props: { actionId: intent === "back" ? "quest-back" : "quest-close", role: "primary" },
      });
    },
  );
  it("retains an explicitly supplied empty All quests label ahead of primary dismissal", () => {
    const tree = questsTree({ dismiss, other: { label: "" } });
    expect(tree.slots!.controls!.map((node) => node.key)).toEqual(["other", "dismiss"]);
    expect(tree.slots!.controls![0]).toMatchObject({
      props: { actionId: "quest-other", label: "" },
    });
  });
});
