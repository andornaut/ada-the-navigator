import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";

import { UNLISTED_COLOURS } from "../../data/uiColours.ts";

/** The memory celebration's timing and strength (art/aboard.md "Memory celebration"). */
export const MEMORY_GLOW = {
  /** The strongest screen bend (setWarpBend). */
  bend: 0.09,
  /** The burst's last stage, ms: white clears to the game. */
  clear: 900,
  /** The glow's drawn field, stretched smoothly over the view, which leaves its edge soft. */
  field: { height: 54, width: 96 },
  /** The burst's first stage, ms: purple closes in. */
  flood: 1100,
  /** The glow grows into each page's strength over this many ms. */
  grow: 900,
  /** Reduced motion, ms: the purple covers and clears in place, with no white. */
  reducedClear: 500,
  reducedCover: 500,
  /** The largest screen shake, as a percentage of the view. */
  shake: 0.9,
  /** The burst's second stage, ms: the purple turns white. */
  white: 450,
} as const;

/** One frame of the celebration: how far the purple reaches, and what the screen does under it. */
export interface MemoryGlowFrame {
  /** The whole layer's opacity. */
  readonly alpha: number;
  /** The purple's reach from the edges: 0 none, 1 the whole view. */
  readonly reach: number;
  /** The mix from purple to white. */
  readonly white: number;
  /** The shake and bend's strength, 0 to 1. */
  readonly sway: number;
}

const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** The steady glow at a page's strength, 0 to 1. */
export function glowFrame(strength: number): MemoryGlowFrame {
  return { alpha: 1, reach: 0.15 * strength, sway: 0.4 * strength, white: 0 };
}

/** The burst's length, and when the view is covered so the page can change beneath it. */
export function burstTimes(reduced: boolean): { readonly covered: number; readonly end: number } {
  const covered = reduced ? MEMORY_GLOW.reducedCover : MEMORY_GLOW.flood + MEMORY_GLOW.white;
  return { covered, end: covered + (reduced ? MEMORY_GLOW.reducedClear : MEMORY_GLOW.clear) };
}

/** The burst at `ms`, over a glow of `strength`: its own purple starts from the bare edges. */
export function burstFrame(ms: number, strength: number, reduced: boolean): MemoryGlowFrame {
  const { covered, end } = burstTimes(reduced);
  const cleared = smooth((ms - covered) / (end - covered));
  if (reduced) {
    return { alpha: 1 - cleared, reach: smooth(ms / covered), sway: 0, white: 0 };
  }
  const flood = clamp01(ms / MEMORY_GLOW.flood);
  const { sway } = glowFrame(strength);
  return {
    alpha: 1 - cleared,
    // The purple gathers speed as it closes in.
    reach: flood ** 1.6,
    sway: ms < covered ? sway + (1 - sway) * flood : 1 - cleared,
    white: smooth((ms - MEMORY_GLOW.flood) / MEMORY_GLOW.white),
  };
}

type Colour = readonly [number, number, number];
const channels = (hex: string): Colour => {
  const value = hexColour(hex);
  return [value >> 16, (value >> 8) & 255, value & 255];
};
const EDGE = channels(UNLISTED_COLOURS.memoryGlowEdge);
const RIM = channels(UNLISTED_COLOURS.memoryGlowRim);

/**
 * Writes the glow's field: purple reaching in from every edge, its inner rim wavering with time.
 * A still glow passes the same `seconds` each time.
 */
export function writeMemoryGlow(
  { height, width }: { readonly height: number; readonly width: number },
  data: Uint8ClampedArray,
  seconds: number,
  { reach, white }: Pick<MemoryGlowFrame, "reach" | "white">,
): void {
  const soft = 0.3 + 0.16 * reach;
  // At full reach the wavering rim has passed the centre everywhere.
  const front = reach * (1.2 + soft);
  const waver = Math.min(1, reach * 6);
  for (let row = 0; row < height; row++) {
    const y = (2 * row + 1) / height - 1;
    for (let column = 0; column < width; column++) {
      const x = (2 * column + 1) / width - 1;
      // Depth in from the nearest edge, its corners rounded: 0 at an edge, 1 at the centre.
      const depth = 1 - Math.min(1, (Math.abs(x) ** 5 + Math.abs(y) ** 5) ** 0.2);
      const wave =
        0.07 * Math.sin(5 * x + 1.9 * seconds) * Math.cos(4 * y - 1.3 * seconds) +
        0.05 * Math.sin(9 * y - 2.7 * seconds + 3 * x) +
        0.03 * Math.sin(15 * (x - y) + 4.3 * seconds);
      const cover = smooth((front + wave * waver - depth) / soft);
      const offset = 4 * (row * width + column);
      for (let channel = 0; channel < 3; channel++) {
        const purple = RIM[channel]! + (EDGE[channel]! - RIM[channel]!) * cover * (1 - reach / 2);
        data[offset + channel] = purple + (255 - purple) * white;
      }
      data[offset + 3] = 255 * cover;
    }
  }
}
