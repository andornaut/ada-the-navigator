import type { HudDiscView } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import { hudDiscFaces } from "../data/hudDiscs.ts";
import { HUD_BUTTON } from "../data/layout.ts";
import { adaActions } from "./actions/index.ts";
import { mountKitHudDiscFaces } from "./hudDiscFaces.ts";

// The press area's square; the 35 px face sits centred in it (navigationButton.ts).
const NAVIGATION_SIZES = { navigation: { face: HUD_BUTTON.target, icon: HUD_BUTTON.target } };

/**
 * Mounts one Game Kit HUD disc with Art's faces: a press plays the pressed strip once and holds
 * its last frame until release.
 */
export function createHudNavigationButton(
  root: HTMLElement,
  options: {
    readonly action: "pause" | "exit";
    readonly current?: (button: HTMLButtonElement) => boolean;
    readonly reducedMotion: () => boolean;
  },
  label: string,
  activate: () => void,
) {
  const mountFaces = (disc: HudDiscView) =>
    mountKitHudDiscFaces(
      { reducedMotion: options.reducedMotion },
      hudDiscFaces(options.action === "exit" ? "exit" : "pause"),
      disc,
    );
  const actions = adaActions(root);
  let disposed = false;
  const kit = actions.hudDisc({
    className: options.action === "exit" ? "ada-exit-open" : "ada-pause",
    // A pointer release clears the pressed face through setPressed; a key never sets it.
    getAction: (button) =>
      !disposed && button.isConnected && (options.current?.(button) ?? true) ? { activate } : null,
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
    name: label,
    pressFeedback: "manual",
    pressedStrip: true,
    size: "navigation",
    sizes: NAVIGATION_SIZES,
  });
  const button = kit.element;
  button.dataset.action = options.action;
  button.title = label;
  button.hidden = true;
  let faces: ReturnType<typeof mountFaces> | undefined;
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    kit.dispose();
    faces?.dispose();
  };
  try {
    root.append(button);
    actions.assertBound(button);
    faces = mountFaces(kit);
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
        faces?.refresh();
      }
    },
    setMode(mode: "pause" | "menu", label: string) {
      if (disposed || !button.isConnected || !root.contains(button)) {
        return;
      }
      button.dataset.navigation = mode;
      button.dataset.action = mode;
      button.setAttribute("aria-label", label);
      button.title = label;
      faces?.show(hudDiscFaces(mode));
    },
    setPressed(pressed: boolean) {
      if (!disposed) {
        kit.setPressed(pressed);
      }
    },
  };
}
