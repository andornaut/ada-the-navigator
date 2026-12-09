import type { ControlAvailability } from "@andornaut/game-kit/runtime/ui/controlPresentation";

import { adaActions } from "./actions/index.ts";

interface StandardTextActionOptions {
  readonly availability: (
    button: HTMLButtonElement,
  ) => ControlAvailability | { readonly kind: "disabled" };
  readonly current: () => boolean;
  readonly run: () => void;
  readonly reason?: HTMLElement;
  readonly refuse?: (reason: string) => void;
  /** Keep a native-disabled control's tab exclusion while allowing the owned pointer refusal. */
  readonly pointerRefusal?: boolean;
  readonly separateFace?: boolean;
}

/** A Kit text button in Ada's skin on the action root that owns root. */
export function createStandardTextAction(
  root: HTMLElement,
  label: string,
  options: StandardTextActionOptions,
) {
  let ready = false;
  const unavailableReason = (button: HTMLButtonElement) => {
    const state = options.availability(button);
    return state.kind === "unavailable" ? state.reason : undefined;
  };
  const kit = adaActions(root).button({
    appearance: {
      className: "ada-button",
      contentClassName: "ui-control-label",
      ...(options.separateFace ? { face: {} } : {}),
      layout: "caller",
    },
    content: { kind: "text", label },
    getAction: () => (ready && options.current() ? { activate: options.run } : null),
    getState: (button) => {
      // Kit presents once during construction, before the caller's closures are ready.
      if (!ready) {
        return {};
      }
      const availability = options.availability(button);
      return {
        availability:
          options.refuse && options.pointerRefusal && availability.kind === "unavailable"
            ? { kind: "pointer-refusal" }
            : availability,
      };
    },
    ...(options.refuse
      ? {
          ...(options.pointerRefusal
            ? {
                onPointerRefusal: () => {
                  const reason = unavailableReason(kit.element);
                  if (reason !== undefined) {
                    options.refuse?.(reason);
                  }
                },
              }
            : {}),
          onUnavailable: options.refuse,
        }
      : {}),
    ...(options.reason ? { reason: options.reason } : {}),
  });
  ready = true;
  kit.refresh();
  return {
    dispose: kit.dispose,
    element: kit.element,
    refresh: kit.refresh,
    setLabel: (text: string) => kit.setContent({ kind: "text", label: text }),
  };
}
