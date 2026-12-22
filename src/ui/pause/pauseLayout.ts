import { ACTION_GAPS } from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonRole } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { BUTTON_GAP, SPACING } from "../layout/index.ts";
import { readViewUnit } from "../layoutDom/index.ts";

export interface PauseLayoutAction {
  /** The native button, already inside its face (createFooterFace). */
  readonly button: HTMLElement;
  readonly role: ButtonRole;
}

export interface PauseLayout {
  /**
   * Places the actions in one column or two, each listed top to bottom; DOM and keyboard order
   * run down the first column, then down the second. Actions in no column follow the last
   * column's, and the caller keeps them hidden.
   */
  place(columns: readonly (readonly HTMLElement[])[]): void;
  /** Arranges the shown actions, then lets the card take their height (fitCard). */
  fit(fitCard: () => void): void;
  dispose(): void;
}

const STANDARD = ACTION_GAPS.standard;
// Base px a computed width may fall short of its whole width, since layout rounds down to 1/64 px.
const EDGE_SLACK = 0.05;
// A hidden action measures nothing and takes no space, but Kit still checks its size.
const HIDDEN_SIZE = { height: 1, width: 1 };
type PauseLayoutSchema = { column: { props: { readonly column: number }; slots: never } };

/**
 * The Pause and Menu actions in a Kit columns node of one column or two equal columns BUTTON_GAP
 * apart, each a Kit action group stacking its faces STACK_BUTTON_GAP apart at the column's full
 * width, or closer, down to SPACING.rowGap, where the card would otherwise scroll.
 */
export function createPauseLayout(
  document: Document,
  host: HTMLElement,
  actions: readonly PauseLayoutAction[],
): PauseLayout {
  const groups = [0, 1].map(() =>
    createActionGroup(document, { className: "ada-action-footer ada-pause-actions" }),
  );
  for (const { element } of groups) {
    element.dataset.inkTop = "0";
  }
  const roles = new Map(actions.map(({ button, role }) => [button, role]));
  // Each used column's actions in screen order, the unplaced ones at the end of the last.
  let parts: HTMLElement[][] = [actions.map(({ button }) => button)];
  const tree = (count: number) => ({
    children: groups.slice(0, count).map((_, column) => ({
      component: "column" as const,
      key: `column-${column}`,
      kind: "component" as const,
      props: { column },
    })),
    gap: BUTTON_GAP,
    key: "pause-actions",
    kind: "columns" as const,
    padding: 0,
    sizing: { mode: "equal" as const },
  });
  const layout = mountLayout<PauseLayoutSchema>(
    {
      components: {
        column: {
          create: ({ column }) => ({
            dispose() {},
            element: groups[column]!.element,
            slots: {},
            update() {},
          }),
          slots: [],
        },
      },
      host,
    },
    tree(1),
  );
  const columnsNode = groups[0]!.element.parentElement!;
  const shown = (button: HTMLElement) => !button.parentElement!.hidden;
  const place = (columns: readonly (readonly HTMLElement[])[]) => {
    const placed = new Set(columns.flat());
    const unplaced = actions.map(({ button }) => button).filter((button) => !placed.has(button));
    parts = columns.map((column, index) => [
      ...column,
      ...(index === columns.length - 1 ? unplaced : []),
    ]);
    layout.update(tree(parts.length));
    for (const [index, part] of parts.entries()) {
      groups[index]!.element.append(...part.map((button) => button.parentElement!));
    }
  };
  place([actions.map(({ button }) => button)]);
  return {
    dispose() {
      layout.dispose();
      for (const group of groups) {
        group.dispose();
      }
    },
    fit(fitCard) {
      const sizes = parts.map((part, index) => groups[index]!.measure(part));
      // Without a laid-out visible button there is nothing to arrange; the next fit places it.
      if (
        parts.some((part, column) =>
          part.some(
            (button, index) =>
              shown(button) &&
              (sizes[column]![index]!.height === 0 || sizes[column]![index]!.width === 0),
          ),
        )
      ) {
        return;
      }
      // Each column takes its share of the body's width less the gaps, in whole units; a face
      // wider than that widens its column rather than clip. clientWidth rounds to whole CSS px,
      // which can drop a unit at a fractional scale.
      const bodyWidth = parseFloat(
        columnsNode.ownerDocument.defaultView!.getComputedStyle(columnsNode).width,
      );
      const room = Math.floor(bodyWidth / readViewUnit(columnsNode) + EDGE_SLACK);
      const share = Math.max(
        0,
        Math.floor((room - BUTTON_GAP * (parts.length - 1)) / parts.length),
      );
      const widest = Math.max(
        0,
        ...parts.flatMap((part, column) =>
          part.filter(shown).map((button) => sizes[column]![part.indexOf(button)]!.width),
        ),
      );
      const width = Math.max(share, widest);
      // Stacks every column's faces stackGap apart, then lets the card take their height.
      const arrange = (stackGap: number) => {
        for (const [column, part] of parts.entries()) {
          groups[column]!.arrange(
            {
              axis: "stack",
              gap:
                stackGap === STANDARD.stack
                  ? "standard"
                  : { name: "pause-compact", row: STANDARD.row, stack: stackGap },
              press: { margin: 0 },
              stackWidth: "fill",
              variant: "footer",
              width,
            },
            part.map((button, index) => ({
              element: button.parentElement!,
              role: roles.get(button)!,
              size: shown(button) ? sizes[column]![index]! : HIDDEN_SIZE,
            })),
          );
        }
        fitCard();
      };
      arrange(STANDARD.stack);
      // Where the card's scroll body overflows, the gaps shrink toward SPACING.rowGap so every
      // whole face shows.
      const scroll = host.parentElement!;
      const overflow = scroll.scrollHeight - scroll.clientHeight;
      const gaps = Math.max(0, ...parts.map((part) => part.filter(shown).length - 1));
      if (overflow > 0 && gaps > 0) {
        const shortage = Math.ceil(overflow / readViewUnit(columnsNode));
        arrange(
          STANDARD.stack - Math.min(STANDARD.stack - SPACING.rowGap, Math.ceil(shortage / gaps)),
        );
      }
    },
    place,
  };
}
