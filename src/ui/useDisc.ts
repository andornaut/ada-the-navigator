import { createHudDisc } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import { hudDiscFaces } from "../data/hudDiscs.ts";
import { SCROLL, USE_DISC } from "../data/layout.ts";
import type { UseAction } from "../model/index.ts";
import {
  ADA_ACTION_HOLD_MS,
  assertAdaActionBindings,
  assertAdaActionMetadata,
  bindAdaAction,
  resolveAdaHoldAction,
} from "./actions/index.ts";
import { mountHudDiscFaces } from "./hudDiscFaces.ts";
import { readViewUnit } from "./layoutDom/index.ts";

const USE_SIZES = { use: { face: USE_DISC.frame, icon: USE_DISC.frame } };

/** The disc whose faces Art draws for an action; a quest's is the ring alone. */
export const useDiscId = (action: UseAction | "quest"): string => `use-${action}`;

/**
 * Mounts the Use disc in host, inside the action root that owns it: a Game Kit HUD disc with
 * Art's faces for the current action. It takes no pointer input itself: the controls route a
 * touch on its press circle to it, and beforeClick admits or refuses each native click before the
 * Kit runs it. A press plays the pressed strip and holds its last frame until release, and the
 * refusal cue shows the refused face.
 */
export function createUseDisc(
  root: HTMLElement,
  host: HTMLElement,
  options: {
    readonly available: () => boolean;
    readonly beforeClick: (event: MouseEvent, button: HTMLButtonElement) => boolean;
    readonly current: () => boolean;
    // The disc's name before an action names it.
    readonly name: string;
    readonly run: () => void;
  },
) {
  const mountFaces = (disc: HTMLButtonElement) =>
    mountHudDiscFaces(hudDiscFaces(useDiscId("use")), disc);
  const kit = createHudDisc(root.ownerDocument, {
    className: "ada-use",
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
    name: options.name,
    pressedStrip: true,
    rule: { holdMs: ADA_ACTION_HOLD_MS, slopPx: SCROLL.dragThreshold },
    size: "use",
    sizes: USE_SIZES,
  });
  const button = kit.element;
  button.hidden = true;
  let disposed = false;
  let faces: ReturnType<typeof mountFaces> | undefined;
  // The host's capture phase runs before the Kit's click listener on the disc.
  const refuseClick = (event: MouseEvent) => {
    if (event.target === button && !options.beforeClick(event, button)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  host.addEventListener("click", refuseClick, { capture: true });
  const action = bindAdaAction(
    {
      click: {
        availability: () =>
          options.available() && !button.closest("[hidden], [inert]")
            ? { kind: "available" }
            : { kind: "omitted" },
        run: () => options.run(),
      },
      current: () => !disposed && button.isConnected && options.current(),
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
    host.removeEventListener("click", refuseClick, { capture: true });
  };
  try {
    assertAdaActionMetadata(button);
    host.append(button);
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
    /**
     * Shows the action's faces and name, a quest's being the ring alone, or the plain Use disc
     * with no name.
     */
    setAction(
      next:
        { readonly action: UseAction; readonly label: string; readonly quest: boolean } | undefined,
    ) {
      if (disposed || !button.isConnected || !host.contains(button)) {
        return;
      }
      if (next) {
        button.dataset.use = next.action;
        button.setAttribute("aria-label", next.label);
      } else {
        delete button.dataset.use;
        button.removeAttribute("aria-label");
      }
      faces?.show(hudDiscFaces(useDiscId(next?.quest ? "quest" : (next?.action ?? "use"))));
    },
    setPressed(pressed: boolean) {
      if (!disposed) {
        kit.setPressed(pressed);
      }
    },
    /** Shows the refused face during the refusal cue's tinted beats. */
    setRefused(tinted: boolean) {
      if (!disposed) {
        button.toggleAttribute("data-use-refused", tinted);
      }
    },
  };
}
