import type { HudDiscView } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import { hudDiscFaces } from "../data/hudDiscs.ts";
import { USE_DISC } from "../data/layout.ts";
import type { UseAction } from "../model/index.ts";
import { adaActions } from "./actions/index.ts";
import { mountKitHudDiscFaces } from "./hudDiscFaces.ts";

const USE_SIZES = { use: { face: USE_DISC.frame, icon: USE_DISC.frame } };

/** The disc whose faces Art draws for an action; a quest's is the ring alone. */
export const useDiscId = (action: UseAction | "quest"): string => `use-${action}`;

/**
 * Mounts the Use disc in host, inside the action root that owns root: a Game Kit HUD disc with
 * Art's faces for the current action. It takes no pointer input itself: the controls route a
 * touch on its press circle to it, and beforeClick admits or refuses each native click. A press
 * plays the pressed strip and holds its last frame until release, and the refusal cue shows the
 * refused face.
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
    readonly reducedMotion: () => boolean;
    readonly run: () => void;
  },
) {
  const mountFaces = (disc: HudDiscView) =>
    mountKitHudDiscFaces(
      { reducedMotion: options.reducedMotion },
      hudDiscFaces(useDiscId("use")),
      disc,
    );
  const actions = adaActions(root);
  let disposed = false;
  const kit = actions.hudDisc({
    admitNativeClick: options.beforeClick,
    className: "ada-use",
    getAction: (button) =>
      !disposed &&
      button.isConnected &&
      options.current() &&
      options.available() &&
      !button.closest("[hidden], [inert]")
        ? { activate: () => options.run() }
        : null,
    getState: (button) => ({
      availability: button.hidden
        ? { kind: "omitted" }
        : button.disabled
          ? { kind: "disabled" }
          : { kind: "available" },
    }),
    name: options.name,
    pressFeedback: "manual",
    pressedStrip: true,
    size: "use",
    sizes: USE_SIZES,
  });
  const button = kit.element;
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
    host.append(button);
    actions.assertBound(button);
    faces = mountFaces(kit);
  } catch (error) {
    dispose();
    button.remove();
    throw error;
  }
  return {
    button,
    dispose,
    /** Shows the faces again at the current reduced-motion setting. */
    refreshMotion() {
      if (!disposed) {
        faces?.refresh();
      }
    },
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
