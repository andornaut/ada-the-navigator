import type { ButtonRole } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { BUTTON_GAP } from "../layout/index.ts";
import { readViewUnit } from "../layoutDom/index.ts";
import type { PauseColumn } from "../pause.ts";

export interface PauseLayoutAction {
  /** The native button, already inside its face (createFooterFace). */
  readonly button: HTMLElement;
  readonly column: PauseColumn;
  readonly role: ButtonRole;
}

export interface PauseLayout {
  /** Arranges the shown actions, then lets the card take their height (fitCard). */
  fit(fitCard: () => void): void;
  dispose(): void;
}

const COLUMNS = ["left", "right"] as const;
// A hidden action measures nothing and takes no space, but Kit still checks its size.
const HIDDEN_SIZE = { height: 1, width: 1 };
type PauseLayoutSchema = { column: { props: { readonly column: PauseColumn }; slots: never } };

/**
 * The Pause and Menu actions in a Kit columns node of two equal columns BUTTON_GAP apart, each a
 * Kit action group stacking its faces STACK_BUTTON_GAP apart at the column's full width. DOM and
 * keyboard order run down the left column, then down the right.
 */
export function createPauseLayout(
  document: Document,
  host: HTMLElement,
  actions: readonly PauseLayoutAction[],
): PauseLayout {
  const groups = {
    left: createActionGroup(document, { className: "ada-action-footer ada-pause-actions" }),
    right: createActionGroup(document, { className: "ada-action-footer ada-pause-actions" }),
  };
  const parts = {
    left: actions.filter(({ column }) => column === "left"),
    right: actions.filter(({ column }) => column === "right"),
  };
  for (const column of COLUMNS) {
    groups[column].element.dataset.inkTop = "0";
    groups[column].element.append(...parts[column].map(({ button }) => button.parentElement!));
  }
  const layout = mountLayout<PauseLayoutSchema>(
    {
      components: {
        column: {
          create: ({ column }) => ({
            dispose() {},
            element: groups[column].element,
            slots: {},
            update() {},
          }),
          slots: [],
        },
      },
      host,
    },
    {
      children: COLUMNS.map((column) => ({
        component: "column" as const,
        key: column,
        kind: "component" as const,
        props: { column },
      })),
      gap: BUTTON_GAP,
      key: "pause-actions",
      kind: "columns",
      padding: 0,
      sizing: { mode: "equal" },
    },
  );
  const columns = groups.left.element.parentElement!;
  const shown = ({ button }: PauseLayoutAction) => !button.parentElement!.hidden;
  return {
    dispose() {
      layout.dispose();
      groups.left.dispose();
      groups.right.dispose();
    },
    fit(fitCard) {
      const sizes = {
        left: groups.left.measure(parts.left.map(({ button }) => button)),
        right: groups.right.measure(parts.right.map(({ button }) => button)),
      };
      // Without a laid-out visible button there is nothing to arrange; the next fit places it.
      if (
        COLUMNS.some((column) =>
          sizes[column].some(
            ({ height, width }, index) =>
              shown(parts[column][index]!) && (height === 0 || width === 0),
          ),
        )
      ) {
        return;
      }
      // Each column takes half the body's width less the gap, in whole units; a face wider than
      // that widens its column rather than clip.
      const room = Math.floor(columns.clientWidth / readViewUnit(columns));
      const half = Math.max(0, Math.floor((room - BUTTON_GAP) / 2));
      const widest = Math.max(
        0,
        ...COLUMNS.flatMap((column) =>
          sizes[column]
            .filter((_, index) => shown(parts[column][index]!))
            .map(({ width }) => width),
        ),
      );
      const width = Math.max(half, widest);
      for (const column of COLUMNS) {
        groups[column].arrange(
          {
            axis: "stack",
            gap: "standard",
            press: { margin: 0 },
            stackWidth: "fill",
            variant: "footer",
            width,
          },
          parts[column].map((action, index) => ({
            element: action.button.parentElement!,
            role: action.role,
            size: shown(action) ? sizes[column][index]! : HIDDEN_SIZE,
          })),
        );
      }
      fitCard();
    },
  };
}
