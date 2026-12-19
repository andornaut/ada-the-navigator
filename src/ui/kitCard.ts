import type {
  ActionFooterAlign,
  ActionGapSelection,
} from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  type ModalClose,
  type ModalFrameInsets,
  modalFrameRooms,
  type ModalTitleSize,
} from "@andornaut/game-kit/runtime/ui/modalFrame";
import {
  type DomActionGridContext,
  watchRefits,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { mountModalCard } from "@andornaut/game-kit/runtime/web/ui/dom/modalCard";
import {
  createModalFrame,
  type DomModalFrameContext,
  type ModalFrameParts,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { readFrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import type { FooterAction } from "./actionFooter.ts";
import { cardBodyInkTop } from "./cardInk.ts";
import {
  CARD_CLOSE,
  CARD_CONTENT,
  CARD_WIDTH_CAPS,
  type CardSize,
  cardTitleInkOffset,
} from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";
import { fitModalTitle } from "./modalTitle.ts";

/**
 * The footer actions a layout tree mounted in a Kit card's footer: each presentation face's native
 * button, in DOM order (screen order once Kit has arranged them), by its button role.
 */
export function presentedFooterActions(footer: HTMLElement): FooterAction[] {
  return [...footer.children].map((face) => {
    const button = face.querySelector<HTMLButtonElement>("button")!;
    const primary = button.getAttribute("data-ui-button-role") === "primary";
    return { button, role: primary ? "primary" : "secondary" };
  });
}

/** The close X's face and press area as corner rects, in from the card's top and right edges. */
export const KIT_CARD_CLOSE: ModalClose = { face: CARD_CLOSE.art, press: CARD_CLOSE.hit };

const HIDDEN_SIZE = { height: 1, width: 1 };

/**
 * The default footer alignment (art/layout.md "Groups"): a small or medium card centres its row as
 * one group, any count with the primary rightmost; a large card, or a footer with a middle slot
 * such as a pager, keeps auto.
 */
function footerAlign(size: CardSize, middle: boolean): ActionFooterAlign {
  return size !== "large" && !middle ? "centre" : "auto";
}

/** The Kit card width families: CARD_WIDTH_CAPS. */
const KIT_CARD_FAMILIES: Readonly<Record<CardSize, number>> = CARD_WIDTH_CAPS;

export interface KitCardOptions {
  /** Whether the body takes the whole room between the header and footer, however short its
   * content, so the card fills the modal's content height. */
  readonly fill?: boolean;
  /**
   * The footer's alignment. By default a small or medium card without a middle slot centres its
   * row as one group (centre), and a large card or one with a middle slot takes auto, which
   * centres exactly two visible actions as one pair and keeps three or more at the edges. edges
   * keeps the secondary actions at the left edge and the primary at the right whatever their
   * count.
   */
  readonly footerAlign?: ActionFooterAlign;
  /**
   * The Kit grid the footer takes where its actions do not fit one row, in place of the stack:
   * rows of `columns` filled left to right in screen order, the primary last. `from` is the visible
   * action count at which the grid applies even when the row fits. Needs automatic alignment and
   * no middle slot.
   */
  readonly footerGrid?: Pick<DomActionGridContext, "cellWidth" | "columns"> & {
    readonly from?: number;
  };
  /** Opt into a row with the chosen gap when the visible faces fit the footer room. */
  readonly footerRowGap?: (
    context: { readonly width: number },
    visible: readonly ButtonSize[],
  ) => ActionGapSelection | undefined;
  /** The title's font role (data-font-role), where it differs from the heading's. */
  readonly fontRole?: string;
  /**
   * The Kit frame's insets from the card's edges: `bottom` between the card's bottom and the
   * footer, `side` beside the body and footer. Each defaults to CARD_CONTENT.padding.
   */
  readonly insets?: ModalFrameInsets;
  /** The card's element id; unique in the document. */
  readonly id: string;
  /**
   * A shown middle slot in the footer, such as a pager, centred between its pinned actions; its
   * element is a child of the footer, arranged at its returned size.
   */
  readonly middle?: () => { readonly element: HTMLElement; readonly size: ButtonSize } | undefined;
  readonly size: CardSize;
  /**
   * The caller's start content, such as balances: the Kit moves it into the header's start slot
   * before the title, at its max-content size, and the title's clearance on each side becomes the
   * wider of the close X's and the start content's.
   */
  readonly start?: () => HTMLElement | undefined;
  readonly title: string;
  /** The caller's optical title placement, from the measured title and first body ink. */
  readonly titlePlacement?: (measure: {
    readonly firstInkTop: number;
    readonly titleHeight: number;
  }) => Pick<ModalTitleSize, "inkOffset" | "inset">;
}

export interface KitCard {
  /** The full-area frame root; append it to the card's `.ada-modal`. */
  readonly frame: HTMLElement;
  /** The role="dialog" card: the modal layer's dialog, and where data-dialog goes. */
  readonly card: HTMLElement;
  /** The scroll body's content box: append the card's groups here. */
  readonly body: HTMLElement;
  readonly header: HTMLElement;
  readonly title: HTMLElement;
  /**
   * The pinned footer's action group: append each footer button's face here; Kit moves the faces
   * into screen order, which focus follows.
   */
  readonly footer: HTMLElement;
  setSize(size: CardSize): void;
  setTitle(title: string): void;
  /**
   * The height in logical px the last layout left the body between the header and the footer,
   * however much of it the content filled; undefined before the card has laid out.
   */
  bodyRoom(): number | undefined;
  /** Lays the shown card out in its modal; call it after the card shows or its content changes. */
  fit(): void;
  dispose(): void;
}

// The content rect in base px: the modal's padding box less its padding, which holds the safe
// insets, the game area's bands and the screen margin, each edge at its nearest whole px. Where a
// device inset is not a whole base px, such as a 21 CSS px inset at 13/12 CSS px per base px, the
// card reaches less than half a px into it rather than losing a whole px of the body that four
// Shop rows fill (art/layout.md "Shop panes").
function contentRect(modal: HTMLElement, unit: number) {
  const style = getComputedStyle(modal);
  const px = (value: string) => parseFloat(value) || 0;
  const nearest = (value: number) => Math.round(value / unit);
  const left = nearest(px(style.paddingLeft));
  const top = nearest(px(style.paddingTop));
  const right = nearest(modal.clientWidth - px(style.paddingRight));
  const bottom = nearest(modal.clientHeight - px(style.paddingBottom));
  return { height: Math.max(0, bottom - top), width: Math.max(0, right - left), x: left, y: top };
}

/**
 * Ada's placement for a card the Kit builds in a shown `.ada-modal`, such as the update offer
 * card: the modal's content rect, Ada's width families, close X and card metrics, and a refit on
 * view resizes and view scale changes.
 */
export function kitCardPlacement(modal: HTMLElement, size: CardSize) {
  const window = modal.ownerDocument.defaultView;
  return {
    content: () => {
      if (modal.hidden) {
        return undefined;
      }
      const content = contentRect(modal, readViewUnit(modal));
      return content.width === 0 || content.height === 0 ? undefined : content;
    },
    families: KIT_CARD_FAMILIES,
    family: size,
    frame: {
      close: KIT_CARD_CLOSE,
      gap: CARD_CONTENT.gap,
      // The modal's padding already holds the screen margin.
      margin: 0,
      padding: CARD_CONTENT.padding,
    },
    refit:
      window === null
        ? []
        : [
            { target: window, type: "resize" },
            { target: window, type: VIEW_SCALE_EVENT },
          ],
  };
}

/**
 * An Ada card on the Game Kit modal card (mountModalCard): the Kit header with its centred title
 * between the close X's mirrored clearances, the scroll body, and the footer pinned below it with
 * secondary actions at the left and the primary at the right; a sole action, two without a middle
 * slot as one pair, and on a small or medium card any count without a middle slot as one group,
 * centred unless footerAlign is edges. Width families are
 * KIT_CARD_FAMILIES, inside the modal's padding. Ada's modal layer, focus and dismissal stay with
 * the caller; the card refits on view resizes, view scale changes and font loads. The Kit
 * measures the title and body; the two-line title clamp and the title's ink offset from the first
 * body ink are read after each layout and lay the card out again when they change.
 */
export function createKitCard(
  document: Document,
  close: HTMLButtonElement,
  options: KitCardOptions,
  footerActions: () => readonly FooterAction[],
): KitCard {
  const view = createModalFrame(document, {
    cardClassName: "ada-card",
    id: options.id,
    skinClassName: "ada-card-skin",
    title: options.title,
  });
  if (options.fontRole !== undefined) {
    view.title.dataset.fontRole = options.fontRole;
  }
  view.footer.element.classList.add("ada-action-footer");
  // The close X is the card's last child, after the footer in focus order, from creation, so the
  // modal layer can focus it before the first layout places it.
  view.card.append(close);
  let disposed = false;
  // The frame context and parts for this fit, read by the Kit card after content().
  let current:
    { readonly frame: DomModalFrameContext; readonly parts: ModalFrameParts } | undefined;
  // The title's placement from the last layout, which the next one takes.
  let titlePlacement: Pick<ModalTitleSize, "inkOffset" | "inset"> | undefined;
  const frameContext = {
    close: KIT_CARD_CLOSE,
    gap: CARD_CONTENT.gap,
    ...(options.insets === undefined ? {} : { insets: options.insets }),
    // The modal's padding already holds the screen margin.
    margin: 0,
    padding: CARD_CONTENT.padding,
  };
  // The frame fills its containing block: the card's `.ada-modal`, possibly through a host.
  const modalOf = () =>
    (view.element.offsetParent as HTMLElement | null) ?? view.element.parentElement;
  const window = document.defaultView;
  // The Kit card refits on these and on font loads; Ada's listeners, added after its own, then
  // settle the title.
  const refit =
    window === null
      ? []
      : [
          { target: window, type: "resize" },
          { target: window, type: VIEW_SCALE_EVENT },
        ];
  let size = options.size;
  // The middle slot's size the last fit placed, which a footer laid out since can change.
  let placedMiddle: string | undefined;
  const card = mountModalCard(
    {
      content: () => {
        current = undefined;
        const modal = modalOf();
        if (disposed || !modal || view.card.getClientRects().length === 0) {
          return undefined;
        }
        const actions = footerActions();
        const faces = actions.map(({ button }) => button.parentElement!);
        const sizes = view.footer.measure(actions.map(({ button }) => button));
        const visible = sizes.filter((_, index) => !faces[index]!.hidden);
        if (visible.some(({ height, width }) => height === 0 || width === 0)) {
          return undefined;
        }
        const content = contentRect(modal, readViewUnit(modal));
        // A modal without a laid-out room has nothing to place the card in yet.
        if (content.width === 0 || content.height === 0) {
          return undefined;
        }
        const middle = options.middle?.();
        placedMiddle = JSON.stringify(middle?.size);
        const startContent = options.start?.();
        const rowGap = options.footerRowGap?.(
          {
            width: modalFrameRooms({
              ...frameContext,
              content,
              families: KIT_CARD_FAMILIES,
              family: size,
            }).footer,
          },
          visible,
        );
        current = {
          frame: { ...frameContext, content, families: KIT_CARD_FAMILIES, family: size },
          parts: {
            close,
            ...(startContent === undefined ? {} : { start: { content: startContent } }),
            ...(visible.length === 0
              ? {}
              : {
                  footer: {
                    actions: actions.map(({ role }, index) => ({
                      element: faces[index]!,
                      role,
                      size: faces[index]!.hidden ? HIDDEN_SIZE : sizes[index]!,
                    })),
                    context: {
                      align: options.footerAlign ?? footerAlign(size, middle !== undefined),
                      ...(rowGap === undefined
                        ? { gap: "standard" as const }
                        : { axis: "row" as const, gap: rowGap }),
                      press: { margin: 0 },
                      ...(middle === undefined ? {} : { middle }),
                    },
                    ...(options.footerGrid === undefined
                      ? {}
                      : { fallbackGrid: options.footerGrid }),
                  },
                }),
            // A filling body asks for the whole content height, which the Kit caps at its room.
            ...(options.fill ? { body: content.height } : {}),
            ...(titlePlacement === undefined ? {} : { title: titlePlacement }),
          },
        };
        return content;
      },
      families: KIT_CARD_FAMILIES,
      family: options.size,
      frame: frameContext,
      parts: () => current?.parts ?? { close },
      refit,
    },
    view,
  );
  // The whole base px an element's computed height takes, as the Kit measures it.
  const whole = (element: HTMLElement, unit: number) =>
    Math.max(0, Math.ceil((parseFloat(getComputedStyle(element).height) || 0) / unit - 1e-6));
  // After a layout, the title clamp at the title's placed width and the title's ink offset from
  // the first body ink: the placement the next layout takes. True when either changed, or the
  // middle slot measures a size the layout did not place, so the card lays out again.
  const settle = (): boolean => {
    const modal = modalOf();
    if (disposed || !modal || current === undefined) {
      return false;
    }
    const overflow = view.title.dataset.titleOverflow;
    fitModalTitle(view.title);
    const unit = readViewUnit(modal);
    const titleHeight = whole(view.title, unit);
    const footer = current.parts.footer !== undefined;
    const inset = footer ? 0 : CARD_CONTENT.padding;
    const measuredBody = Math.max(0, whole(view.content, unit) - inset);
    const firstInkTop = view.title.textContent?.trim()
      ? (cardBodyInkTop(readFrameAxes(view.content.ownerDocument), unit, view.content) ??
        (footer && measuredBody === 0 ? CARD_CONTENT.gap : undefined))
      : undefined;
    const next =
      firstInkTop === undefined
        ? undefined
        : (options.titlePlacement?.({ firstInkTop, titleHeight }) ?? {
            inkOffset: Math.round(cardTitleInkOffset(firstInkTop, titleHeight)),
          });
    const changed =
      overflow !== view.title.dataset.titleOverflow ||
      JSON.stringify(next) !== JSON.stringify(titlePlacement) ||
      // Until the card has laid out a footer, the Kit shows the footer slot only while it
      // measures the footer's own actions, so a middle slot measured before then reads empty.
      (options.middle !== undefined && JSON.stringify(options.middle()?.size) !== placedMiddle);
    titlePlacement = next;
    return changed;
  };
  const relayout = () => {
    if (settle()) {
      card.fit();
      settle();
    }
  };
  window?.addEventListener("resize", relayout);
  window?.addEventListener(VIEW_SCALE_EVENT, relayout);
  // After the Kit card's own watch on the same card, so the card fits first.
  const stopFontRefits = watchRefits({ triggers: "fonts" }, relayout, view.card);
  const fit = () => {
    if (!disposed) {
      card.fit();
      relayout();
    }
  };
  return {
    body: view.content,
    bodyRoom: () => card.bodyRoom(),
    card: view.card,
    dispose() {
      disposed = true;
      window?.removeEventListener("resize", relayout);
      window?.removeEventListener(VIEW_SCALE_EVENT, relayout);
      stopFontRefits();
      card.dispose();
      view.dispose();
    },
    fit,
    footer: view.footer.element,
    frame: view.element,
    header: view.header,
    setSize(next) {
      size = next;
      card.setFamily(next);
      relayout();
    },
    setTitle: view.setTitle,
    title: view.title,
  };
}
