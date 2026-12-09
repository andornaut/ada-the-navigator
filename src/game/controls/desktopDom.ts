import { bindHeldKeys } from "@andornaut/game-kit/runtime/web/input/dom/heldKeys";

import {
  DESKTOP_FLIGHT_BINDINGS,
  type DesktopControlState,
  flightBindings,
  type Vector,
} from "../../input/index.ts";

interface DesktopBindingOptions {
  readonly accepts: () => boolean;
  readonly acceptsPointer?: (event: MouseEvent) => boolean;
  readonly onModeChange?: (desktop: boolean) => void;
  readonly onUse?: () => void;
  readonly point: (event: MouseEvent) => Vector;
  readonly surface: HTMLElement;
}

interface DesktopBinding {
  readonly active: () => boolean;
  readonly dispose: () => void;
  readonly touchActive: () => boolean;
}

/**
 * Mouse gestures start on the game surface; page controls and native touch keep their inputs. The
 * flight keys are the state's Kit held keys on the window, which also clear every desktop input on
 * blur, a hidden page and disposal.
 */
export function bindDesktopInput(
  options: DesktopBindingOptions,
  state: DesktopControlState,
): DesktopBinding {
  const { surface } = options;
  const host = surface.ownerDocument.defaultView;
  if (!host) {
    throw new Error("Desktop controls require a mounted surface");
  }
  let desktop = false;
  let pointerType = "mouse";
  let touched = false;
  const mode = (active: boolean) => {
    if (active) {
      touched = false;
    }
    if (desktop !== active) {
      desktop = active;
      // Desktop input exists only in desktop mode: leaving it drops every press, and entering it
      // keeps the press that entered it.
      if (!active) {
        state.reset();
      }
      options.onModeChange?.(active);
    }
  };
  const onSurface = (event: Event) => event.target === surface;
  const pointerDown = (event: PointerEvent) => {
    pointerType = event.pointerType;
    if (event.pointerType !== "mouse" && onSurface(event) && options.accepts()) {
      mode(false);
      touched = true;
    }
  };
  const down = (event: MouseEvent) => {
    // Phaser prevents the canvas mousedown default before it reaches the window.
    const binding = flightBindings.mouseButtons.get(event.button);
    if (
      pointerType !== "mouse" ||
      !onSurface(event) ||
      !options.accepts() ||
      binding === undefined ||
      options.acceptsPointer?.(event) === false
    ) {
      return;
    }
    event.preventDefault();
    mode(true);
    if (
      state.down(event.button, 0, options.point(event)) &&
      binding === DESKTOP_FLIGHT_BINDINGS.use
    ) {
      options.onUse?.();
    }
  };
  const move = (event: MouseEvent) => {
    if (desktop && options.accepts()) {
      state.move(0, options.point(event));
    }
  };
  const up = (event: MouseEvent) => state.up(event.button, 0);
  const contextMenu = (event: MouseEvent) => {
    if (onSurface(event) && options.accepts()) {
      event.preventDefault();
    }
  };
  const reset = () => state.reset();
  const { keys } = state;
  host.addEventListener("pointerdown", pointerDown);
  host.addEventListener("pointercancel", reset);
  host.addEventListener("mousedown", down);
  host.addEventListener("mousemove", move);
  host.addEventListener("mouseup", up);
  // A held key enters desktop mode; a fresh Use key requests Use once, never on a repeat.
  const stopKeys = bindHeldKeys(
    { view: host },
    {
      ...keys,
      clear: reset,
      down(event) {
        const fresh = keys.down(event);
        if (keys.has(event.code)) {
          mode(true);
        }
        if (fresh && flightBindings.keys.get(event.code) === DESKTOP_FLIGHT_BINDINGS.use) {
          options.onUse?.();
        }
        return fresh;
      },
    },
  );
  host.addEventListener("contextmenu", contextMenu);
  return {
    active: () => desktop,
    dispose() {
      stopKeys();
      host.removeEventListener("pointerdown", pointerDown);
      host.removeEventListener("pointercancel", reset);
      host.removeEventListener("mousedown", down);
      host.removeEventListener("mousemove", move);
      host.removeEventListener("mouseup", up);
      host.removeEventListener("contextmenu", contextMenu);
    },
    touchActive: () => touched && !desktop,
  };
}
