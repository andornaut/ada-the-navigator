import {
  type HudDiscFaces as KitHudDiscFaces,
  type HudDiscView,
  setHudDiscFaces,
} from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";

import type { HudDiscFaces } from "../data/hudDiscs.ts";

const FACE_PROPERTIES = [
  "--ada-hud-disc-opacity",
  "--ada-hud-disc-refused-image",
  "--ui-hud-disc-disabled-image",
  "--ui-hud-disc-focus-image",
  "--ui-hud-disc-image",
  "--ui-hud-disc-pressed-duration",
  "--ui-hud-disc-pressed-frames",
  "--ui-hud-disc-pressed-strip",
] as const;

/**
 * Shows a disc's faces on the Pause, Menu or Exit disc (pauseButton.ts): the rest face, the pressed
 * strip with its frame count and duration, and the disabled and focus faces where Art draws
 * them. A face the disc lacks falls back to the Kit's.
 */
export function showHudDiscFaces(faces: HudDiscFaces, disc: HTMLElement): void {
  const image = (path: string | null) => (path === null ? null : `url('${path}')`);
  const properties: Readonly<Record<(typeof FACE_PROPERTIES)[number], string | null>> = {
    // Ada's own: the disc's display opacity and the refusal cue's face (src/ui/useDisc.ts).
    "--ada-hud-disc-opacity": String(faces.opacity),
    "--ada-hud-disc-refused-image": image(faces.refused),
    "--ui-hud-disc-disabled-image": image(faces.disabled),
    "--ui-hud-disc-focus-image": image(faces.focus),
    "--ui-hud-disc-image": image(faces.rest),
    "--ui-hud-disc-pressed-duration": `${faces.durationMs}ms`,
    "--ui-hud-disc-pressed-frames": String(faces.frames),
    "--ui-hud-disc-pressed-strip": image(faces.pressedStrip),
  };
  for (const [name, value] of Object.entries(properties)) {
    if (value === null) {
      disc.style.removeProperty(name);
    } else {
      disc.style.setProperty(name, value);
    }
  }
}

/** Shows a disc's faces until disposal, which leaves the Kit's own; show swaps them. */
export function mountHudDiscFaces(faces: HudDiscFaces, disc: HTMLElement) {
  showHudDiscFaces(faces, disc);
  return {
    dispose(): void {
      for (const name of FACE_PROPERTIES) {
        disc.style.removeProperty(name);
      }
    },
    show(next: HudDiscFaces): void {
      showHudDiscFaces(next, disc);
    },
  };
}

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
