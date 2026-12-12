import {
  createUpdateOfferState,
  type UpdateOfferOptions,
  type UpdateOfferState,
} from "@andornaut/game-kit/runtime/web/pwa/dom/launch";

// The in-session update offer: the kit's launch hands over each staged version once
// (onUpdateReady), on whatever screen the player is, and the Kit's update offer card shows it,
// pausing play while it shows. Update now saves through the card's save, then switches to the
// staged build with no download; a dismissal continues play on the active build, and the next
// launch applies the update silently. A failed switch closes the card and play continues. A newer
// staged version replaces the shown one, even while Update now switches.
export const UPDATE_OFFER_OPTIONS: UpdateOfferOptions = {
  failure: "hide",
  offerWhileAccepting: "replace",
  success: "hide",
};

export type UpdateOffer = UpdateOfferState;

export function createUpdateOffer(): UpdateOffer {
  return createUpdateOfferState(UPDATE_OFFER_OPTIONS);
}
