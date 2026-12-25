import type { createPauseCards, PauseState } from "../../ui/pause/index.ts";

type PauseCards = ReturnType<typeof createPauseCards>;

/**
 * The cards with each frame's view held back while they are closed: a closed card shows none of
 * it, so it takes only the latest as it opens. The view's Map is then built only when the cards
 * read it, not every frame of flight.
 */
export function pauseWhenShown(cards: PauseCards): PauseCards {
  let pending: PauseState | undefined;
  const sync = () => {
    if (pending) {
      const view = pending;
      pending = undefined;
      cards.setState(view);
    }
  };
  return {
    ...cards,
    open: () => {
      sync();
      cards.open();
    },
    openContextQuests: (...args) => {
      sync();
      return cards.openContextQuests(...args);
    },
    openMap: () => {
      sync();
      cards.openMap();
    },
    openMenu: (...args) => {
      sync();
      cards.openMenu(...args);
    },
    openQuest: (...args) => {
      sync();
      cards.openQuest(...args);
    },
    openQuests: (...args) => {
      sync();
      cards.openQuests(...args);
    },
    restorePaused: (opener) => {
      sync();
      cards.restorePaused(opener);
    },
    setState: (view) => {
      pending = undefined;
      if (cards.isOpen()) {
        cards.setState(view);
      } else {
        pending = view;
      }
    },
  };
}
