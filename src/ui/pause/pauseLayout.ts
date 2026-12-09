import {
  ACTION_GAPS,
  type ActionGapSelection,
  rowWidth,
} from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonRole, ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { mountLayout } from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";

import { SPACING } from "../layout/index.ts";
import { readViewUnit } from "../layoutDom/index.ts";

export interface PauseLayoutAction {
  /** The native button, already inside its face (createFooterFace). */
  readonly button: HTMLElement;
  /** Whether the action sits in the bottom group: Back to title and the primary. */
  readonly bottom: boolean;
  readonly role: ButtonRole;
}

export interface PauseLayout {
  /** Arranges the shown actions, then lets the card take their height (fitCard). */
  fit(fitCard: () => void): void;
  dispose(): void;
}

type Mode = "grid" | "stack";

const STANDARD = ACTION_GAPS.standard;
// A hidden action measures nothing and takes no space, but Kit still checks its size.
const HIDDEN_SIZE = { height: 1, width: 1 };
type PauseLayoutSchema = { group: { props: { readonly part: "bottom" | "top" }; slots: never } };

/**
 * The Pause and Menu actions as two Kit action groups in a Kit layout stack: the top group holds
 * the actions sorted by label, the bottom group Back to title and the primary. Where every face of
 * one stack of equal faces shows in the card's scroll body, with its gaps compacted toward
 * SPACING.rowGap if needed, both groups stack. Otherwise the top group is a Kit grid of two equal
 * columns, and the bottom group's faces span both columns.
 */
export function createPauseLayout(
  document: Document,
  host: HTMLElement,
  actions: readonly PauseLayoutAction[],
): PauseLayout {
  const groups = {
    bottom: createActionGroup(document, { className: "ada-action-footer ada-pause-actions" }),
    top: createActionGroup(document, { className: "ada-action-footer ada-pause-actions" }),
  };
  for (const { element } of Object.values(groups)) {
    element.dataset.inkTop = "0";
  }
  const parts = {
    bottom: actions.filter(({ bottom }) => bottom),
    top: actions.filter(({ bottom }) => !bottom),
  };
  for (const part of ["top", "bottom"] as const) {
    groups[part].element.append(...parts[part].map(({ button }) => button.parentElement!));
  }
  const tree = (gap: number) => ({
    children: (["top", "bottom"] as const).map((part) => ({
      component: "group" as const,
      key: part,
      kind: "component" as const,
      props: { part },
    })),
    gap,
    key: "pause-actions",
    kind: "stack" as const,
    padding: 0,
  });
  const layout = mountLayout<PauseLayoutSchema>(
    {
      components: {
        group: {
          create: ({ part }) => ({
            dispose() {},
            element: groups[part].element,
            slots: {},
            update() {},
          }),
          slots: [],
        },
      },
      host,
    },
    tree(STANDARD.stack),
  );
  const stack = groups.top.element.parentElement!;
  const shown = ({ button }: PauseLayoutAction) => !button.parentElement!.hidden;
  const gapAt = (stackGap: number): ActionGapSelection =>
    stackGap === STANDARD.stack
      ? "standard"
      : { name: "pause-compact", row: STANDARD.row, stack: stackGap };
  // Places both groups in mode at stackGap, sizes in whole units.
  const arrange = (
    mode: Mode,
    stackGap: number,
    sizes: Readonly<Record<"bottom" | "top", readonly ButtonSize[]>>,
  ) => {
    const unit = readViewUnit(stack);
    const room = Math.floor(stack.clientWidth / unit);
    const gap = gapAt(stackGap);
    const shownWidths = (part: "bottom" | "top") =>
      sizes[part].filter((_, index) => shown(parts[part][index]!)).map(({ width }) => width);
    const items = (part: "bottom" | "top", width: number) =>
      parts[part].map(({ button, role }, index) => ({
        element: button.parentElement!,
        role,
        size: shown(parts[part][index]!)
          ? { height: sizes[part][index]!.height, width }
          : HIDDEN_SIZE,
      }));
    layout.update(tree(stackGap));
    if (mode === "stack") {
      // Every face takes the widest face's width.
      const widest = Math.max(0, ...shownWidths("top"), ...shownWidths("bottom"));
      for (const part of ["top", "bottom"] as const) {
        groups[part].arrange(
          {
            axis: "stack",
            gap,
            press: { margin: 0 },
            variant: "footer",
            width: Math.max(widest, room),
          },
          items(part, widest),
        );
      }
      return;
    }
    // Two equal columns of the widest top face; the bottom faces span both.
    const cell = Math.max(0, ...shownWidths("top"));
    const span = rowWidth(gap, [cell, cell]);
    groups.top.arrangeGrid(
      { cellWidth: "content", columns: 2, gap, press: { margin: 0 }, width: Math.max(span, room) },
      items("top", cell),
    );
    groups.bottom.arrange(
      { axis: "stack", gap, press: { margin: 0 }, variant: "footer", width: Math.max(span, room) },
      items("bottom", span),
    );
  };
  // The gaps between shown faces along the card's height in mode.
  const gapsIn = (mode: Mode) => {
    const top = parts.top.filter(shown).length;
    const bottom = parts.bottom.filter(shown).length;
    const rows = mode === "grid" ? Math.ceil(top / 2) : top;
    return Math.max(0, rows - 1) + (rows > 0 && bottom > 0 ? 1 : 0) + Math.max(0, bottom - 1);
  };
  return {
    dispose() {
      layout.dispose();
      groups.top.dispose();
      groups.bottom.dispose();
    },
    fit(fitCard) {
      const sizes = {
        bottom: groups.bottom.measure(parts.bottom.map(({ button }) => button)),
        top: groups.top.measure(parts.top.map(({ button }) => button)),
      };
      // Without a laid-out visible button there is nothing to arrange; the next fit places it.
      if (
        (["top", "bottom"] as const).some((part) =>
          sizes[part].some(
            ({ height, width }, index) =>
              shown(parts[part][index]!) && (height === 0 || width === 0),
          ),
        )
      ) {
        return;
      }
      const scroll = host.parentElement!;
      const view = host.ownerDocument.defaultView!;
      const units = (px: number) => (px > 0 ? Math.ceil(px / readViewUnit(stack)) : 0);
      // In mode at stackGap, the units the card's scroll body overflows by, its bottom inset
      // included, and the units the last faces reach below it: the overflow less the inset, which
      // follows the faces as the body's last content.
      const overflow = (mode: Mode, stackGap: number) => {
        arrange(mode, stackGap, sizes);
        fitCard();
        const over = scroll.scrollHeight - scroll.clientHeight;
        const inset = Number.parseFloat(view.getComputedStyle(host).paddingBottom) || 0;
        return { content: units(over), faces: units(over - inset) };
      };
      // The gap that saves shortage units across mode's gaps, no tighter than SPACING.rowGap.
      const compact = (mode: Mode, shortage: number) =>
        STANDARD.stack -
        Math.min(STANDARD.stack - SPACING.rowGap, Math.ceil(shortage / Math.max(1, gapsIn(mode))));
      // The stack where its faces all show, the grid otherwise; each compacts where it overflows.
      for (const mode of ["stack", "grid"] as const) {
        let fitted = overflow(mode, STANDARD.stack);
        if (fitted.content > 0) {
          fitted = overflow(mode, compact(mode, fitted.content));
        }
        if (fitted.faces === 0) {
          return;
        }
      }
    },
  };
}
