import {
  createNavigationDisc,
  type NavigationLooks,
  type NavigationMode,
} from "@andornaut/game-kit/runtime/web/ui/dom/navigationControl";

import { hudDiscFaces } from "../data/hudDiscs.ts";
import { HUD_BUTTON } from "../data/layout.ts";
import { ADA_ACTION_HOLD_MS, adaActions, adaSlopPx, inCurrentView } from "./actions/index.ts";
import { kitHudDiscFaces } from "./hudDiscFaces.ts";

// The press area's square; the 35 px face sits centred in it (navigationButton.ts).
const NAVIGATION_SIZES = { navigation: { face: HUD_BUTTON.target, icon: HUD_BUTTON.target } };

/** Each mode's accessible name; the disc carries only the modes named. */
type NavigationLabels = Readonly<Partial<Record<NavigationMode, string>>>;

/**
 * Mounts the Game Kit navigation disc on root's action root with Art's faces for each named mode:
 * a press plays the pressed strip once and holds its last frame until release. The Kit marks the
 * current mode in data-ui-navigation.
 */
export function createHudNavigationButton(
  root: HTMLElement,
  options: {
    readonly current?: (button: HTMLButtonElement) => boolean;
    readonly labels: NavigationLabels;
    readonly mode: NavigationMode;
    readonly reducedMotion: () => boolean;
  },
  activate: () => void,
) {
  const actions = adaActions(root);
  const looks: NavigationLooks = Object.fromEntries(
    Object.entries(options.labels).map(([mode, name]) => [
      mode,
      { faces: kitHudDiscFaces(hudDiscFaces(mode)), name },
    ]),
  );
  let bound = false;
  let disposed = false;
  // Filled once the disc exists: construction reads no slop.
  const mounted: { element?: HTMLButtonElement } = {};
  const kit = createNavigationDisc(root.ownerDocument, {
    className: options.mode === "exit" ? "ada-exit-open" : "ada-pause",
    // The root's admission, as its factories apply it: bound, its guard open, in the current
    // view and shown. A pointer release clears the pressed face through setPressed; a key never
    // sets it.
    getAction: (button) =>
      bound &&
      !disposed &&
      button.isConnected &&
      actions.guard.gate.accepts() &&
      inCurrentView(root, button) &&
      !button.closest("[hidden], [inert]") &&
      (options.current?.(button) ?? true)
        ? { activate }
        : null,
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
    looks,
    mode: options.mode,
    pressedStrip: true,
    reducedMotion: options.reducedMotion,
    rule: {
      holdMs: ADA_ACTION_HOLD_MS,
      get slopPx() {
        return mounted.element === undefined ? 0 : adaSlopPx({}, mounted.element);
      },
    },
    size: "navigation",
    sizes: NAVIGATION_SIZES,
  });
  const button = kit.element;
  mounted.element = button;
  button.title = options.labels[options.mode] ?? "";
  button.hidden = true;
  let unbind = () => {};
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    unbind();
    kit.dispose();
  };
  try {
    unbind = actions.bindView(kit);
    bound = true;
    root.append(button);
    actions.assertBound(button);
  } catch (error) {
    dispose();
    button.remove();
    throw error;
  }
  return {
    /** Presses the disc from a shortcut; false when its action is not available. */
    activate() {
      const action = actions.resolveForeground(button);
      if (!action?.available()) {
        return false;
      }
      action.activate();
      return true;
    },
    button,
    dispose,
    /** Shows the faces again at the current reduced-motion setting. */
    refreshMotion() {
      if (!disposed) {
        kit.setMode(kit.mode());
      }
    },
    setMode(mode: NavigationMode) {
      if (disposed || !button.isConnected || !root.contains(button)) {
        return;
      }
      // The Kit shows a mode's faces again on every call, which restyles the disc.
      if (mode !== kit.mode()) {
        kit.setMode(mode);
        button.title = options.labels[mode] ?? "";
      }
    },
    setPressed(pressed: boolean) {
      if (!disposed) {
        kit.setPressed(pressed);
      }
    },
  };
}
