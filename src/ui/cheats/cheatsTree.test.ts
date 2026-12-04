import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { expect, it } from "vitest";

import { SPACING } from "../layout/index.ts";
import { cheatsTree } from "./cheatsTree.ts";

it("builds equal columns of stacks with the grant pair's columns, the footer in its own slot", () => {
  const tree = cheatsTree("Back", [
    { id: "selectiveReset", label: "Selective" },
    { id: "maxWeaponLevels", label: "Maximize weapon levels" },
    { id: "unlockAllWeapons", label: "Unlock all weapons" },
    { id: "unlockAllEquipment", label: "Unlock all equipment" },
    { id: "unlockAllGalaxies", label: "Unlock all galaxies" },
    { id: "addOre", label: "Add ore" },
    { id: "addStardust", label: "Add Stardust" },
  ]);
  validateLayoutTree(
    {
      action: [],
      footer: [],
      layout: ["columns", "footer"],
    },
    tree,
  );
  expect(tree).toMatchObject({
    component: "layout",
    slots: {
      columns: [
        {
          children: [
            {
              children: [
                { key: "unlockAllEquipment" },
                { key: "unlockAllGalaxies" },
                { key: "unlockAllWeapons" },
              ],
              gap: SPACING.rowGap,
              key: "progression",
              kind: "stack",
              padding: 0,
            },
            {
              children: [
                {
                  children: [{ key: "addStardust" }, { key: "addOre" }],
                  gap: 8,
                  key: "grants",
                  kind: "columns",
                  padding: 0,
                  sizing: { mode: "equal" },
                },
                { component: "action", key: "maxWeaponLevels" },
                { component: "action", key: "selectiveReset" },
              ],
              gap: SPACING.rowGap,
              key: "tools",
              kind: "stack",
              padding: 0,
            },
          ],
          gap: SPACING.columnGap * 2,
          key: "columns",
          kind: "columns",
          padding: 0,
          sizing: { mode: "equal" },
        },
      ],
      footer: [{ component: "footer", key: "dismiss", props: { label: "Back" } }],
    },
  });
});
