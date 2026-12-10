import {
  createUpdateOfferState,
  type UpdateOfferOptions,
  type UpdateOfferSnapshot,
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

/** The page's required loading as the update card waits for it: whether it is done, and changes. */
export interface UpdateOfferReadiness {
  readonly ready: () => boolean;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * offer as the update card follows it: an offer staged while required loading runs stays hidden
 * until that loading finishes, so the card opens only once the player can see and press it. A
 * switch Update now started stays visible to the card, which keeps Back swallowed meanwhile.
 */
export function holdUpdateOffer(readiness: UpdateOfferReadiness, offer: UpdateOffer): UpdateOffer {
  const held = (snapshot: UpdateOfferSnapshot): UpdateOfferSnapshot =>
    snapshot.visible && !snapshot.accepting && !readiness.ready()
      ? { ...snapshot, visible: false }
      : snapshot;
  return {
    accept: (save) => offer.accept(save),
    current: () => held(offer.current()),
    dismiss: () => offer.dismiss(),
    dispose: () => offer.dispose(),
    offer: (next) => offer.offer(next),
    subscribe(listener) {
      let shown: boolean | undefined;
      const tell = (snapshot: UpdateOfferSnapshot) => {
        shown = snapshot.visible;
        listener(snapshot);
      };
      const stopOffer = offer.subscribe((snapshot) => tell(held(snapshot)));
      const stopReady = readiness.subscribe(() => {
        const snapshot = held(offer.current());
        if (snapshot.visible !== shown) {
          tell(snapshot);
        }
      });
      return () => {
        stopOffer();
        stopReady();
      };
    },
  };
}
