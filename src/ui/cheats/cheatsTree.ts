import type { LayoutNode } from "@andornaut/game-kit/runtime/ui/layoutTree";

import { BUTTON_GAP, SPACING, STACK_BUTTON_GAP } from "../layout/index.ts";

/** One actionable row supplied by the game. */
export type CheatRowData = { readonly id: string; readonly label: string };

export type CheatsSchema = {
  layout: { props: Record<string, never>; slots: "columns" | "footer" };
  footer: { props: { readonly label: string }; slots: never };
  action: { props: { readonly id: string; readonly label: string }; slots: never };
};

const progressionIds = ["unlockAllEquipment", "unlockAllGalaxies", "unlockAllWeapons"] as const;
const grantIds = ["addStardust", "addOre"] as const;

/**
 * Two natural-width columns of labelled actions, in DOM order. The resource grants have their
 * own row above the second stack and fill its width.
 */
export function cheatsTree(
  backLabel: string,
  rows: readonly CheatRowData[],
): LayoutNode<CheatsSchema> {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const row = (id: string): LayoutNode<CheatsSchema>[] => {
    const data = byId.get(id);
    return data
      ? [{ component: "action", key: id, kind: "component", props: { id, label: data.label } }]
      : [];
  };
  const buttons = grantIds.flatMap(row);
  const tools = [...row("maxWeaponLevels"), ...row("resetGalaxy")];
  const column = (
    key: string,
    rows: readonly LayoutNode<CheatsSchema>[],
  ): LayoutNode<CheatsSchema> => ({
    children: rows,
    gap: STACK_BUTTON_GAP,
    key,
    kind: "stack",
    padding: 0,
  });
  // A lone grant still occupies the leading half of the row.
  if (buttons.length === 1) {
    buttons.push({ children: [], gap: 0, key: "empty", kind: "stack", padding: 0 });
  }
  return {
    component: "layout",
    key: "cheats",
    kind: "component",
    props: {},
    slots: {
      columns: [
        {
          children: [
            column("progression", progressionIds.flatMap(row)),
            column("tools", [
              ...(buttons.length
                ? [
                    {
                      children: buttons,
                      // BUTTON_GAP would push the second grant past the column's edge.
                      gap: SPACING.columnGap,
                      key: "grants",
                      kind: "columns",
                      padding: 0,
                      sizing: { mode: buttons[1]?.key === "empty" ? "equal" : "fill" },
                    } as const,
                  ]
                : []),
              ...(tools.length ? [column("tools-actions", tools)] : []),
            ]),
          ],
          gap: BUTTON_GAP,
          key: "columns",
          kind: "columns",
          padding: 0,
          sizing: { mode: "intrinsic" },
        },
      ],
      footer: [
        { component: "footer", key: "dismiss", kind: "component", props: { label: backLabel } },
      ],
    },
  };
}
