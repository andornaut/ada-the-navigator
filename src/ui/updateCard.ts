import type { UpdateOfferState } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import {
  mountUpdateOfferCard,
  type UpdateOfferCardContext,
} from "@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard";
import type { UpdateOfferText } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";

import { adaActions } from "./actions/index.ts";
import { ADA_TEXT_BUTTON } from "./buttonPresentation.ts";
import { kitCardPlacement } from "./kitCard.ts";
import { createModalLayer } from "./modalLayer.ts";
import { FONT_ROLES } from "./settings/index.ts";

export interface UpdateCardOptions {
  /** The required-resource registry that holds the staged offer while loading. */
  readonly loading: UpdateOfferCardContext["loading"];
  /** The card's words: the Kit's UPDATE_OFFER_TEXT with Gameplay's labels. */
  readonly text: UpdateOfferText;
  /** Called with true as the card opens, before it shows, and with false after it closes. */
  readonly onOpenChange: (open: boolean) => void;
  /** The control that takes the focus as the card closes when its opener is gone. */
  readonly restore: () => HTMLElement | null | undefined;
  /** Settles the game's save before Update now switches builds. */
  readonly save: () => void | PromiseLike<void>;
}

/**
 * The in-session update offer on the Game Kit update offer card (mountUpdateOfferCard), in its own
 * `.ada-modal` over any screen, with Ada's card skin, text buttons and close X. The Kit builds the
 * card and its controls, follows the offer, focuses the card as it opens and restores the focus
 * as it closes; the open card pauses play through onOpenChange. Update now closes the card and
 * releases the pause while the build switches. The Kit opens it pinned: the card stays on top of
 * the modal stack, a card opened while it shows goes beneath it, and the Kit's Back routing on
 * the document's window (interceptPageBack) cancels the offer before any game Back listener while
 * it shows and swallows Back while it switches. The modal dims through the Kit frame's backdrop
 * (MODAL_STYLE `.ada-update-modal`). Styled by Settings' sheet in the same root.
 */
export function createUpdateCard(
  root: HTMLElement,
  actionRoot: HTMLElement,
  options: UpdateCardOptions,
  offer: UpdateOfferState,
) {
  const document = root.ownerDocument;
  const view = document.defaultView;
  if (!view) {
    throw new Error("The update card needs the document's window for page back");
  }
  const modal = document.createElement("div");
  modal.className = "ada-modal ada-update-modal";
  modal.hidden = true;
  root.append(modal);
  const actions = adaActions(actionRoot);
  const releaseActionScope = root === actionRoot ? undefined : actions.share(modal);
  const layer = createModalLayer(modal);
  let open = false;
  const glyph = document.createElement("span");
  glyph.className = "ada-close-glyph";
  const card = mountUpdateOfferCard(
    {
      actions,
      appearance: {
        button: ADA_TEXT_BUTTON,
        close: { className: "ada-close", glyph },
        frame: { cardClassName: "ada-card", skinClassName: "ada-card-skin" },
      },
      back: view,
      card: kitCardPlacement(modal, "small"),
      host: modal,
      id: "ada-card-update",
      layer,
      loading: options.loading,
      pause() {
        open = true;
        modal.hidden = false;
        options.onOpenChange(true);
        return () => {
          open = false;
          modal.hidden = true;
          options.onOpenChange(false);
        };
      },
      restore: options.restore,
      save: options.save,
      text: options.text,
    },
    offer,
  );
  const { frame } = card;
  frame.card.dataset.dialog = "update";
  frame.title.dataset.fontRole = FONT_ROLES.heading;
  frame.footer.element.classList.add("ada-action-footer");
  card.fit();
  return {
    dispose(): void {
      card.dispose();
      layer.dispose();
      releaseActionScope?.();
      modal.remove();
    },
    isOpen: () => open,
  };
}
