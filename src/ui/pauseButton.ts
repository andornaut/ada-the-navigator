import { createHudDisc } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import { hudDiscFaces } from "../data/hudDiscs.ts";
import { HUD_BUTTON, SCROLL } from "../data/layout.ts";
import {
  ADA_ACTION_HOLD_MS,
  assertAdaActionBindings,
  assertAdaActionMetadata,
  bindAdaAction,
  resolveAdaHoldAction,
} from "./actions/index.ts";
import { mountHudDiscFaces } from "./hudDiscFaces.ts";
import { readViewUnit } from "./layoutDom/index.ts";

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
  },
  label: string,
  activate: () => void,
) {
  const mountFaces = (disc: HTMLButtonElement) =>
    mountHudDiscFaces(hudDiscFaces(options.action === "exit" ? "exit" : "pause"), disc);
  const kit = createHudDisc(root.ownerDocument, {
    className: options.action === "exit" ? "ada-exit-open" : "ada-pause",
    getAction: (button) => {
      const owned = resolveAdaHoldAction(root, button);
      return owned?.available() ? owned : null;
    },
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
    name: label,
    pressedStrip: true,
    rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: SCROLL.dragThreshold },
    size: "navigation",
    sizes: NAVIGATION_SIZES,
  });
  const button = kit.element;
  button.dataset.action = options.action;
  button.title = label;
  button.hidden = true;
  let disposed = false;
  let faces: ReturnType<typeof mountFaces> | undefined;
  const action = bindAdaAction(
    {
      click: {
        availability: () =>
          button.disabled || button.closest("[hidden], [inert]")
            ? { kind: "omitted" }
            : { kind: "available" },
        // A pointer release clears the pressed face through setPressed; a key never sets it.
        run: () => activate(),
      },
      current: () => !disposed && button.isConnected && (options.current?.(button) ?? true),
      nativeClickOwner: "factory",
      slopPx: () => SCROLL.dragThreshold * readViewUnit(button),
    },
    button,
  );
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    action.dispose();
    kit.dispose();
    faces?.dispose();
  };
  try {
    assertAdaActionMetadata(button);
    root.append(button);
    assertAdaActionBindings(button);
    faces = mountFaces(button);
  } catch (error) {
    dispose();
    button.remove();
    throw error;
  }
  return {
    activate: action.activate,
    button,
    dispose,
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
