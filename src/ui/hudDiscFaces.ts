import {
  type HudDiscFaces as KitHudDiscFaces,
  type HudDiscView,
  setHudDiscFaces,
} from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import type { HudDiscFaces } from "../data/hudDiscs.ts";

/** Art's faces as the Kit's: a disc without a disabled or focus face keeps the Kit's. */
export function kitHudDiscFaces(faces: HudDiscFaces): KitHudDiscFaces {
  return {
    ...(faces.disabled === null ? {} : { disabled: faces.disabled }),
    ...(faces.focus === null ? {} : { focus: faces.focus }),
    pressedStrip: { durationMs: faces.durationMs, frames: faces.frames, url: faces.pressedStrip },
    rest: faces.rest,
  };
}

/**
 * Shows a disc's faces through the Kit's setHudDiscFaces, with Ada's display opacity and refused
 * face, until disposal, which leaves the Kit's own. Under Ada's reduced-motion setting the pressed
 * strip shows its last frame at once; refresh reads the setting again and show swaps the faces.
 */
export function mountKitHudDiscFaces(
  context: { readonly reducedMotion: () => boolean },
  faces: HudDiscFaces,
  disc: HudDiscView,
) {
  const { style } = disc.element;
  let current = faces;
  let clear = () => {};
  const show = () => {
    clear();
    clear = setHudDiscFaces(
      { reducedMotion: context.reducedMotion() },
      kitHudDiscFaces(current),
      disc,
    );
    style.setProperty("--ada-hud-disc-opacity", String(current.opacity));
    if (current.refused === null) {
      style.removeProperty("--ada-hud-disc-refused-image");
    } else {
      style.setProperty("--ada-hud-disc-refused-image", `url(${JSON.stringify(current.refused)})`);
    }
  };
  show();
  return {
    dispose(): void {
      clear();
      style.removeProperty("--ada-hud-disc-opacity");
      style.removeProperty("--ada-hud-disc-refused-image");
    },
    refresh: show,
    show(next: HudDiscFaces): void {
      current = next;
      show();
    },
  };
}
