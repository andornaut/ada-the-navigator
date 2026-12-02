import "@andornaut/game-kit/runtime/web/ui/dom/actionGroup.css";
import "@andornaut/game-kit/runtime/web/ui/dom/pager.css";

import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { pagerSize, type PagerState } from "@andornaut/game-kit/runtime/ui/pager";
import { createPager } from "@andornaut/game-kit/runtime/web/ui/dom/pager";

import { ADA_ACTION_HOLD_MS, bindAdaAction } from "./actions/index.ts";
import { SCROLL } from "./layout/index.ts";
import { readViewUnit } from "./layoutDom/index.ts";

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
 * Each step is registered with Ada's action root, so taps and holds both page once.
 */
export function createAdaPager(document: Document, options: AdaPagerOptions): AdaPager {
  let ready = false;
  const pager = createPager(document, {
    active: () => ready && options.current(),
    appearance: {
      className: "ada-button",
      contentClassName: "ui-control-label",
      ...(options.separateFace ? { face: {} } : {}),
      layout: "caller",
    },
    className: ["ada-pager", options.className].filter(Boolean).join(" "),
    countText: options.countText,
    labels: options.labels,
    rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: SCROLL.dragThreshold },
    state: options.state,
    step: options.step,
  });
  pager.element.style.setProperty("--ui-unit", "var(--ada-unit, 1)");
  const previous = pager.previous.element as HTMLButtonElement;
  const next = pager.next.element as HTMLButtonElement;
  const bindings = ([-1, 1] as const).map((direction) => {
    const button = direction < 0 ? previous : next;
    const id = direction < 0 ? options.actionIds?.previous : options.actionIds?.next;
    if (id !== undefined) {
      button.dataset.action = id;
    }
    return bindAdaAction(
      {
        click: {
          availability: () => {
            const state = options.state();
            return ready &&
              options.current() &&
              button.closest("[hidden], [inert]") === null &&
              (direction < 0 ? state.previous : state.next)
              ? { kind: "available" }
              : { kind: "omitted" };
          },
          run: () => options.step(direction),
        },
        current: () => ready && options.current(),
        nativeClickOwner: "factory",
        slopPx: () => SCROLL.dragThreshold * readViewUnit(button),
      },
      button,
    );
  });
  ready = true;
  return {
    dispose() {
      ready = false;
      for (const binding of bindings) {
        binding.dispose();
      }
      pager.dispose();
    },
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
