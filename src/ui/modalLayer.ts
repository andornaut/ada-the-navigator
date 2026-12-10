import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import {
  createModalLayer as createPublishedModalLayer,
  type ModalLayer,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";

import { enterPressView } from "./actions/index.ts";
import { adaForegroundInput } from "./foregroundInput.ts";

/** One card open on the published layer, in its stack order. */
interface StackEntry {
  readonly dialog: HTMLElement;
  /** Enters the card's press view and opens it on the published layer. */
  readonly enter: () => void;
  /** Leaves the card's press view. */
  release: () => void;
  /** Closes the card on the published layer. */
  close: () => void;
  readonly pinned: boolean;
  readonly root: HTMLElement;
}

interface SharedLayer {
  readonly entries: StackEntry[];
  readonly layer: ModalLayer;
  readonly parent: HTMLElement;
  users: number;
}
const parents = new WeakMap<HTMLElement, SharedLayer>();

export interface ModalLayerOptions {
  /** The card stays at the top of the stack: a card opened while it shows goes beneath it. */
  readonly pinned?: boolean;
}

/**
 * Moves root to its draw place in the stack: the overlay's last child, or directly beneath the
 * lowest pinned card. Draw order follows the stack alone; a moved root keeps its focused element.
 */
function place(shared: SharedLayer, root: HTMLElement, pinned: boolean): void {
  const { parent } = shared;
  if (root === parent) {
    return;
  }
  const below = pinned
    ? null
    : (shared.entries.find((entry) => entry.pinned && entry.root !== root)?.root ?? null);
  const placed =
    root.parentElement === parent &&
    (below ? root.nextElementSibling === below : parent.lastElementChild === root);
  if (placed) {
    return;
  }
  const document = root.ownerDocument;
  const active = document.activeElement;
  parent.insertBefore(root, below);
  if (active && root.contains(active) && document.activeElement !== active) {
    focusTarget(active as HTMLElement);
  }
}

function leave(entry: StackEntry): void {
  entry.release();
  entry.close();
}

/**
 * Opens entry on top of the stack, or beneath the pinned cards: they close on the published layer
 * and in the press scope, and open again over entry, so a pinned card stays the top of both.
 */
function push(shared: SharedLayer, entry: StackEntry): void {
  const pins = entry.pinned ? [] : shared.entries.filter((other) => other.pinned);
  for (const pin of pins.slice().reverse()) {
    leave(pin);
  }
  try {
    place(shared, entry.root, entry.pinned);
    entry.enter();
    shared.entries.splice(shared.entries.length - pins.length, 0, entry);
  } finally {
    for (const pin of pins) {
      pin.enter();
    }
  }
}

/**
 * Shares published focus/inert ownership across modal siblings of one controls overlay, and adds
 * what the published layer lacks: each opening card draws on top of the stack, and a pinned card
 * (the update offer) stays on top of both the draw order and the published layer's stack.
 */
export function createModalLayer(root: HTMLElement, options: ModalLayerOptions = {}): ModalLayer {
  const parent = root.parentElement ?? root;
  let shared = parents.get(parent);
  if (!shared) {
    shared = {
      entries: [],
      layer: createPublishedModalLayer(parent, adaForegroundInput(root.ownerDocument)),
      parent,
      users: 0,
    };
    parents.set(parent, shared);
  }
  const owned = shared;
  owned.users++;
  const scopes = new Set<StackEntry>();
  let disposed = false;
  const drop = (entry: StackEntry) => {
    scopes.delete(entry);
    const index = owned.entries.indexOf(entry);
    if (index >= 0) {
      owned.entries.splice(index, 1);
    }
  };
  return {
    back: () => !disposed && owned.layer.back(),
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      owned.users--;
      for (const entry of [...scopes]) {
        drop(entry);
        entry.release();
        if (owned.users > 0) {
          entry.close();
        }
      }
      if (owned.users === 0) {
        owned.layer.dispose();
        owned.entries.length = 0;
        parents.delete(parent);
      }
    },
    open(modalOptions, dialog) {
      if (disposed) {
        return () => {};
      }
      const entry: StackEntry = {
        close: () => {},
        dialog,
        enter() {
          const release = enterPressView(
            parent,
            dialog,
            modalOptions.live,
            modalOptions.close ? { backdrop: root, close: modalOptions.close } : undefined,
          );
          try {
            entry.close = owned.layer.open(modalOptions, dialog);
          } catch (error) {
            release();
            throw error;
          }
          entry.release = release;
        },
        pinned: options.pinned === true,
        release: () => {},
        root,
      };
      push(owned, entry);
      scopes.add(entry);
      return () => {
        if (scopes.has(entry)) {
          drop(entry);
          leave(entry);
        }
      };
    },
  };
}

/** Closes the top card over parent when it is pinned, and says whether it did. */
export function backPinnedModal(parent: HTMLElement): boolean {
  const shared = parents.get(parent);
  if (!shared?.entries.at(-1)?.pinned) {
    return false;
  }
  return shared.layer.back();
}
