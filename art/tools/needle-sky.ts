// Needle's edge-on band: a thin line of silver stars across the sky, fixed to the screen like the
// backdrop haze and drawn at runtime from band.json, since its 10 px core strip and 1 to 2 px
// stars need full resolution. Contract: art/needle.md (Space look).
// Usage: node art/tools/needle-sky.ts
import { writeFileSync } from "node:fs";

import { contrast } from "@andornaut/art-kit/build/colour";

import { linkData } from "./manifest.ts";
import { FIELD, MARKER, OUT, over, PUBLIC } from "./needle-common.ts";
import { json, round } from "./projection.ts";

// The line stays within the backdrop rocks' 1.8:1 cap at its peak.
const CAP = 1.8;
// Two flat strips across the band's line, `alpha` within `halfWidth` px either side of it.
const PROFILE = [
  { name: "haze", halfWidth: 22, alpha: 0.07 },
  { name: "core", halfWidth: 5, alpha: 0.11 },
];
const peak = PROFILE.reduce((sum, { alpha }) => sum + alpha, 0);
const peakContrast = contrast(over(MARKER, peak, FIELD).slice(1), FIELD.slice(1));
if (peakContrast > CAP) {
  throw new Error(`band peak ${peakContrast.toFixed(2)}:1 is over the ${CAP}:1 cap`);
}

writeFileSync(
  `${OUT}band.json`,
  json({
    version: 1,
    color: MARKER,
    layer: "backdrop",
    anchor: "view",
    through: [0.5, 0.4],
    angle: -6,
    parallax: 0,
    profile: PROFILE,
    // Point `i` sits `-extent + i pitch` px along the line and `offsets[i mod n]` px across it.
    specks: {
      pitch: 9,
      extent: 380,
      offsets: [-9, 4, -2, 11, -6, 7, 0, -11, 9, -4],
      alpha: 0.55,
      size: 1,
    },
    stars: { color: "#F1ECE6", pitch: 240, extent: 360, offsets: [5, -6, 3, -4], size: 2 },
  }),
);
linkData("needle", { needleBand: `${PUBLIC}band.json` });
console.log(`band peak alpha ${round(peak)}, ${peakContrast.toFixed(2)}:1`);
