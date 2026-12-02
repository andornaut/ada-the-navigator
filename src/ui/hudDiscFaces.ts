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
 * Shows a disc's faces on a Game Kit HUD disc made with pressedStrip: the rest face, the pressed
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
