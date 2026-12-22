// The start screen's art: the "Ada the Navigator" wordmark in Chibi's 5x7 block lettering
// (chibis-way-home art/tools/logo.ts) and the neutral space field behind the ship.
//
// Writes public/art/ui/title-wordmark.svg, public/art/title-field.png and
// public/art/title-screen.json, with the core manifest's `title-` entries and `titleScreen` link.
// Rebuild with `node art/tools/title-screen.ts`; reruns are byte-identical.
import { deepStrictEqual } from "node:assert";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

import { filledImage } from "@andornaut/art-kit/build/raster";
import { clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";
import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { aboardTitleShip } from "./aboard-title-ship.ts";
import { rgba, type RgbaImage, writePng } from "./paint.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { INK, SPACE_BG } from "./palette.ts";
import { linkData, readManifest, replaceEntries } from "./manifest.ts";
import { json, SHIP_HEADINGS, SHIP_HEADING_CONTRACT } from "./projection.ts";
import { JET_LENGTH, plumeReach } from "./ship-jet-layers.ts";
import { FRAME, mouthEdgeJetMouths } from "./ship-model.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));

// Chibi's GLYPHS for the letters the title uses, plus d, g, r, t, v and N drawn to the same
// rules. g is nine rows: its tail drops two rows below the baseline, so it never reads as a.
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#.#.#", "#..##", "#...#", "#...#"],
  a: [".....", ".....", ".###.", "....#", ".####", "#...#", ".####"],
  d: ["....#", "....#", ".##.#", "#..##", "#...#", "#...#", ".####"],
  e: [".....", ".....", ".###.", "#...#", "#####", "#....", ".####"],
  g: [".....", ".....", ".####", "#...#", "#...#", "#...#", ".####", "....#", ".###."],
  h: ["#....", "#....", "#.##.", "##..#", "#...#", "#...#", "#...#"],
  i: ["..#..", ".....", ".##..", "..#..", "..#..", "..#..", ".###."],
  o: [".....", ".....", ".###.", "#...#", "#...#", "#...#", ".###."],
  r: [".....", ".....", "#.##.", "##..#", "#....", "#....", "#...."],
  t: [".#...", ".#...", "####.", ".#...", ".#...", ".#..#", "..##."],
  v: [".....", ".....", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
};

// Two lines as Chibi's stacked title, each glyph cell `b` px; an `outline` px ink edge round the
// lettering; `gap` px between the line boxes. Line 1 sits `indent` px in, so the lockup's width
// is even and it centres on whole pixels.
const WORDMARK = {
  lines: [
    { text: "Ada the", b: 6, indent: 10 },
    { text: "Navigator", b: 5, indent: 0 },
  ],
  outline: 2,
  gap: 7,
  width: 270,
} as const;
// The hull's front-side face and its white top, as the lettering's face and its top-left rim.
const FILL = "d4dfe9";
const RIM = "ffffff";

type Cell = 0 | 1 | 2 | 3; // clear, ink, fill, rim

/** One line: Chibi's word() with a square-dilated ink outline `outline` px wide. */
function line(
  text: string,
  b: number,
  outline: number,
): { cells: Cell[]; width: number; height: number } {
  const rows = Math.max(...[...text].map((ch) => GLYPHS[ch]?.length ?? 7));
  const cw = 6 * b;
  const width = text.length * cw - b + 2 * outline;
  const height = rows * b + 2 * outline;
  const mask = new Uint8Array(width * height);
  [...text].forEach((ch, i) => {
    if (ch === " ") {
      return;
    }
    const glyph = GLYPHS[ch];
    if (!glyph) {
      throw new Error(`no glyph for ${ch}`);
    }
    glyph.forEach((row, gy) => {
      [...row].forEach((c, gx) => {
        if (c !== "#") {
          return;
        }
        for (let y = 0; y < b; y++) {
          for (let x = 0; x < b; x++) {
            mask[(outline + gy * b + y) * width + outline + i * cw + gx * b + x] = 1;
          }
        }
      });
    });
  });
  const cells: Cell[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        cells.push(!mask[y * width + x - 1] || !mask[(y - 1) * width + x] ? 3 : 2);
        continue;
      }
      let ink = false;
      for (let dy = -outline; dy <= outline && !ink; dy++) {
        for (let dx = -outline; dx <= outline && !ink; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          ink = yy >= 0 && yy < height && xx >= 0 && xx < width && mask[yy * width + xx] === 1;
        }
      }
      cells.push(ink ? 1 : 0);
    }
  }
  return { cells, width, height };
}

/** The lockup as an SVG of one path per colour, each row's runs as unit-high rectangles. */
function wordmark(): { svg: string; width: number; height: number } {
  const lines = WORDMARK.lines.map((l) => ({ ...l, ...line(l.text, l.b, WORDMARK.outline) }));
  const width = WORDMARK.width;
  const height = lines.reduce((sum, l) => sum + l.height, 0) + WORDMARK.gap;
  const grid = new Uint8Array(width * height);
  let top = 0;
  for (const l of lines) {
    if (l.indent + l.width > width) {
      throw new Error(`${l.text} is wider than the lockup`);
    }
    for (let y = 0; y < l.height; y++) {
      for (let x = 0; x < l.width; x++) {
        grid[(top + y) * width + l.indent + x] = l.cells[y * l.width + x]!;
      }
    }
    top += l.height + WORDMARK.gap;
  }
  const colours: Record<number, string> = { 1: INK, 2: FILL, 3: RIM };
  const paths = [1, 2, 3].map((cell) => {
    let d = "";
    for (let y = 0; y < height; y++) {
      let x = 0;
      while (x < width) {
        if (grid[y * width + x] !== cell) {
          x++;
          continue;
        }
        const start = x;
        while (x < width && grid[y * width + x] === cell) {
          x++;
        }
        d += `M${start} ${y}h${x - start}v1h-${x - start}z`;
      }
    }
    return `  <path fill="#${colours[cell]}" d="${d}"/>`;
  });
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">`,
    `  <title>Ada the Navigator</title>`,
    ...paths,
    `</svg>`,
    ``,
  ].join("\n");
  return { svg, width, height };
}

// The field covers play-view logical px x -120 to 840 and y -120 to 540 (960 by 660 at 2 image px
// per logical px): the 720 by 360 game area with 120 of bleed above and at each side and 180
// below, placed from the game area's top-left, so it covers every letterbox band up to 120 deep;
// the camera's space background fills beyond it.
const FIELD = { x: -120, y: -120, width: 960, height: 660, density: 2 } as const;
const ENVIRONMENT = "34333f";
const ENVIRONMENT_DETAIL = "403f4d";
// Cloud banks in flat tones under the one light from the upper left. Each bank is a union of
// discs (centre and radius in play-view px) in its body tone; its lit face, the same union moved
// `lit` px toward the light and clipped to the body, takes the lit tone, so the body tone shows
// as a crescent on the side away from the light. Edges are crisp, antialiased to one image px.
// The banks frame the screen and keep their edges clear of the wordmark, action row and note.
// Tones step up from the space background: the grey banks toward the environment tones, the
// violet one toward the in-between violet `#5f4fa3` at about 0.08 and 0.15.
const LIGHT = [-0.62, -0.78] as const;
const BANKS = [
  {
    discs: [
      [-60, 390, 200],
      [130, 490, 140],
      [-120, 240, 110],
    ],
    body: "2e2c39",
    face: ENVIRONMENT,
    lit: 40,
  },
  {
    discs: [
      [710, -10, 200],
      [850, 170, 130],
    ],
    body: ENVIRONMENT,
    face: "3a3946",
    lit: 36,
  },
  {
    discs: [
      [730, 390, 120],
      [620, 470, 90],
    ],
    body: "2d2a3d",
    face: "312c45",
    lit: 30,
  },
] as const;
// Sparse stars: one-px dust in two quiet tones, and a few two-px lavender points at 0.7. Each
// band of play-view y draws from its own seeded stream at 270 per 960 by 540 (one per 1920 square px),
// and a star stays inside its band.
const STARS = {
  bands: [
    { seed: 7, count: 270, y: 0, height: 540 },
    { seed: 8, count: 60, y: -120, height: 120 },
  ],
  bright: { share: 0.12, size: 2, colour: "c4afcc", alpha: 0.7 },
  dust: { size: 1, colours: [ENVIRONMENT_DETAIL, "57536e"] },
} as const;
// Rects kept clear of stars, in play-view px: the wordmark and the note, each with a margin.
const STAR_CLEAR = [
  { x: 215, y: 142, width: 290, height: 114 },
  { x: 220, y: 312, width: 280, height: 34 },
] as const;

function mix(image: RgbaImage, i: number, colour: readonly number[], alpha: number): void {
  for (let c = 0; c < 3; c++) {
    const k = i * 4 + c;
    image.data[k] = Math.round(image.data[k]! * (1 - alpha) + colour[c]! * alpha);
  }
}

/** How much of the image px `pixel` play-view px wide at (x, y) lies inside a bank's discs. */
function cover(discs: readonly (readonly number[])[], x: number, y: number, pixel: number): number {
  let best = 0;
  for (const [cx, cy, r] of discs) {
    best = Math.max(best, clamp01((r! - Math.hypot(x - cx!, y - cy!)) / pixel + 0.5));
  }
  return best;
}

function field(): RgbaImage {
  const d = FIELD.density;
  const image = filledImage(rgba(SPACE_BG), FIELD.width * d, FIELD.height * d);
  for (let py = 0; py < image.height; py++) {
    const y = FIELD.y + (py + 0.5) / d;
    for (let px = 0; px < image.width; px++) {
      const x = FIELD.x + (px + 0.5) / d;
      const i = py * image.width + px;
      for (const bank of BANKS) {
        const body = cover(bank.discs, x, y, 1 / d);
        if (body === 0) {
          continue;
        }
        mix(image, i, rgba(bank.body), body);
        const face = cover(bank.discs, x - LIGHT[0] * bank.lit, y - LIGHT[1] * bank.lit, 1 / d);
        if (face > 0) {
          mix(image, i, rgba(bank.face), Math.min(body, face));
        }
      }
    }
  }
  const clear = (x: number, y: number, size: number) =>
    STAR_CLEAR.some(
      (r) => x + size > r.x && x < r.x + r.width && y + size > r.y && y < r.y + r.height,
    );
  for (const band of STARS.bands) {
    const random = seededRandom(band.seed);
    const top = band.y - FIELD.y;
    for (let n = 0; n < band.count; n++) {
      const x = Math.floor(lerp(0, FIELD.width, random()));
      const y = Math.floor(lerp(0, band.height, random()));
      const bright = random() < STARS.bright.share;
      const tone = random() < 0.5 ? 0 : 1;
      const size = bright ? STARS.bright.size : STARS.dust.size;
      if (
        clear(FIELD.x + x, band.y + y, size) ||
        x + size > FIELD.width ||
        y + size > band.height
      ) {
        continue;
      }
      const colour = rgba(bright ? STARS.bright.colour : STARS.dust.colours[tone]!);
      const alpha = bright ? STARS.bright.alpha : 1;
      for (let py = (top + y) * d; py < (top + y + size) * d; py++) {
        for (let px = x * d; px < (x + size) * d; px++) {
          mix(image, py * image.width + px, colour, alpha);
        }
      }
    }
  }
  return image;
}

// The start screen ship's plumes: 1.3 times the flight jet length, aimed straight back as in
// flight, each starting on the bottom edge of its lit engine mouth with its start line along it.
// These mouths replace the flight file's mouths at the title frame.
const TITLE_SHIP = { frame: (SHIP_HEADINGS * 292.5) / 360, jetSpeed: 0.8, jetLengthScale: 1.3 };
const titleMouths = mouthEdgeJetMouths(
  FRAME / 2,
  { yaw: TITLE_SHIP.frame },
  plumeReach((JET_LENGTH.base + JET_LENGTH.scale) * TITLE_SHIP.jetLengthScale),
);

const mark = wordmark();
const titleEntries = [
  {
    id: "title-field",
    path: "/art/title-field.png",
    width: FIELD.width * FIELD.density,
    height: FIELD.height * FIELD.density,
    displayWidth: FIELD.width,
    displayHeight: FIELD.height,
    facing: "front",
    pivot: { x: 0, y: 0 },
  },
  {
    id: "title-wordmark",
    path: "/art/ui/title-wordmark.svg",
    width: mark.width,
    height: mark.height,
    displayWidth: mark.width,
    displayHeight: mark.height,
    facing: "front",
    pivot: { x: 0, y: 0 },
  },
];
const titleJson = json({
  version: 1,
  shipHeadings: SHIP_HEADING_CONTRACT,
  background: `#${SPACE_BG}`,
  field: { id: "title-field", at: [FIELD.x, FIELD.y] },
  ship: {
    frame: TITLE_SHIP.frame,
    jetSpeed: TITLE_SHIP.jetSpeed,
    animated: false,
    jetLengthScale: TITLE_SHIP.jetLengthScale,
    jetMouths: titleMouths,
  },
  wordmark: { id: "title-wordmark" },
});
const filesOnly = process.argv.includes("--files-only");
if (filesOnly) {
  const core = readManifest("core");
  deepStrictEqual(
    { entries: core.assets.filter(({ id }) => id.startsWith("title-")), link: core.titleScreen },
    { entries: titleEntries, link: "/art/title-screen.json" },
    "Title manifest registrations changed. Run the aggregate art build.",
  );
  let installed: string;
  let installedShip;
  try {
    installed =
      process.env.ADA_ART_INSTALLED_TITLE ?? readFileSync(`${art}title-screen.json`, "utf8");
    installedShip = aboardTitleShip(JSON.parse(installed).ship);
  } catch (cause) {
    throw new Error(
      "Installed title data is missing or invalid. Run the aggregate title and world art build.",
      { cause },
    );
  }
  deepStrictEqual(
    aboardTitleShip(JSON.parse(titleJson).ship),
    installedShip,
    "Title ship inputs for aboard changed. Run the aggregate title and world art build.",
  );
  const receipt = JSON.parse(
    readFileSync(new URL("../title-fingerprints.json", import.meta.url), "utf8"),
  ) as { outputs: Record<string, string> };
  if (
    createHash("sha256").update(installed).digest("hex") !==
    receipt.outputs["public/art/title-screen.json"]
  ) {
    try {
      execFileSync(
        process.execPath,
        [fileURLToPath(new URL("./aboard.ts", import.meta.url)), "--verify"],
        {
          env: { ...process.env, ADA_ART_INSTALLED_TITLE: installed },
          stdio: ["ignore", "ignore", "pipe"],
        },
      );
    } catch (cause) {
      throw new Error(
        "Installed title data differs from its receipt and Aboard parity failed. Run the aggregate title and world art build.",
        { cause },
      );
    }
  }
}
writeFileSync(`${art}ui/title-wordmark.svg`, svgText(mark.svg));
writePng(`${art}title-field.png`, field(), true);
writeFileSync(`${art}title-screen.json`, titleJson);
if (!filesOnly) {
  replaceEntries(
    "core",
    (id) => id.startsWith("title-"),
    titleEntries,
    (id) => id.startsWith("aboard"),
  );
  linkData("core", { titleScreen: "/art/title-screen.json" });
}
