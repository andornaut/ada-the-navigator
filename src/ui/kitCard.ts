import type { ModalClose } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { createModalFrame } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

import type { FooterAction } from "./actionFooter.ts";
import { CARD_CLOSE, CARD_CONTENT, CARD_WIDTH_CAPS, type CardSize } from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";

/** The close X's face and press area as corner rects, in from the card's top and right edges. */
export const KIT_CARD_CLOSE: ModalClose = { face: CARD_CLOSE.art, press: CARD_CLOSE.hit };

const HIDDEN_SIZE = { height: 1, width: 1 };

export interface KitCardOptions {
  /** The title's font role (data-font-role), where it differs from the heading's. */
  readonly fontRole?: string;
  /** The card's element id; unique in the document. */
  readonly id: string;
  readonly size: CardSize;
  readonly title: string;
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
  /** The pinned footer's action group: append each footer button's face here in focus order. */
  readonly footer: HTMLElement;
  setSize(size: CardSize): void;
  setTitle(title: string): void;
  /** Lays the shown card out in its modal; call it after the card shows or its content changes. */
  fit(): void;
  dispose(): void;
}

// The content rect in base px: the modal's padding box less its padding, which holds the safe
// insets, the game area's bands and the screen margin.
function contentRect(modal: HTMLElement, unit: number) {
  const style = getComputedStyle(modal);
  const left = Math.ceil(parseFloat(style.paddingLeft) / unit);
  const top = Math.ceil(parseFloat(style.paddingTop) / unit);
  const right = Math.floor((modal.clientWidth - parseFloat(style.paddingRight)) / unit);
  const bottom = Math.floor((modal.clientHeight - parseFloat(style.paddingBottom)) / unit);
  return { height: Math.max(0, bottom - top), width: Math.max(0, right - left), x: left, y: top };
}

/**
 * An Ada card on the Game Kit modal frame: the Kit header with its centred title between the
 * close X's mirrored clearances, the scroll body, and the footer pinned below it with secondary
 * actions at the left, the primary at the right and a sole action centred. Width families are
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
  let size = options.size;
  let disposed = false;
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
    const unit = readViewUnit(modal);
    const context = {
      close: KIT_CARD_CLOSE,
      content: contentRect(modal, unit),
      families: CARD_WIDTH_CAPS,
      family: size,
      gap: CARD_CONTENT.gap,
      // The modal's padding already holds the screen margin.
      margin: 0,
      padding: CARD_CONTENT.padding,
    };
    const parts = {
      close,
      ...(visible.length === 0
        ? {}
        : {
            footer: {
              actions: actions.map(({ role }, index) => ({
                element: faces[index]!,
                role,
                size: faces[index]!.hidden ? HIDDEN_SIZE : sizes[index]!,
              })),
              context: { gap: "standard" as const, press: { margin: 0 } },
            },
          }),
    };
    // The first pass sets the rooms the title wraps and the content flows at. The second places
    // them from their laid-out heights, read in the frame's own axes so a turned page measures
    // the same.
    view.layout(context, parts);
    const whole = (element: HTMLElement) =>
      Math.max(0, Math.ceil(parseFloat(getComputedStyle(element).height) / unit - 1e-6));
    const inset = parts.footer ? 0 : CARD_CONTENT.padding;
    view.layout(context, {
      ...parts,
      body: Math.max(0, whole(view.content) - inset),
      title: { height: whole(view.title) },
    });
  };
  const window = document.defaultView;
  window?.addEventListener("resize", fit);
  window?.addEventListener(VIEW_SCALE_EVENT, fit);
  return {
    body: view.content,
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
