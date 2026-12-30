import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { UNLISTED_COLOURS } from "../../data/uiColours.ts";

/** The memory celebration's timing and strength (art/aboard.md "Memory celebration"). */
export const MEMORY_GLOW = {
  /** The strongest screen bend (setWarpBend). */
  bend: 0.09,
  /** The glow's drawn field, stretched smoothly over the view. */
  field: { height: 108, width: 192 },
  /** The burst's second stage, ms: the covered view flashes white. */
  flash: 160,
  /** The glow grows into each page's strength over this many ms. */
  grow: 900,
  /** The burst's last stage, ms: a circle opens from the centre onto the game. */
  open: 850,
  /** Reduced motion, ms: still purple fades in over the view, then out. */
  reducedFade: 500,
  /** The burst's first stage, ms: the edge glow speeds into the middle. */
  rush: 800,
  /** The largest screen shake, as a percentage of the view. */
  shake: 0.9,
} as const;

/** The glow's width at full strength, and the width that covers the view, in half view heights. */
const EDGE_WIDTH = 0.09;
const FULL_WIDTH = 1.6;

/** One frame of the celebration: how far the glow reaches, and what the screen does under it. */
export interface MemoryGlowFrame {
  /** The whole layer's opacity. */
  readonly alpha: number;
  /** The white flash over the glow, 0 to 1. */
  readonly flash: number;
  /** How far the circle has opened from the centre, 0 to 1. */
  readonly open: number;
  /** How far the glow reaches in from the edges, in half view heights. */
  readonly reach: number;
  /** The shake and bend's strength, 0 to 1. */
  readonly sway: number;
}

const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** The steady glow at a page's strength, 0 to 1. */
export function glowFrame(strength: number): MemoryGlowFrame {
  return { alpha: 1, flash: 0, open: 0, reach: EDGE_WIDTH * strength, sway: 0.4 * strength };
}

/** The burst's length, and when the view is covered so the page can change beneath it. */
export function burstTimes(reduced: boolean): { readonly covered: number; readonly end: number } {
  if (reduced) {
    return { covered: MEMORY_GLOW.reducedFade, end: 2 * MEMORY_GLOW.reducedFade };
  }
  const covered = MEMORY_GLOW.rush + MEMORY_GLOW.flash;
  return { covered, end: covered + MEMORY_GLOW.open };
}

/** The burst at `ms`, starting from the glow's `strength`. */
export function burstFrame(ms: number, strength: number, reduced: boolean): MemoryGlowFrame {
  const { covered, end } = burstTimes(reduced);
  if (reduced) {
    const alpha =
      ms < covered ? smooth(ms / covered) : 1 - smooth((ms - covered) / (end - covered));
    return { alpha, flash: 0, open: 0, reach: FULL_WIDTH, sway: 0 };
  }
  const from = glowFrame(strength);
  const rushed = clamp01(ms / MEMORY_GLOW.rush);
  const opened = clamp01((ms - covered) / MEMORY_GLOW.open);
  return {
    alpha: 1,
    flash:
      ms < covered
        ? smooth((ms - MEMORY_GLOW.rush) / (MEMORY_GLOW.flash / 2))
        : 1 - smooth(2.5 * opened),
    open: opened ** 1.5,
    reach: from.reach + (FULL_WIDTH - from.reach) * rushed ** 3,
    sway: ms < covered ? from.sway + (1 - from.sway) * rushed : 1 - smooth(opened),
  };
}

type Colour = readonly [number, number, number];
const channels = (hex: string): Colour => {
  const value = hexColour(hex);
  return [value >> 16, (value >> 8) & 255, value & 255];
};
/** Light at the view's edge and round the opening circle, bright purple between. */
const LIGHT = channels(UNLISTED_COLOURS.memoryGlowEdge);
const PURPLE = channels(UNLISTED_COLOURS.memoryGlowRim);

/**
 * Writes the glow's field for a view of the given width over height: a fuzzy light in from every
 * edge, its inner rim wavering with time, cut by the circle opening from the centre.
 */
export function writeMemoryGlow(
  {
    aspect,
    height,
    width,
  }: { readonly aspect: number; readonly height: number; readonly width: number },
  data: Uint8ClampedArray,
  seconds: number,
  { flash, open, reach }: Pick<MemoryGlowFrame, "flash" | "open" | "reach">,
): void {
  const soft = Math.max(1e-6, Math.min(reach, 0.4));
  const waver = Math.min(0.35 * reach, 0.12);
  // The circle's radius in half view heights, past the corners once fully open.
  const circle = open * (Math.hypot(aspect, 1) + 0.3);
  for (let row = 0; row < height; row++) {
    const y = (2 * row + 1) / height - 1;
    for (let column = 0; column < width; column++) {
      const x = ((2 * column + 1) / width - 1) * aspect;
      // Depth in from the nearest edge, in half view heights, with rounded corners.
      const across = clamp01(1 - (aspect - Math.abs(x)));
      const depth = 1 - Math.min(1, (across ** 14 + Math.abs(y) ** 14) ** (1 / 14));
      const wave =
        0.5 * Math.sin(5 * x + 2.1 * seconds) * Math.cos(6 * y - 1.7 * seconds) +
        0.3 * Math.sin(9 * y - 3.1 * seconds + 4 * x) +
        0.2 * Math.sin(17 * (x - y) + 4.7 * seconds);
      const cover = smooth((reach + waver * wave - depth) / soft);
      const outside = open > 0 ? Math.hypot(x, y) - circle : 1;
      const rim = open > 0 ? 1 - smooth(outside / 0.45) : 0;
      const light = Math.max(rim, cover * (1 - depth) ** 4);
      const offset = 4 * (row * width + column);
      for (let channel = 0; channel < 3; channel++) {
        const glow = PURPLE[channel]! + (LIGHT[channel]! - PURPLE[channel]!) * light;
        data[offset + channel] = glow + (255 - glow) * flash;
      }
      data[offset + 3] = 255 * cover * (open > 0 ? smooth(outside / 0.18 + 1) : 1);
    }
  }
}
