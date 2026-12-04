import { ACTION_GAPS, type ActionEdge } from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";
import type { ButtonRole } from "./modal.ts";

/** One footer action: its native button, whose parent is its face in the footer. */
export interface FooterAction {
  readonly button: HTMLElement;
  /** A paging action's pinned edge, whatever the count: Previous at the start, Next at the end. */
  readonly edge?: ActionEdge;
  readonly role: ButtonRole;
}

export interface ActionFooterOptions {
  readonly className?: string;
  /**
   * A shown middle slot, such as a pager, centred between the pinned edges; its element is a
   * direct child of the footer, already arranged at size. Undefined leaves the row unpinned.
   */
  readonly middle?: () => { readonly element: HTMLElement; readonly size: ButtonSize } | undefined;
  /**
   * The width in logical px the row may take before it stacks. Undefined takes the parent's
   * width; a footer that sizes its parent, such as one in a max-content panel, passes its own.
   */
  readonly room?: () => number;
  /** Whether the footer is on screen, so its buttons measure. */
  readonly shown: () => boolean;
}

export interface ActionFooter {
  readonly element: HTMLElement;
  /** Measures and arranges the shown footer; call it after the footer shows or a label changes. */
  fit(): void;
  dispose(): void;
}

const HIDDEN_SIZE = { height: 1, width: 1 };

/** A face for a native button that has no presentation wrapper of its own. */
export function createFooterFace(button: HTMLElement): HTMLElement {
  const face = button.ownerDocument.createElement("div");
  face.className = "ada-footer-face";
  face.append(button);
  return face;
}

/**
 * A card footer on the Game Kit action group: secondary actions at the left, the primary at the
 * right, and a sole action or a pair of two without a middle slot or a pinned edge centred, each
 * face as wide as its button and the standard gap apart.
 * The footer is as wide as its row, so the card body centres it; with a middle slot or a pinned
 * edge it fills its parent, the slot centred between the pinned edges. A row wider than the footer's parent stacks
 * the faces at one width. Press areas are the faces. The caller appends each button's face to
 * element and Kit moves the faces into screen order, which focus follows; the footer follows view
 * resizes, and the caller fits it when it shows.
 */
export function createActionFooter(
  document: Document,
  options: ActionFooterOptions,
  actions: () => readonly FooterAction[],
): ActionFooter {
  const group = createActionGroup(document, {
    className: ["ada-action-footer", options.className].filter(Boolean).join(" "),
  });
  const { element } = group;
  element.dataset.inkTop = "0";
  element.style.setProperty("--ui-unit", "var(--ada-unit, 1)");
  const fit = () => {
    if (!options.shown()) {
      return;
    }
    const current = actions();
    const faces = current.map(({ button }) => button.parentElement!);
    const sizes = group.measure(current.map(({ button }) => button));
    const visible = sizes.filter((_, index) => !faces[index]!.hidden);
    // Without a laid-out visible button there is nothing to arrange; the next fit places it.
    if (visible.length === 0 || visible.some(({ height, width }) => height === 0 || width === 0)) {
      return;
    }
    const row =
      visible.reduce((sum, size) => sum + size.width, 0) +
      ACTION_GAPS.standard.row * Math.max(0, visible.length - 1);
    const widest = Math.max(0, ...visible.map((size) => size.width));
    const parent = element.parentElement;
    const room =
      options.room?.() ?? (parent ? Math.floor(parent.clientWidth / readViewUnit(parent)) : row);
    const middle = options.middle?.();
    // A middle slot or a shown pinned edge fills the parent; otherwise the footer is as wide as
    // its row.
    const fills =
      middle !== undefined ||
      current.some(({ edge }, index) => edge !== undefined && !faces[index]!.hidden);
    group.arrange(
      {
        gap: "standard",
        ...(middle ? { middle } : {}),
        press: { margin: 0 },
        variant: "footer",
        // A face wider than the room overflows it rather than failing the layout.
        width: fills
          ? Math.max(widest, middle?.size.width ?? 0, room)
          : Math.max(widest, Math.min(row, room)),
      },
      current.map(({ edge, role }, index) => ({
        ...(edge === undefined ? {} : { edge }),
        element: faces[index]!,
        role,
        // A hidden action measures nothing and takes no space, but Kit still checks its size.
        size: faces[index]!.hidden ? HIDDEN_SIZE : sizes[index]!,
      })),
    );
  };
  const view = document.defaultView;
  view?.addEventListener("resize", fit);
  view?.addEventListener(VIEW_SCALE_EVENT, fit);
  return {
    dispose() {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener(VIEW_SCALE_EVENT, fit);
      group.dispose();
    },
    element,
    fit,
  };
}
