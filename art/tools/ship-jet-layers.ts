// Ada's exhaust: a teardrop plume in two flat tones, the outer flame and its core, rooted at the
// centre of each engine mouth. Widths are half widths in ship units and lengths are multiples of
// the jet length; both are the same at every Engine level, on every paint. The plumes take the
// hull's keyline with it, round the hull and plumes as one shape.
import type { PlumeLayer } from "./ship-plume.ts";

export const JET_LENGTH = { base: 6, scale: 24, exponent: 2 };
// The plume outline as [fraction of the layer's length, fraction of its half width].
export const JET_PROFILE = [
  [0, 0.85],
  [0.1, 1],
  [0.28, 1],
  [0.5, 0.7],
  [0.8, 0.3],
  [1, 0],
] as const;
// The outer flame reaches 1 jet length and the core 0.55.
export const JET_SHAPE = {
  outer: { width: 4.2, length: 1 },
  core: { width: 1.6, length: 0.55 },
} as const;
// The envelope that places plume roots and occluders: 5.8 units either side of the axis and 1.1
// jet lengths, past the outer flame, so a flame never leaves its occluded region.
export const PLUME_ENVELOPE = { width: 5.8, length: 1.1 } as const;
/** A plume's widest half width and longest reach in ship units at jet length `length`. */
export const plumeReach = (length: number) => ({
  halfWidth: PLUME_ENVELOPE.width,
  length: length * PLUME_ENVELOPE.length,
});
// Reverse plumes: the same layers at this share of the widths, on a jet length in ship units of
// `reach * (base + scale * f)`, so they outreach the forward plumes, which the wings partly hide.
export const RETRO_JET = { width: 0.5, reach: 1, length: { base: 14.85, scale: 23.1 } } as const;
// Colours by Engine level at f = 0 and f = 1, one palette on every field and in every view:
// blue at level 1, red at level 2 and amber-yellow at level 3.
export const JET_LEVELS = [
  { level: 1, outer: ["#2585d0", "#2585d0"], core: ["#64caff", "#64caff"] },
  { level: 2, outer: ["#a62c22", "#e74b35"], core: ["#f0895d", "#ffcab0"] },
  { level: 3, outer: ["#b77d22", "#e8ba3c"], core: ["#f3d46c", "#fff0a6"] },
] as const;

type Pair = readonly [string, string];
const round = (value: number) => Math.round(value * 1e6) / 1e6;

/** The plume layers in draw order, their widths scaled for reverse exhaust. */
export function jetLayers(
  { core, outer }: { core: Pair; outer: Pair },
  width = 1,
): (PlumeLayer & { name: string })[] {
  return [
    {
      name: "outer",
      colors: outer,
      ...JET_SHAPE.outer,
      width: round(JET_SHAPE.outer.width * width),
    },
    { name: "core", colors: core, ...JET_SHAPE.core, width: round(JET_SHAPE.core.width * width) },
  ];
}
