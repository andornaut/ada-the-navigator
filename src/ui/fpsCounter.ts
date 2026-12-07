import { bindFpsReadout } from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";

/** Readout refreshes, in ms; the frame rate itself is the game loop's. */
const REFRESH_MS = 500;

/**
 * Settings controls the readout using its device preference. `fps` reads
 * the game loop's measured frame rate.
 */
export function createFpsCounter(host: HTMLElement, fps: () => number) {
  const readout = host.ownerDocument.createElement("div");
  readout.className = "ada-fps";
  readout.setAttribute("aria-hidden", "true");
  const binding = bindFpsReadout(
    { format: (rounded) => `${rounded} FPS`, intervalMs: REFRESH_MS, sample: fps },
    readout,
  );
  host.append(readout);
  return {
    dispose(): void {
      binding.dispose();
      readout.remove();
    },
    readout,
    set(on: boolean): void {
      binding.setVisible(on);
    },
  };
}
