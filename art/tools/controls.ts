import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type { Frame } from "@andornaut/art-kit/build/grid";
import { decodePng } from "@andornaut/art-kit/build/png";
import type { Tag } from "@andornaut/art-kit/build/raster";
import type { Margins } from "@andornaut/art-kit/build/spriteSheet";
import { writeSprites } from "./sprite-sheet.ts";

type Colours = Readonly<Record<string, string>>;

// Recolours Chibi's control sheets to Ada's dark lavender palette, squares the bottom corners
// of the text button skins and shortens their lip to 2. Frame and tag metadata comes from the
// source sheet; the button slices keep the source's left, top and right margins and lose
// LIP_TRIM rows from the bottom.
// Usage: node art/tools/controls.ts <chibis-way-home checkout>/public/art/sprites
const RECOLOURS: Readonly<Record<string, Colours>> = {
  "ui-button": { "5a6988": "5f5980", "8b9bb4": "9690b4" },
  "ui-button-primary": {
    "262b44": "8a7148",
    "3a4466": "bfa06f",
    "5a6988": "d2b886",
    c0cbdc: "2f2d3d",
  },
  // Story route choices: the story teal face, its lip and highlight the primary button's Oklab steps
  // from its face (lip L -0.159, a -0.003, b -0.009; highlight L +0.071, a -0.007, b -0.002).
  "ui-button-story": {
    "262b44": "1d9793",
    "3a4466": "65c9bf",
    "5a6988": "75e2d7",
    c0cbdc: "2f2d3d",
  },
  // The Projects tab while a project is unfunded: a soft pink face, with the lip and highlight the
  // primary button's Oklab steps from it, as for the story face.
  "ui-button-project": {
    "262b44": "c1617c",
    "3a4466": "fa90a6",
    "5a6988": "ffa9be",
    c0cbdc: "2f2d3d",
  },
  // Shop item rows: a darker face over the card, with the lip in the card shade.
  "ui-button-tile": { "5a6988": "2f2d3d", "8b9bb4": "46425e" },
  "ui-focus": { fee761: "ead4aa" },
  "ui-settings-card": { "8b9bb4": "2f2d3d", c0cbdc: "3b3850", ffffff: "6b6685" },
};

// Per-tag colours, applied over RECOLOURS. Chibi's secondary button uses one colour for the
// enabled top highlight and the disabled face. The tile's highlight takes the secondary
// button's Oklab step from its face (L +0.064, a -0.001, b +0.004).
const TAG_RECOLOURS: Readonly<Record<string, Readonly<Record<string, Colours>>>> = {
  "ui-button": {
    disabled: { c0cbdc: "2f2d3d" },
    normal: { c0cbdc: "aaa4c6" },
    pressed: { c0cbdc: "aaa4c6" },
  },
  "ui-button-tile": {
    disabled: { c0cbdc: "2f2d3d" },
    normal: { c0cbdc: "58546e" },
    pressed: { c0cbdc: "58546e" },
  },
};

// Sheets drawn from a differently named source sheet.
const SOURCES: Readonly<Record<string, string>> = {
  "ui-button-project": "ui-button-primary",
  "ui-button-story": "ui-button-primary",
  "ui-button-tile": "ui-button",
};
const BUTTON_SHEETS = new Set([
  "ui-button",
  "ui-button-primary",
  "ui-button-project",
  "ui-button-story",
  "ui-button-tile",
]);

// Chibi's button lip is 4; Ada's is 2, matching the 2 row top edge, so each face centres on its
// button. The normal face grows into the top 2 lip rows and the pressed face, sunk 2, reaches
// the bottom. The disabled frame stays flat.
const LIP_TRIM = 2;
const SOURCE_LIP = 4;

function repeatRow(row: Frame[number] | undefined, count: number): Frame {
  if (!row) {
    throw new RangeError("Button frame lacks the row to repeat");
  }
  return Array.from({ length: count }, () => [...row]);
}

function trimLip(frame: Frame, tag: string | undefined): Frame {
  const height = frame.length;
  if (tag === "normal") {
    return [
      ...frame.slice(0, height - SOURCE_LIP),
      ...repeatRow(frame[height - SOURCE_LIP - 1], LIP_TRIM),
      ...frame.slice(height - SOURCE_LIP + LIP_TRIM),
    ];
  }
  if (tag === "pressed") {
    if (frame.slice(height - LIP_TRIM).some((row) => row.some((pixel) => pixel !== null))) {
      throw new RangeError("Pressed button frame has pixels below its face");
    }
    return [
      ...frame.slice(0, height - LIP_TRIM),
      ...repeatRow(frame[height - LIP_TRIM - 1], LIP_TRIM),
    ];
  }
  return frame;
}

interface AsepriteData {
  frames: Record<
    string,
    { duration: number; frame: { h: number; w: number; x: number; y: number } }
  >;
  meta: {
    frameTags: { from: number; name: string; to: number }[];
    slices?: { keys: { center: { h: number; w: number; x: number; y: number } }[] }[];
  };
}

const output = fileURLToPath(new URL("../../public/art/ui/sprites/", import.meta.url));

function hex(byte: number): string {
  return byte.toString(16).padStart(2, "0");
}

async function recolour(
  source: string,
  colours: Colours,
  byTag: Readonly<Record<string, Colours>>,
  key: string,
): Promise<void> {
  const from = SOURCES[key] ?? key;
  const image = decodePng(await readFile(`${source}/${from}.png`));
  const data = JSON.parse(await readFile(`${source}/${from}.json`, "utf8")) as AsepriteData;
  const frameTags = Object.keys(data.frames).map(
    (_, index) => data.meta.frameTags.find(({ from, to }) => from <= index && index <= to)?.name,
  );
  const frameColours = frameTags.map((tag) => ({ ...colours, ...(tag ? byTag[tag] : {}) }));
  const unused = new Set([colours, ...Object.values(byTag)].flatMap((map) => Object.keys(map)));
  let frames: Frame[] = Object.values(data.frames).map(({ frame: { h, w, x, y } }, index) =>
    Array.from({ length: h }, (_, row) =>
      Array.from({ length: w }, (_, column) => {
        const at = ((y + row) * image.width + x + column) * 4;
        const [r = 0, g = 0, b = 0, a = 0] = image.data.subarray(at, at + 4);
        if (a !== 0 && a !== 255) {
          throw new RangeError(`${key} has partial alpha at ${x + column},${y + row}`);
        }
        if (a === 0) {
          return null;
        }
        const colour = hex(r) + hex(g) + hex(b);
        unused.delete(colour);
        return frameColours[index]?.[colour] ?? colour;
      }),
    ),
  );
  if (unused.size > 0) {
    throw new RangeError(`${key} lacks source colours ${[...unused].join(", ")}`);
  }
  const centre = data.meta.slices?.[0]?.keys[0]?.center;
  const button = BUTTON_SHEETS.has(key);
  if (centre && button) {
    for (const frame of frames) {
      for (const row of frame.slice(centre.y + centre.h)) {
        const right = row.length - 1;
        row[0] ??= row[1] ?? null;
        row[right] ??= row[right - 1] ?? null;
      }
    }
    frames = frames.map((frame, index) => trimLip(frame, frameTags[index]));
  }
  const durations = Object.values(data.frames).map((frame) => frame.duration);
  const tags: Tag[] = data.meta.frameTags.map(({ from, name, to }) => [
    name,
    frames.slice(from, to + 1),
    durations.slice(from, to + 1),
  ]);
  const [first] = frames;
  const options: { key: string; margins?: Margins } = { key };
  if (centre && first?.[0]) {
    options.margins = [
      centre.x,
      centre.y,
      first[0].length - centre.x - centre.w,
      first.length - centre.y - centre.h - (button ? LIP_TRIM : 0),
    ];
  }
  await writeSprites({ data: `${output}${key}.json`, sheet: `${output}${key}.png` }, options, tags);
}

const [source] = process.argv.slice(2);
if (!source) {
  throw new Error("Usage: node art/tools/controls.ts <chibi>/public/art/sprites");
}
for (const [key, colours] of Object.entries(RECOLOURS)) {
  await recolour(source, colours, TAG_RECOLOURS[key] ?? {}, key);
}
