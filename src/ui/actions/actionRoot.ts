import { watchVisibilitySignals } from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";
import {
  type ActionRoot,
  actionRootOf,
  type ActionRootPointerRelease,
  createActionRoot,
  DISCRETE_CONTROLS,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import type { PressGuard } from "@andornaut/game-kit/runtime/web/ui/dom/domPress";

import { SCROLL } from "../../data/layout.ts";
import { readViewUnit } from "../layoutDom/viewScaleBridge.ts";
import {
  guardTouchRelease,
  inCurrentView,
  invalidatePressScope,
  rootPressGuard,
  subscribePressScope,
} from "./pressScope.ts";

/** Every Ada control's hold, independent of display scale. */
export const ADA_ACTION_HOLD_MS = 500;

/**
 * A pointerless compatibility click within this window of a drag's release, on the release
 * element, belongs to that drag. It bounds the Station list drag guard's legacy match.
 */
export const ADA_LEGACY_CLICK_MS = 500;

/** A control's hold slop: the drag threshold in CSS px at its view unit. */
export function adaSlopPx(
  options: Pick<AdaActionRootOptions, "unit">,
  element: HTMLElement,
): number {
  return SCROLL.dragThreshold * (options.unit ?? readViewUnit)(element);
}

/**
 * The Kit's discrete controls, less Ada's read-only completion indicator: it takes the checkbox
 * role for its checked state but is not a control, so assertBound must not require a binding.
 */
const ADA_DISCRETE_CONTROLS = DISCRETE_CONTROLS.replace(
  '[role="checkbox"]',
  '[role="checkbox"]:not(.ada-completion)',
);
if (ADA_DISCRETE_CONTROLS === DISCRETE_CONTROLS) {
  throw new Error("The Kit's discrete controls no longer name the checkbox role");
}

export interface AdaActionRootOptions {
  readonly allowNonPrimaryTouch?: boolean;
  /** Intended DOM parent when this root is built before publication. */
  readonly scopeParent?: HTMLElement;
  /** Opt in only when the caller has no parallel pointer-release activation. */
  readonly pointerRelease?: ActionRootPointerRelease;
  /** CSS px per base px at a control, for its hold slop; the view unit unless given. */
  readonly unit?: (element: HTMLElement) => number;
  /** Game controls wait for the required resources; recovery roots omit this. */
  readonly required?: {
    readonly ready: () => boolean;
    readonly subscribe: (invalidate: () => void) => () => void;
  };
}

/**
 * The Game Kit action root on root with Ada's policy: the press scope's current view and modal
 * gate, the required-resource fence, a 500 ms hold and the drag threshold as slop.
 */
export function createAdaActionRoot(options: AdaActionRootOptions, root: HTMLElement): ActionRoot {
  const document = root.ownerDocument;
  const scope = rootPressGuard(root, options.scopeParent);
  const eligible = () =>
    root.isConnected && !document.hidden && (options.required?.ready() ?? true);
  const guard: PressGuard = {
    gate: {
      accepts: () => eligible() && scope.gate.accepts(),
      capture() {
        const current = scope.gate.capture();
        return () => eligible() && current();
      },
    },
  };
  return createActionRoot(
    {
      ...(options.allowNonPrimaryTouch === undefined
        ? {}
        : { allowNonPrimaryTouch: options.allowNonPrimaryTouch }),
      current: (element) => !element.matches(":disabled") && inCurrentView(root, element),
      discrete: ADA_DISCRETE_CONTROLS,
      guard,
      holdMs: ADA_ACTION_HOLD_MS,
      ...(options.pointerRelease === undefined ? {} : { pointerRelease: options.pointerRelease }),
      slopPx: (element) => adaSlopPx(options, element),
      // Every press scope listener, such as the desktop controls, hears a resource or page change.
      subscribe: (cancel) => {
        const invalidate = () => invalidatePressScope(root);
        const stops = [
          guardTouchRelease(root),
          subscribePressScope(cancel, root),
          watchVisibilitySignals(
            { pageHideTarget: document.defaultView, visibilityTarget: document },
            invalidate,
          ),
          ...(options.required ? [options.required.subscribe(invalidate)] : []),
        ];
        return () => stops.forEach((stop) => stop());
      },
    },
    root,
  );
}

/** The live action root that owns element. */
export function adaActions(element: HTMLElement): ActionRoot {
  const actions = actionRootOf(element);
  if (actions === undefined) {
    throw new Error("No live action root owns this element");
  }
  return actions;
}
