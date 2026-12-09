import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { pagerSize, type PagerState } from "@andornaut/game-kit/runtime/ui/pager";

import { adaActions } from "./actions/index.ts";

export interface AdaPagerOptions {
  /** data-action ids for Previous and Next. */
  readonly actionIds?: { readonly next: string; readonly previous: string };
  readonly className?: string;
  /** The page count's words for the current state. */
  readonly countText: (state: PagerState) => string;
  /** Whether the pager's view is current, so its steps may act. */
  readonly current: () => boolean;
  readonly labels: { readonly next: string; readonly previous: string };
  /** Draws each step's skin on a face layer inside the button, as the caller's other buttons. */
  readonly separateFace?: boolean;
  readonly state: () => PagerState;
  readonly step: (direction: -1 | 1) => void;
}

export interface AdaPager {
  readonly element: HTMLElement;
  readonly next: HTMLButtonElement;
  readonly previous: HTMLButtonElement;
  /**
   * Arranges the shown pager at its natural width and returns its size, or undefined while its
   * parts have no layout.
   */
  fit(): ButtonSize | undefined;
  refresh(): void;
  dispose(): void;
}

/**
 * The Game Kit pager in Ada's standard text buttons: Previous, the page count and Next, 8 px
 * apart in that focus order. A step at either end is disabled in place; there is no refusal.
 * Both steps are on the action root that owns root, so taps and holds both page once.
 */
export function createAdaPager(root: HTMLElement, options: AdaPagerOptions): AdaPager {
  const pager = adaActions(root).pager({
    active: options.current,
    appearance: {
      className: "ada-button",
      contentClassName: "ui-control-label",
      ...(options.separateFace ? { face: {} } : {}),
      layout: "caller",
    },
    className: ["ada-pager", options.className].filter(Boolean).join(" "),
    countText: options.countText,
    labels: options.labels,
    state: options.state,
    step: options.step,
  });
  const previous = pager.previous.element as HTMLButtonElement;
  const next = pager.next.element as HTMLButtonElement;
  if (options.actionIds) {
    previous.dataset.action = options.actionIds.previous;
    next.dataset.action = options.actionIds.next;
  }
  return {
    dispose: pager.dispose,
    element: pager.element,
    fit() {
      const sizes = pager.measure();
      if ([sizes.previous, sizes.count, sizes.next].some((size) => !size.width || !size.height)) {
        return undefined;
      }
      const size = pagerSize(sizes);
      pager.arrange({ press: { margin: 0 }, sizes, width: size.width });
      return size;
    },
    next,
    previous,
    refresh: pager.refresh,
  };
}
