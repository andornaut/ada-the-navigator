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
import { createModalFrame } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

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

export interface KitCardOptions {
  /** Whether the body takes the whole room between the header and footer, however short its
   * content, so the card fills the modal's content height. */
  readonly fill?: boolean;
  /**
   * The footer's alignment. auto, the default, centres exactly two visible actions without a
   * middle slot as one pair; edges keeps the secondary actions at the left edge and the primary at
   * the right whatever their count.
   */
  readonly footerAlign?: ActionFooterAlign;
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

// Logical px a computed length may read past a whole value: layout snaps to 1/64 CSS px and
// computed styles keep four decimal places, so 38 units at 1.78 px each read 38.00006 and a 28
// line box 28.002.
const EDGE_SLACK = 0.05;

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
 * An Ada card on the Game Kit modal frame: the Kit header with its centred title between the
 * close X's mirrored clearances, the scroll body, and the footer pinned below it with secondary
 * actions at the left and the primary at the right; a sole action, or two without a middle slot
 * as one pair, centred unless footerAlign is edges. Width families are
 * CARD_WIDTH_CAPS, inside the modal's padding. Ada's modal layer, focus and dismissal stay with
 * the caller; the card refits on view resizes.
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
  view.element.style.setProperty("--ui-unit", "var(--ada-unit, 1)");
  if (options.fontRole !== undefined) {
    view.title.dataset.fontRole = options.fontRole;
  }
  view.footer.element.classList.add("ada-action-footer");
  // The close X is the card's last child, after the footer in focus order, from creation, so the
  // modal layer can focus it before the first layout places it.
  view.card.append(close);
  let size = options.size;
  let disposed = false;
  let bodyRoom: number | undefined;
  const fit = () => {
    // The frame fills its containing block: the card's `.ada-modal`, possibly through a host.
    const modal = (view.element.offsetParent as HTMLElement | null) ?? view.element.parentElement;
    if (disposed || !modal || view.card.getClientRects().length === 0) {
      return;
    }
    const actions = footerActions();
    const faces = actions.map(({ button }) => button.parentElement!);
    const sizes = view.footer.measure(actions.map(({ button }) => button));
    const visible = sizes.filter((_, index) => !faces[index]!.hidden);
    if (visible.some(({ height, width }) => height === 0 || width === 0)) {
      return;
    }
    let middle = options.middle?.();
    const unit = readViewUnit(modal);
    const content = contentRect(modal, unit);
    // A modal without a laid-out room has nothing to place the card in yet.
    if (content.width === 0 || content.height === 0) {
      return;
    }
    const context = {
      close: KIT_CARD_CLOSE,
      content,
      families: CARD_WIDTH_CAPS,
      family: size,
      gap: CARD_CONTENT.gap,
      ...(options.insets === undefined ? {} : { insets: options.insets }),
      // The modal's padding already holds the screen margin.
      margin: 0,
      padding: CARD_CONTENT.padding,
    };
    const startContent = options.start?.();
    const parts = (shown: typeof middle) => {
      const rowGap = options.footerRowGap?.({ width: modalFrameRooms(context).footer }, visible);
      return {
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
                  ...(options.footerAlign === undefined ? {} : { align: options.footerAlign }),
                  ...(rowGap === undefined
                    ? { gap: "standard" as const }
                    : { axis: "row" as const, gap: rowGap }),
                  press: { margin: 0 },
                  ...(shown === undefined ? {} : { middle: shown }),
                },
              },
            }),
      };
    };
    // The first pass, with empty title and body, only sets the rooms the title wraps and the
    // content flows at; before it they have no width. The second places them from their heights
    // there, read in the frame's own axes, so a turned page measures the same.
    const whole = (element: HTMLElement) =>
      Math.max(
        0,
        Math.ceil((parseFloat(getComputedStyle(element).height) || 0) / unit - EDGE_SLACK),
      );
    const inset = visible.length > 0 ? 0 : CARD_CONTENT.padding;
    // The title box takes the height the Kit placed it at, so its text's height is read with
    // that released. The content box has no placed height.
    const textHeight = (element: HTMLElement) => {
      element.style.height = "auto";
      try {
        fitModalTitle(element);
        return whole(element);
      } finally {
        element.style.height = "";
      }
    };
    try {
      view.layout(context, { ...parts(middle), body: 0, title: { height: 0 } });
      // Until the card has laid out a footer, the Kit shows the footer slot only while it
      // measures the footer's own actions, so a middle slot measured before then reads empty.
      // The first pass shows the slot, so the middle is measured again for the second.
      middle ??= options.middle?.();
      const measuredBody = Math.max(0, whole(view.content) - inset);
      const titleHeight = textHeight(view.title);
      const firstInkTop = view.title.textContent?.trim()
        ? (cardBodyInkTop(unit, view.content) ??
          (visible.length > 0 && measuredBody === 0 ? CARD_CONTENT.gap : undefined))
        : undefined;
      const titlePlacement =
        firstInkTop === undefined
          ? undefined
          : (options.titlePlacement?.({ firstInkTop, titleHeight }) ?? {
              inkOffset: Math.round(cardTitleInkOffset(firstInkTop, titleHeight)),
            });
      const { units } = view.layout(context, {
        ...parts(middle),
        // A filling body asks for the whole content height, which the Kit caps at its room.
        body: options.fill ? content.height : measuredBody,
        title: { height: titleHeight, ...titlePlacement },
      });
      // The card's height less the body's is its header and footer, which the room keeps.
      bodyRoom = content.height - units.card.height + units.body.height;
    } catch (error) {
      // A room too short for the header and footer keeps the last layout until the view grows.
      if (!(error instanceof RangeError)) {
        throw error;
      }
    }
  };
  const window = document.defaultView;
  window?.addEventListener("resize", fit);
  window?.addEventListener(VIEW_SCALE_EVENT, fit);
  return {
    body: view.content,
    bodyRoom: () => bodyRoom,
    card: view.card,
    dispose() {
      disposed = true;
      window?.removeEventListener("resize", fit);
      window?.removeEventListener(VIEW_SCALE_EVENT, fit);
      view.dispose();
    },
    fit,
    footer: view.footer.element,
    frame: view.element,
    header: view.header,
    setSize(next) {
      size = next;
    },
    setTitle: view.setTitle,
    title: view.title,
  };
}
