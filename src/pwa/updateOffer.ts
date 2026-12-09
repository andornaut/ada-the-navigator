import {
  createUpdateOfferState,
  type UpdateOfferOptions,
  type UpdateOfferState,
} from "@andornaut/game-kit/runtime/web/pwa/dom/launch";

// The in-session update offer: the kit's launch hands over each staged version once
// (onUpdateReady), on whatever screen the player is, and the game draws its Update now card,
// which pauses play while it shows. Update now saves, then switches to the staged build with no
// download; a dismissal continues play on the active build, and the next launch applies the
// update silently. A failed switch closes the card and play continues. A newer staged version
// replaces the shown one, even while Update now switches.
export const UPDATE_OFFER_OPTIONS: UpdateOfferOptions = {
  failure: "hide",
  offerWhileAccepting: "replace",
  success: "hide",
};

// The kit's update offer state with Update now bound to the game's save.
export type UpdateOffer = Omit<UpdateOfferState, "accept"> & { accept(): void };

export function createUpdateOffer(save: () => void | PromiseLike<void>): UpdateOffer {
  const state = createUpdateOfferState(UPDATE_OFFER_OPTIONS);
  return { ...state, accept: () => state.accept(save) };
}
