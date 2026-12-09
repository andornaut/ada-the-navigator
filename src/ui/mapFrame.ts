import type { ModalClose } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { edgeOffsets } from "@andornaut/game-kit/runtime/view/playView";
import {
  createModalFrame,
  type ModalFrameView,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { readFrameInsets } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { CARD_CONTENT, SPACING } from "../data/layout.ts";
import { CARD_CLOSE, units } from "./layout/core/index.ts";
import { readViewUnit } from "./layoutDom/index.ts";

/**
 * The CSS property on the frame's card holding the close target's left edge as a length in from
 * the card's right edge, for chrome that ends at the close target.
 */
export const MAP_CLOSE_REACH = "--ada-map-close-reach";

// Logical px a computed length may read past a whole value.
const EDGE_SLACK = 0.05;

export interface MapFrameOptions {
  /** The card's data-dialog name. */
  readonly dialog: string;
  /** The frame root's class, for its stacking order over the HUD. */
  readonly frameClassName: string;
  readonly id: string;
  /** The dialog's accessible name; the map draws its own header. */
  readonly label: string;
}

export interface MapFrame {
  /** The full-area frame root: append it to the controls overlay, and hide it while closed. */
  readonly element: HTMLElement;
  /** The role="dialog" card, holding the field and the close X. */
  readonly card: HTMLElement;
  /** The bleeding body's content box: append the field here. */
  readonly content: HTMLElement;
  /** Lays the shown frame out over the overlay; call it on open and on view changes. */
  fit(): void;
  dispose(): void;
}

/**
 * The close target's corner rect at the page safe rect's top-right corner, the face centred in it
 * as on a card: each edge the larger of the page inset and the safe inset, up to a whole base px.
 */
export function mapCloseGeometry(insets: {
  readonly right: number;
  readonly top: number;
}): Required<ModalClose> {
  const right = Math.ceil(Math.max(SPACING.pageInset, insets.right) - EDGE_SLACK);
  const top = Math.ceil(Math.max(SPACING.pageInset, insets.top) - EDGE_SLACK);
  const { art, hit } = CARD_CLOSE;
  return {
    face: { ...art, x: right + art.x - hit.x, y: top + art.y - hit.y },
    press: { ...hit, x: right, y: top },
  };
}

/**
 * A full-screen map on the Game Kit modal frame: the card covers the controls overlay, the field
 * bleeds under the close X, which the Kit places at the page safe rect's top-right corner, last
 * in focus order. Ada's focus, dismissal and press scope stay with the caller.
 */
export function createMapFrame(
  document: Document,
  close: HTMLElement,
  options: MapFrameOptions,
): MapFrame {
  const view: ModalFrameView = createModalFrame(document, {
    cardClassName: "ada-map-card",
    id: options.id,
    label: options.label,
  });
  view.element.classList.add(options.frameClassName);
  view.element.hidden = true;
  view.card.dataset.dialog = options.dialog;
  view.card.setAttribute("aria-modal", "true");
  // Last in focus order from creation, so focus can reach it before the first layout.
  view.card.append(close);
  return {
    card: view.card,
    content: view.content,
    dispose: view.dispose,
    element: view.element,
    fit() {
      const frame = view.element;
      if (frame.hidden || !frame.isConnected) {
        return;
      }
      const unit = readViewUnit(frame);
      const offsets = edgeOffsets(readFrameInsets(frame.ownerDocument));
      const inset = (side: "right" | "top") => offsets[side] / unit;
      // The card covers the overlay, up to a whole base px past its right and bottom edges.
      const width = Math.ceil(frame.clientWidth / unit - EDGE_SLACK);
      const height = Math.ceil(frame.clientHeight / unit - EDGE_SLACK);
      if (width <= 0 || height <= 0) {
        return;
      }
      const geometry = mapCloseGeometry({ right: inset("right"), top: inset("top") });
      try {
        view.layout(
          {
            bleed: true,
            close: geometry,
            content: { height, width, x: 0, y: 0 },
            gap: CARD_CONTENT.gap,
            margin: 0,
            padding: CARD_CONTENT.padding,
            variant: "fullScreen",
          },
          { body: height, close, scroll: "game" },
        );
      } catch (error) {
        // A view too small for the close target keeps the last layout until it grows.
        if (!(error instanceof RangeError)) {
          throw error;
        }
        return;
      }
      view.card.style.setProperty(MAP_CLOSE_REACH, units(geometry.press.x + geometry.press.width));
    },
  };
}
