import {
  createModalLayer as createPublishedModalLayer,
  type ModalLayer,
  type ModalOptions,
  type ModalStack,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";

import { enterPressView } from "./actions/index.ts";
import { adaForegroundInput } from "./foregroundInput.ts";

/** A card's Kit modal options, and whether it opens beside live play. */
export interface CardOptions extends ModalOptions {
  /** The card shares the stack beside live play, such as a Station or conversation card; omitted, it pauses play. */
  readonly besidePlay?: boolean;
}

/** A card layer on the shared Kit modal stack, opening Ada's cards. */
export interface CardLayer extends ModalLayer {
  open(options: CardOptions, dialog: HTMLElement): () => void;
}

interface SharedLayer {
  /** The open dialogs whose cards opened beside live play. */
  readonly besidePlay: Set<HTMLElement>;
  readonly stack: ModalStack;
  users: number;
}
const parents = new WeakMap<HTMLElement, SharedLayer>();

/** Takes a use of the Kit modal stack over parent, creating it on first use. */
function acquire(parent: HTMLElement): SharedLayer {
  let shared = parents.get(parent);
  if (!shared) {
    shared = {
      besidePlay: new Set(),
      stack: createPublishedModalLayer(parent, adaForegroundInput(parent.ownerDocument), {
        drawOrder: "stack",
      }),
      users: 0,
    };
    parents.set(parent, shared);
  }
  shared.users++;
  return shared;
}

/** Gives back a use, and disposes the Kit stack once no card layer or holder uses it. */
function release(parent: HTMLElement, shared: SharedLayer): void {
  if (--shared.users === 0) {
    shared.stack.dispose();
    parents.delete(parent);
  }
}

/**
 * The Kit modal stack over parent, the overlay holding the game's `.ada-modal` layers, held until
 * the returned release: the card layers over parent share it, and its holder reads and follows
 * the open cards (ModalStack isOpen and subscribe, and pausesPlay).
 */
export function holdModalStack(parent: HTMLElement): {
  /** Whether an open card pauses play: one not opened beside live play. */
  readonly pausesPlay: () => boolean;
  readonly release: () => void;
  readonly stack: ModalStack;
} {
  const shared = acquire(parent);
  let held = true;
  return {
    pausesPlay: () => shared.stack.dialogs().some((dialog) => !shared.besidePlay.has(dialog)),
    release() {
      if (held) {
        held = false;
        release(parent, shared);
      }
    },
    stack: shared.stack,
  };
}

/**
 * A card layer on the Kit modal stack shared by root's modal siblings: the stack sets their draw
 * order, focus, pinning and covered dim. Each open card also enters Ada's press view, pinned as
 * the card is, so press gating follows the same stack.
 */
export function createModalLayer(root: HTMLElement): CardLayer {
  const parent = root.parentElement ?? root;
  const shared = acquire(parent);
  const opened = new Set<{ close: () => void; dialog: HTMLElement; release: () => void }>();
  let disposed = false;
  return {
    back: () => !disposed && shared.stack.back(),
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      // The last use's Kit dispose clears the stack without restoring the focus.
      const last = shared.users === 1;
      for (const entry of [...opened]) {
        opened.delete(entry);
        entry.release();
        if (!last) {
          entry.close();
        }
        shared.besidePlay.delete(entry.dialog);
      }
      release(parent, shared);
    },
    open({ besidePlay, ...modalOptions }, dialog) {
      if (disposed) {
        return () => {};
      }
      const releasePress = enterPressView(
        parent,
        dialog,
        modalOptions.live,
        modalOptions.close ? { backdrop: root, close: modalOptions.close } : undefined,
        { pinned: modalOptions.pinned === true },
      );
      // Recorded before the Kit stack notifies its holder of the opening card, and kept until
      // the card has left the stack.
      if (besidePlay === true) {
        shared.besidePlay.add(dialog);
      }
      let close: () => void;
      try {
        close = shared.stack.open(modalOptions, dialog);
      } catch (error) {
        releasePress();
        shared.besidePlay.delete(dialog);
        throw error;
      }
      const entry = { close, dialog, release: releasePress };
      opened.add(entry);
      return () => {
        if (opened.delete(entry)) {
          releasePress();
          close();
          shared.besidePlay.delete(dialog);
        }
      };
    },
  };
}
