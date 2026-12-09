import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";
import {
  ACTION_GAPS,
  type ActionEdge,
  type ActionGap,
} from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  ACTION_CLASS,
  ACTION_MEASURING_ATTRIBUTE,
  createActionGroup,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

import { units } from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";
import type { ButtonRole } from "./modal.ts";

/** One footer action: its native button, whose parent is its face in the footer. */
export interface FooterAction {
  readonly button: HTMLElement;
  /** A paging action's pinned edge, whatever the count: Previous at the start, Next at the end. */
  readonly edge?: ActionEdge;
  readonly role: ButtonRole;
}

/** A footer's own arrangement of its measured faces in its room. */
export interface FooterArrangement {
  /** "stack" stacks the faces whatever the room; "auto", the default, only when they do not fit. */
  readonly axis?: "auto" | "stack";
  /** The row and stack gaps; undefined takes the standard gaps. */
  readonly gap?: ActionGap;
  /** Each face's size, in the actions' order; undefined keeps the measured sizes. */
  readonly sizes?: readonly ButtonSize[];
}

export interface ActionFooterOptions {
  /**
   * The footer's own arrangement from each face's measured size (hidden ones included), its room,
   * and heightAt, which measures a face's height at a width, its label wrapping there. Undefined
   * keeps the measured sizes and stacks only when the row does not fit.
   */
  readonly arrange?: (
    measured: readonly ButtonSize[],
    room: number,
    heightAt: (index: number, width: number) => number,
  ) => FooterArrangement;
  readonly className?: string;
  /** Whether the footer always takes its room across, a sole action or pair centred in it. */
  readonly fill?: boolean;
  /**
   * A shown middle slot, such as a pager, centred between the pinned edges; its element is a
   * direct child of the footer, already arranged at size. Undefined leaves the row unpinned.
   */
  readonly middle?: () => { readonly element: HTMLElement; readonly size: ButtonSize } | undefined;
  /**
   * The width in logical px the row may take before it stacks, with the shown faces measured.
   * Undefined takes the parent's width.
   */
  readonly room?: (shownSizes: readonly ButtonSize[]) => number;
  /** Whether the footer is on screen, so its buttons measure. */
  readonly shown: () => boolean;
  /** Whether a stack's faces take the room across rather than the widest face's width. */
  readonly stackFill?: boolean;
  /**
   * Whether the faces always stack as a content-sized group: each the widest face's width, at most
   * the room, STACK_BUTTON_GAP apart, and the group as wide as its faces. The room is read while
   * the group holds its widest face's natural width, so a content-sized parent can take it.
   */
  readonly stack?: boolean;
  /**
   * Whether a face wider than the room takes the room across, its label wrapping, at the height
   * it measures there; otherwise it overflows the room.
   */
  readonly wrap?: boolean;
}

export interface ActionFooter {
  readonly element: HTMLElement;
  /** Measures and arranges the shown footer; call it after the footer shows or a label changes. */
  fit(): void;
  dispose(): void;
}

const HIDDEN_SIZE = { height: 1, width: 1 };

/** An element's content width in whole logical px: its width less its padding. */
export function innerRoom(element: HTMLElement): number {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element);
  const inner =
    element.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0);
  return Math.floor(inner / readViewUnit(element) + 1e-3);
}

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
 * The footer is as wide as its row, so the card body centres it; with a middle slot, a pinned
 * edge or the fill option it fills its parent, the slot centred between the pinned edges. A row
 * wider than the footer's parent stacks the faces at one width. A footer with its own
 * arrangement sets its faces' sizes, gaps and axis from their measured sizes. A stack option
 * makes it Kit's content-sized vertical stack instead, its faces wrapping at the room. Press areas
 * are the faces. The caller appends each button's face to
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
  // A face's height at width logical px, its label wrapping there: its button measured as Kit
  // measures it, with the face held at that width.
  const heightAt = (button: HTMLElement, width: number): number => {
    const face = button.parentElement!;
    const unit = readViewUnit(element);
    element.setAttribute(ACTION_MEASURING_ATTRIBUTE, "");
    face.style.width = units(width);
    try {
      const style = document.defaultView!.getComputedStyle(button);
      const length = (value: string) => parseFloat(value) || 0;
      const height =
        length(style.height) +
        (style.boxSizing === "border-box"
          ? 0
          : length(style.paddingTop) +
            length(style.paddingBottom) +
            length(style.borderTopWidth) +
            length(style.borderBottomWidth));
      // A rounding allowance keeps an exact length from rounding up a whole unit, as Kit's does.
      return Math.max(1, Math.ceil(height / unit - 1e-6));
    } finally {
      face.style.removeProperty("width");
      element.removeAttribute(ACTION_MEASURING_ATTRIBUTE);
    }
  };
  const fit = () => {
    if (!options.shown()) {
      return;
    }
    const current = actions();
    const faces = current.map(({ button }) => button.parentElement!);
    // A face added since the last arrangement measures at max-content as Kit's actions do, not
    // at the group's last arranged width.
    for (const face of faces) {
      face.classList.add(ACTION_CLASS);
    }
    const measured = group.measure(current.map(({ button }) => button));
    // Without a laid-out visible button there is nothing to arrange; the next fit places it.
    const shownSizes = measured.filter((_, index) => !faces[index]!.hidden);
    if (
      shownSizes.length === 0 ||
      shownSizes.some(({ height, width }) => height === 0 || width === 0)
    ) {
      return;
    }
    const parent = element.parentElement;
    if (options.stack) {
      element.style.width = units(Math.max(...shownSizes.map((size) => size.width)));
    }
    const room =
      options.room?.(shownSizes) ??
      (parent
        ? Math.floor(parent.clientWidth / readViewUnit(parent))
        : shownSizes.reduce((sum, size) => sum + size.width, 0) +
          ACTION_GAPS.standard.row * Math.max(0, shownSizes.length - 1));
    if (options.stack) {
      element.style.removeProperty("width");
    }
    const wrapped = measured.map((size, index) =>
      (options.wrap || options.stack) && !faces[index]!.hidden && size.width > room
        ? { height: heightAt(current[index]!.button, room), width: room }
        : size,
    );
    const arrangement = options.arrange?.(wrapped, room, (index, width) =>
      heightAt(current[index]!.button, width),
    );
    const sizes = arrangement?.sizes ?? wrapped;
    const gap = arrangement?.gap ?? ACTION_GAPS.standard;
    const visible = sizes.filter((_, index) => !faces[index]!.hidden);
    const row =
      visible.reduce((sum, size) => sum + size.width, 0) +
      gap.row * Math.max(0, visible.length - 1);
    const widest = Math.max(0, ...visible.map((size) => size.width));
    const middle = options.middle?.();
    // A filling footer, a middle slot or a shown pinned edge takes the room; otherwise the footer
    // is as wide as its row.
    const fills =
      options.fill === true ||
      middle !== undefined ||
      current.some(({ edge }, index) => edge !== undefined && !faces[index]!.hidden);
    group.arrange(
      options.stack
        ? {
            axis: "stack",
            gap: "standard",
            press: { margin: 0 },
            stackWidth: "content",
            variant: "group",
            width: widest,
          }
        : {
            axis: arrangement?.axis ?? "auto",
            gap: arrangement?.gap ?? "standard",
            ...(middle ? { middle } : {}),
            press: { margin: 0 },
            stackWidth: options.stackFill ? "fill" : "content",
            variant: "footer",
            // A face wider than the room overflows it rather than failing the layout.
            width: fills
              ? Math.max(widest, middle?.size.width ?? 0, room)
              : clampFromMinimum(widest, room, row),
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
