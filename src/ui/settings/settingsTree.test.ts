import { type LayoutNode, validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { expect, it } from "vitest";

import { CARD_CONTENT } from "../layout/core/contentCard.ts";
import { type SettingsLayoutSchema, settingsTree } from "./settingsTree.ts";

function slots(columns: 1 | 2) {
  const tree = settingsTree({ columns });
  validateLayoutTree({ native: [], settings: ["body", "footer"] }, tree);
  if (tree.kind !== "component" || tree.component !== "settings") {
    throw Error("Missing Settings port");
  }
  return tree.slots!;
}
const body = (columns: 1 | 2) => slots(columns).body!;

it("stacks existing columns at the original row gap when native labels require one column", () => {
  const [rows] = body(1);
  const columns = rows?.kind === "stack" ? rows.children[1] : undefined;
  expect(columns).toMatchObject({ gap: CARD_CONTENT.rowGap, kind: "stack" });
  expect(columns).not.toHaveProperty("sizing");
});

it("retains both form lists and the footer widget keys across layout changes", () => {
  const keys = (node: LayoutNode<SettingsLayoutSchema>): string[] => [
    node.key,
    ...(node.kind === "component"
      ? Object.values(node.slots ?? {}).flatMap((children) => children!.flatMap(keys))
      : node.children.flatMap(keys)),
  ];
  const wide = keys(settingsTree({ columns: 2 }));
  expect(wide).toEqual([
    "settings",
    "rows",
    "difficulty",
    "columns",
    "left",
    "divider",
    "right",
    "info",
    "actions",
  ]);
  expect(keys(settingsTree({ columns: 1 }))).toEqual(wide);
});
