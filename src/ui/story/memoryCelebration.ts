// Astra's memory grows as a holodisk goes in: a glow round the view's edges while its pages show,
// then a wipe that rushes to the middle, flashes and opens as a circle onto the game.
import { EMERGENCY_RETURN } from "../../data/emergencyReturn.ts";
import {
  burstFrame,
  burstTimes,
  glowFrame,
  MEMORY_GLOW,
  type MemoryGlowFrame,
  writeMemoryGlow,
} from "./memoryGlow.ts";

interface MemoryCelebrationOptions {
  /** Bends the world under the glow by a signed amount; 0 restores it. */
  readonly bend: (amount: number) => void;
  /** The burst's layer: the whole controls overlay. */
  readonly host: HTMLElement;
  /** The story pages' layer, which holds the glow and shakes with it. */
  readonly pages: HTMLElement;
  readonly reducedMotion: () => boolean;
}

export interface MemoryCelebration {
  /** Whether the burst plays: play stays held until it clears. */
  readonly bursting: () => boolean;
  /** Plays the burst, running `reveal` once the view is covered. A burst in progress goes on. */
  readonly burst: (reveal: () => void) => void;
  readonly dispose: () => void;
  /** The glow's strength for the shown page, 0 to 1, after a delay; 0 clears it at once. */
  readonly glow: (strength: number, delayMs?: number) => void;
}

/** One small canvas of glow, stretched over its parent. */
function createGlowLayer() {
  const canvas = document.createElement("canvas");
  canvas.className = "ada-memory-glow";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = MEMORY_GLOW.field.width;
  canvas.height = MEMORY_GLOW.field.height;
  Object.assign(canvas.style, {
    height: "100%",
    inset: "0",
    position: "absolute",
    width: "100%",
  });
  const context = canvas.getContext("2d");
  const field = context?.createImageData(canvas.width, canvas.height);
  return {
    canvas,
    draw: (seconds: number, frame: MemoryGlowFrame): void => {
      if (context && field) {
        const { clientHeight, clientWidth } = canvas;
        const aspect = clientHeight > 0 ? clientWidth / clientHeight : canvas.width / canvas.height;
        const { height, width } = canvas;
        writeMemoryGlow({ aspect, height, width }, field.data, seconds, frame);
        context.putImageData(field, 0, 0);
      }
      canvas.style.opacity = String(frame.alpha);
    },
  };
}

export function createMemoryCelebration(options: MemoryCelebrationOptions): MemoryCelebration {
  const { bend, host, pages } = options;
  let layer: ReturnType<typeof createGlowLayer> | undefined;
  let frame: number | undefined;
  let target = 0;
  let glowing: { readonly at: number; readonly from: number } | null = null;
  let burst: { readonly at: number; readonly from: number; reveal: (() => void) | null } | null =
    null;

  const strengthAt = (now: number): number => {
    if (!glowing) {
      return 0;
    }
    const grown = Math.min(1, Math.max(0, (now - glowing.at) / MEMORY_GLOW.grow));
    return glowing.from + (target - glowing.from) * grown;
  };
  const clear = (): void => {
    if (frame === undefined) {
      return;
    }
    cancelAnimationFrame(frame);
    frame = undefined;
    layer?.canvas.remove();
    pages.style.removeProperty("transform");
    bend(0);
    glowing = null;
    target = 0;
  };
  const sway = (seconds: number, strength: number): void => {
    const shake = MEMORY_GLOW.shake * strength ** 2;
    const x = shake * Math.sin(seconds * 41) * Math.cos(seconds * 7);
    const y = shake * Math.sin(seconds * 37 + 1);
    pages.style.transform = strength ? `translate(${x.toFixed(3)}%,${y.toFixed(3)}%)` : "";
    bend(MEMORY_GLOW.bend * strength * Math.sin(seconds * 3.4));
  };
  const step = (now: number): void => {
    frame = requestAnimationFrame(step);
    const reduced = options.reducedMotion();
    const seconds = reduced ? 0 : now / 1000;
    if (!burst) {
      const glow = glowFrame(strengthAt(now));
      layer?.draw(seconds, glow);
      sway(seconds, reduced ? 0 : glow.sway);
      return;
    }
    const ms = Math.max(0, now - burst.at);
    const { covered, end } = burstTimes(reduced);
    const drawn = burstFrame(ms, burst.from, reduced);
    layer?.draw(seconds, drawn);
    sway(seconds, drawn.sway);
    if (ms >= covered && burst.reveal) {
      const { reveal } = burst;
      burst.reveal = null;
      host.inert = false;
      reveal();
    }
    if (ms >= end) {
      burst = null;
      clear();
    }
  };
  const start = (): void => {
    frame ??= requestAnimationFrame(step);
  };

  return {
    burst: (reveal) => {
      if (burst) {
        return;
      }
      const now = performance.now();
      burst = { at: now, from: strengthAt(now), reveal };
      const { canvas } = (layer ??= createGlowLayer());
      canvas.style.pointerEvents = "auto";
      canvas.style.zIndex = String(EMERGENCY_RETURN.layers.jump);
      host.append(canvas);
      // Nothing acts until the page beneath has changed.
      host.inert = true;
      start();
    },
    bursting: () => burst !== null,
    dispose: () => {
      if (burst) {
        host.inert = false;
      }
      burst = null;
      clear();
    },
    glow: (strength, delayMs = 0) => {
      if (burst || strength === target) {
        return;
      }
      if (strength === 0) {
        clear();
        return;
      }
      const now = performance.now();
      glowing = { at: now + delayMs, from: strengthAt(now) };
      target = strength;
      const { canvas } = (layer ??= createGlowLayer());
      canvas.style.pointerEvents = "none";
      canvas.style.removeProperty("z-index");
      pages.append(canvas);
      start();
    },
  };
}
