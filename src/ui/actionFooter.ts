import type { ActionEdge } from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  ACTION_CLASS,
  type ActionGroupFit,
  type ActionGroupView,
  createActionGroup,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

import { units } from "./layout/index.ts";
import { readViewUnit } from "./layoutDom/index.ts";
import type { ButtonRole } from "./modal.ts";

/** One footer action: its native button, whose parent is its face in the footer. */
export interface FooterAction {
  readonly button: HTMLElement;
  /** A paging action's pinned edge, whatever the count: Previous at the start, Next at the end. */
  readonly edge?: ActionEdge;
  readonly role: ButtonRole;
}

/** An element's content width in whole logical px: its width less its padding. */
export function innerRoom(element: HTMLElement): number {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  const inner =
    element.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0);
  return Math.floor(inner / readViewUnit(element) + 1e-3);
}

/**
 * A face for a native button that has no presentation wrapper of its own. It carries the Kit's
 * action class from the start, so a face added since its group's last arrangement measures at
 * max-content rather than at the group's width.
 */
export function createFooterFace(button: HTMLElement): HTMLElement {
  const face = button.ownerDocument.createElement("div");
  face.className = `ada-footer-face ${ACTION_CLASS}`;
  face.append(button);
  return face;
}

/** The Kit action group of an Ada action row: its faces skinned as footer faces. */
export function createFooterGroup(document: Document, className?: string): ActionGroupView {
  const group = createActionGroup(document, {
    className: ["ada-action-footer", className].filter(Boolean).join(" "),
  });
  group.element.dataset.inkTop = "0";
  return group;
}

/** A row of faces, each its button's size, stacking at one width when the row does not fit. */
export const FOOTER_ROW = {
  axis: "auto",
  gap: "standard",
  press: { margin: 0 },
  stackWidth: "content",
  variant: "footer",
} as const;

/** A content-sized stack: each face the widest face's width, STACK_BUTTON_GAP apart. */
export const CONTENT_STACK = {
  axis: "stack",
  gap: "standard",
  press: { margin: 0 },
  stackWidth: "content",
  variant: "group",
} as const;

/**
 * A content-sized stack's room: its region's room, read while the group holds its widest face's
 * natural width so a content-sized parent can take it, at most that width, so the group is as wide
 * as its widest face; a face wider than the region wraps at it.
 */
export function stackRoom(
  group: HTMLElement,
  region: () => number,
): (shown: readonly ButtonSize[]) => number {
  return (shown) => {
    const widest = Math.max(0, ...shown.map(({ width }) => width));
    group.style.width = units(widest);
    try {
      return Math.min(region(), widest);
    } finally {
      group.style.removeProperty("width");
    }
  };
}

/** A fitted Ada action row: its group's element, fit and disposal of both. */
export function fittedFooter(group: ActionGroupView, fit: ActionGroupFit) {
  return {
    dispose() {
      fit.dispose();
      group.dispose();
    },
    element: group.element,
    fit() {
      fit.fit();
    },
  };
}
