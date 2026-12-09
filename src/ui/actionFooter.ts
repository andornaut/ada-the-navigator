import type { ActionEdge } from "@andornaut/game-kit/runtime/ui/actionGroup";
import {
  ACTION_CLASS,
  type ActionGroupFit,
  type ActionGroupView,
  createActionGroup,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

import type { ButtonRole } from "./modal.ts";

/** One footer action: its native button, whose parent is its face in the footer. */
export interface FooterAction {
  readonly button: HTMLElement;
  /** A paging action's pinned edge, whatever the count: Previous at the start, Next at the end. */
  readonly edge?: ActionEdge;
  readonly role: ButtonRole;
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
