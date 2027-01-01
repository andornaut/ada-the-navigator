import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { composeSheet, filledImage, resizeLanczos3 } from "@andornaut/art-kit/build/raster";
import { encodeLossyWebp } from "@andornaut/art-kit/build/webp";
import { format, resolveConfig } from "prettier";

import {
  CINEMATIC_WARP_CELL,
  CINEMATIC_WARP_FRAMES,
  cinematicWarpSheet,
} from "./cinematic-warp-current.ts";
import { linkData, mergeEntries } from "./manifest.ts";
import { blend, fillPolygon, rgba, type RgbaImage } from "./paint.ts";
import { IN_BETWEEN, SHIMMER, SPACE_BG } from "./palette.ts";
import { SHIP_HEADING_CONTRACT, SHIP_HEADINGS } from "./projection.ts";
import { DISPLAY, FRAME } from "./ship-model.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const dataOnly = process.argv.includes("--data-only");
const paintOnly = process.argv.includes("--paint-only");

// The field canvas: 960 by 540 logical px at 1 image px per logical px, like the aboard backdrop.
const CANVAS = { width: 960, height: 540 } as const;
const RED = "e43b44";
// Emergency tint: the shield warning's wash and the red still in-between.
const RED_WASH = 0.15;

const toward = (image: RgbaImage, colour: string, t: number) =>
  blend(image, filledImage(rgba(colour), image.width, image.height), t);
const mix = (from: string, to: string, t: number) => {
  const [a, b] = [rgba(from), rgba(to)];
  return [0, 1, 2].map((c) => Math.round(a[c]! + (b[c]! - a[c]!) * t)) as [number, number, number];
};
// Shapes draw at SS times the frame and reduce onto it, for clean flat edges.
const SS = 2;
const polar = (radius: number, degrees: number): [number, number] => [
  radius * Math.cos((degrees * Math.PI) / 180),
  radius * Math.sin((degrees * Math.PI) / 180),
];

// The warp tunnel: eight flat walls round the jump centre, in nested depth steps that halve in
// size, each wall one tone under the one light from the upper left and each step deeper toward
// the deepest ramp value, with a flat core. Eight wedges run outward on the wall seams, lilac
// and cyan in turn. The phase, 0 to 1, advances the depth by a step and every wedge by its run.
const TUNNEL = {
  sides: 8,
  // Depth steps drawn, the outermost reaching past the canvas corners.
  steps: 4,
  // The outermost step's corner radius as a share of the canvas half-diagonal.
  reach: 1.1,
  light: [-0.6, -0.8],
  // A wall is lit above this share of the light and shaded below its negative.
  facing: 0.45,
  // How far the deepest step moves toward the deepest ramp value.
  darkness: 0.72,
  wedges: { length: 46, halfWidth: 2.2, from: 0.16, run: 0.5, stagger: 0.37 },
} as const;

function tunnel(phase: number): RgbaImage {
  const { height, width } = CANVAS;
  const out = filledImage(rgba(IN_BETWEEN[2]), width * SS, height * SS);
  const [cx, cy] = [(width * SS) / 2, (height * SS) / 2];
  const reach = Math.hypot(width / 2, height / 2) * TUNNEL.reach * SS;
  const corner = 180 / TUNNEL.sides;
  const paint = (tone: readonly number[]) => [...tone, 255] as unknown as ReturnType<typeof rgba>;
  const radius = (step: number) => reach * 0.5 ** (step - phase);
  for (let step = 0; step < TUNNEL.steps; step++) {
    const depth = Math.min(1, (step + 1 - phase) / TUNNEL.steps);
    for (let i = 0; i < TUNNEL.sides; i++) {
      const [a0, a1] = [corner + 2 * corner * i, corner + 2 * corner * (i + 1)];
      const middle = (((a0 + a1) / 2) * Math.PI) / 180;
      // The wall faces the jump centre.
      const lit = -Math.cos(middle) * -TUNNEL.light[0] - Math.sin(middle) * -TUNNEL.light[1];
      const wall =
        lit > TUNNEL.facing ? IN_BETWEEN[3] : lit > -TUNNEL.facing ? IN_BETWEEN[2] : IN_BETWEEN[1];
      const at = (r: number, degrees: number): [number, number] => {
        const [x, y] = polar(r, degrees);
        return [cx + x, cy + y];
      };
      fillPolygon(
        out,
        [
          at(radius(step), a0),
          at(radius(step), a1),
          at(radius(step + 1), a1),
          at(radius(step + 1), a0),
        ],
        paint(mix(wall, IN_BETWEEN[0], TUNNEL.darkness * depth)),
      );
    }
  }
  fillPolygon(
    out,
    Array.from({ length: TUNNEL.sides }, (_, i): [number, number] => {
      const [x, y] = polar(radius(TUNNEL.steps), corner + 2 * corner * i);
      return [cx + x, cy + y];
    }),
    paint(rgba(IN_BETWEEN[0]).slice(0, 3)),
  );
  const { from, halfWidth, length, run, stagger } = TUNNEL.wedges;
  for (let i = 0; i < TUNNEL.sides; i++) {
    const seam = corner + 2 * corner * i;
    const start = reach * (from + run * ((phase + i * stagger) % 1));
    const [bx, by] = polar(start, seam);
    const [tx, ty] = polar(start + length * SS, seam);
    const [nx, ny] = polar(halfWidth * SS, seam + 90);
    fillPolygon(
      out,
      [
        [cx + bx, cy + by],
        [cx + tx + nx, cy + ty + ny],
        [cx + tx - nx, cy + ty - ny],
      ],
      rgba(i % 2 === 1 ? SHIMMER : IN_BETWEEN[4]),
    );
  }
  return resizeLanczos3(width, height, out);
}

// Reduced motion holds a still tunnel 45% toward the space background.
const still = toward(tunnel(0), SPACE_BG, 0.45);
const FIELDS: readonly (readonly [string, RgbaImage])[] = [
  ["still", still],
  ["still-emergency", toward(still, RED, RED_WASH)],
];

// The cinematic warp's last fallback, which the renderer turns.
const TUNNEL_SHEET: readonly (readonly [string, RgbaImage])[] = [["t3", tunnel(0.5)]];

const fieldSheet = composeSheet(
  { columns: 1, cellWidth: CANVAS.width, cellHeight: CANVAS.height },
  FIELDS.map(([, image]) => image),
);
// The field and tunnel sheets are opaque lossy WebP at quality 90: every alpha byte maps to 255
// and the stored RGB channels are encoded without compositing.
const OPAQUE_WEBP = { quality: 90, method: 6, alphaQuality: 100, exact: false } as const;
const CINEMATIC_TUNNEL = "cinematic-warp-current";
if (!dataOnly && !paintOnly) {
  writeFileSync(
    `${art}quantum-jump-field.webp`,
    await encodeLossyWebp(OPAQUE_WEBP, {
      ...fieldSheet,
      data: fieldSheet.data.map((channel, index) => (index % 4 === 3 ? 255 : channel)),
    }),
  );
}
const tunnelSheet = composeSheet(
  { columns: 1, cellWidth: CANVAS.width, cellHeight: CANVAS.height },
  TUNNEL_SHEET.map(([, image]) => image),
);
if (!dataOnly && !paintOnly) {
  writeFileSync(
    `${art}quantum-jump-tunnel.webp`,
    await encodeLossyWebp(OPAQUE_WEBP, {
      ...tunnelSheet,
      data: tunnelSheet.data.map((channel, index) => (index % 4 === 3 ? 255 : channel)),
    }),
  );
}

const entry = (
  id: string,
  image: RgbaImage,
  frameWidth: number,
  frameHeight: number,
  names: readonly string[],
) => ({
  id,
  path: `/art/${id}.webp`,
  width: image.width,
  height: image.height,
  displayWidth: frameWidth,
  displayHeight: frameHeight,
  facing: "front",
  pivot: { x: 0.5, y: 0.5 },
  frameWidth,
  frameHeight,
  frames: Object.fromEntries(names.map((name, i) => [name, i])),
});
if (!dataOnly && !paintOnly) {
  const cinematic = cinematicWarpSheet();
  writeFileSync(`${art}${CINEMATIC_TUNNEL}.webp`, await encodeLossyWebp(OPAQUE_WEBP, cinematic));
  mergeEntries("core", (id) => id.startsWith("quantum-jump") || id === CINEMATIC_TUNNEL, [
    entry(
      "quantum-jump-field",
      fieldSheet,
      CANVAS.width,
      CANVAS.height,
      FIELDS.map(([name]) => name),
    ),
    entry(
      "quantum-jump-tunnel",
      tunnelSheet,
      CANVAS.width,
      CANVAS.height,
      TUNNEL_SHEET.map(([name]) => name),
    ),
    entry(
      CINEMATIC_TUNNEL,
      cinematic,
      CINEMATIC_WARP_CELL.width,
      CINEMATIC_WARP_CELL.height,
      CINEMATIC_WARP_FRAMES,
    ),
  ]);
}

const effect = {
  version: 1,
  shipHeadings: SHIP_HEADING_CONTRACT,
  warp: {
    // World angle 270 degrees: the small cinematic hull flies up the screen.
    heading: (SHIP_HEADINGS * 270) / 360,
    displayScale: DISPLAY / FRAME,
    tunnel: "quantum-jump-tunnel",
  },
  emergency: {
    charge: { wash: { colour: `#${RED}`, alpha: RED_WASH } },
    still: "still-emergency",
  },
  reducedMotion: {
    durationMs: 900,
    still: "still",
    steps: [
      { fromMs: 0, toMs: 100, show: "source" },
      { fromMs: 100, toMs: 400, crossFade: ["source", "still"] },
      { fromMs: 400, toMs: 550, show: "still" },
      { fromMs: 550, toMs: 750, crossFade: ["still", "destination"] },
      { fromMs: 750, toMs: 900, show: "destination" },
    ],
    // The ship holds still at its place above the cross-fade, then cross-fades into the
    // destination's ship (or out, on a destination without it).
    ship: { holdToMs: 550, crossFadeToMs: 750 },
  },
};
const dataPath = `${art}quantum-jump.json`;
if (!paintOnly) {
  writeFileSync(dataPath, JSON.stringify(effect));
  writeFileSync(
    dataPath,
    await format(readFileSync(dataPath, "utf8"), {
      ...(await resolveConfig(dataPath)),
      filepath: dataPath,
    }),
  );
}

// The core manifest names the effect data next to the space palette.
if (!dataOnly && !paintOnly) {
  linkData("core", { quantumJump: "/art/quantum-jump.json" });
}
