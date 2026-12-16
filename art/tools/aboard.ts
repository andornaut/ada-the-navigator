// Aboard pages (art/aboard.md): the title ship over the current galaxy's live field, zoomed out.
// Art supplies the flat holodisk frames, registered to the ship's 96 px frame, and aboard.json:
// the field zoom, the jump-home jets and tint, and the holodisk sequence.
// Usage: node art/tools/aboard.ts writes public/art/aboard-holodisk-sheet.svg and
// public/art/aboard.json, places the holodisk frames' core manifest entries and links aboard.json
// as `aboard`. Reruns are byte-identical.
import { deepStrictEqual } from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { packAtlas } from "@andornaut/art-kit/build/atlasLayout";

import { jetPlumes, readEngineJets, readJetMouths } from "../../src/art/shipJets.ts";
import { aboardTitleShip } from "./aboard-title-ship.ts";
import { editManifest, linkData, placeEntries, readManifest } from "./manifest.ts";
import { INK } from "./palette.ts";
import { json, SHIP_HEADING_CONTRACT } from "./projection.ts";
import { FRAME } from "./ship-model.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));
const readJson = (file: string) => JSON.parse(readFileSync(art + file, "utf8"));

type Xy = readonly [number, number];
type Box = { x0: number; y0: number; x1: number; y1: number };

// The live field's scale on aboard pages, as a share of play scale.
const FIELD_ZOOM = 0.35;
// Jump home: Engine 2's jets and a multiply tint over the field.
const EMERGENCY = { engineLevel: 2, multiply: "#ff9e94" } as const;
// Ada's flight keyline, 0.25 logical px at the 42 px flight size, in frame px.
const KEYLINE = (0.25 * FRAME) / 42;
// The holodisk frames' ink rim and their margin round every addition, frame px.
const RIM = 0.35;
const MARGIN = 1;
const HOLODISK = { pink: "#ffb3ec", magenta: "#e868c8", plum: "#a83a96" } as const;
const ASTRA = "#8fe0f2";
const HOLDS = [400, 250, 400, 600];

// The title ship's frame (title-screen.json) and its hull faces in the material geometry.
const verify = process.argv.includes("--verify");
const title =
  verify && process.env.ADA_ART_INSTALLED_TITLE !== undefined
    ? JSON.parse(process.env.ADA_ART_INSTALLED_TITLE)
    : readJson("title-screen.json");
const titleShip = aboardTitleShip(title.ship);
const HEADING = titleShip.frame;
const materials = readJson("ship-materials.json") as {
  paths: string[];
  ship: { headings: { index: number; draws: { path: number; slot: string }[] }[] };
};
const draws = materials.ship.headings.find(({ index }) => index === HEADING)!.draws;
const vertices = (path: string): Xy[] => {
  const n = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return Array.from({ length: n.length / 2 }, (_, k) => [n[2 * k]!, n[2 * k + 1]!] as const);
};
const bounds = (points: readonly Xy[]): Box => ({
  x0: Math.min(...points.map(([x]) => x)),
  y0: Math.min(...points.map(([, y]) => y)),
  x1: Math.max(...points.map(([x]) => x)),
  y1: Math.max(...points.map(([, y]) => y)),
});
const grow = (b: Box, d: number): Box => ({
  x0: b.x0 - d,
  y0: b.y0 - d,
  x1: b.x1 + d,
  y1: b.y1 + d,
});
const union = (boxes: readonly Box[]): Box => ({
  x0: Math.min(...boxes.map(({ x0 }) => x0)),
  y0: Math.min(...boxes.map(({ y0 }) => y0)),
  x1: Math.max(...boxes.map(({ x1 }) => x1)),
  y1: Math.max(...boxes.map(({ y1 }) => y1)),
});

const GLAZING = new Set(["canopyHighlight", "canopyRoof", "canopyShade"]);
const canopy = bounds(
  draws
    .filter(({ slot }) => GLAZING.has(slot))
    .flatMap(({ path }) => vertices(materials.paths[path]!)),
);
const CANOPY_CENTRE: Xy = [(canopy.x0 + canopy.x1) / 2, (canopy.y0 + canopy.y1) / 2];
// Astra's drive: on the hull just ahead of the canopy, toward the nose.
const DRIVE: Xy = [
  canopy.x1 + (canopy.x1 - canopy.x0) * 0.225,
  CANOPY_CENTRE[1] + (canopy.y1 - canopy.y0) * 0.35,
];

// The composed ship's ink: hull and the title jets at Engine 1, grown by the keyline.
const engine = readEngineJets(readJson("ship-jets.json"));
const mouths = readJetMouths(titleShip.jetMouths);
if (!engine || !mouths) throw new Error("ship-jets.json or the title's jet mouths do not read");
const titleJets = {
  ...engine,
  headings: engine.headings.map((own, heading) => (heading === HEADING ? mouths : own)),
  length: {
    ...engine.length,
    base: engine.length.base * titleShip.jetLengthScale,
    scale: engine.length.scale * titleShip.jetLengthScale,
  },
  layers: engine.engineLevels[0]!,
};
const plumes = jetPlumes(
  titleJets,
  { displayHeight: FRAME, displayWidth: FRAME, pivot: { x: 0.5, y: 0.5 } },
  HEADING,
  titleShip.jetSpeed,
).flatMap(({ points }) => points.map(({ x, y }) => [x + FRAME / 2, y + FRAME / 2] as const));
const hull = bounds(draws.flatMap(({ path }) => vertices(materials.paths[path]!)));
const shipInk = grow(union([hull, bounds(plumes)]), KEYLINE);

// Numbers: three decimals in frame px, no leading zero.
const n = (v: number) => String(Number(v.toFixed(3)) || 0).replace(/^(-?)0\./, "$1.");
const circle = ([x, y]: Xy, r: number, fill: string) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"/>`;
const ring = ([x, y]: Xy, r: number, width: number, colour: string, opacity: number) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="none" stroke="${colour}" stroke-width="${n(width)}" stroke-opacity="${n(opacity)}"/>`;
const ellipse = ([x, y]: Xy, rx: number, ry: number, fill: string, opacity: number) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" fill-opacity="${n(opacity)}"/>`;

/** Frame `frame`'s flat additions, frame px, and the box they reach. */
function holodisk(frame: number): { body: string; reach: Box } {
  const body: string[] = [];
  const reach: Box[] = [];
  if (frame >= 2) {
    // Astra's light in the canopy: two flat steps, the outer at half the inner's alpha.
    const alpha = (frame === 2 ? 110 : 150) / 255;
    for (const [scale, share] of [
      [1, 0.5],
      [0.55, 1],
    ] as const) {
      const [rx, ry] = [12.25 * scale, 8.57 * scale];
      body.push(ellipse(CANOPY_CENTRE, rx, ry, ASTRA, alpha * share));
      const [cx, cy] = CANOPY_CENTRE;
      reach.push({ x0: cx - rx, y0: cy - ry, x1: cx + rx, y1: cy + ry });
    }
  }
  if (frame >= 1) {
    // The read pulse: a pink ring round the drive, wider each frame.
    const r = ((26 + 16 * frame) * 0.55) / 5.85;
    const width = frame === 1 ? 0.75 : 0.5;
    body.push(ring(DRIVE, r, width, HOLODISK.pink, frame === 1 ? 0.9 : 0.7));
    reach.push(grow(bounds([DRIVE]), r + width / 2));
  }
  // The disk at the drive: magenta in a plum rim, in ink.
  body.push(circle(DRIVE, 1.1 + RIM, `#${INK}`), circle(DRIVE, 1.1, HOLODISK.plum));
  body.push(circle(DRIVE, 0.8, HOLODISK.magenta));
  reach.push(grow(bounds([DRIVE]), 1.1 + RIM));
  if (frame >= 2) {
    // The link: 16 magenta dots in ink round the drive, wider when restored.
    const r = (frame === 2 ? 34 : 58) / 5.85;
    for (let k = 0; k < 16; k++) {
      const a = (2 * Math.PI * k) / 16;
      const dot: Xy = [DRIVE[0] + Math.cos(a) * r, DRIVE[1] + Math.sin(a) * r * 0.6];
      body.push(circle(dot, 0.6 + RIM, `#${INK}`), circle(dot, 0.6, HOLODISK.magenta));
      reach.push(grow(bounds([dot]), 0.6 + RIM));
    }
  }
  return { body: body.join(""), reach: union(reach) };
}

const ids = [0, 1, 2, 3].map((k) => `aboard-holodisk-${k}`);
const frames = ids.map((id, k) => ({ id, ...holodisk(k) }));
// One box for every frame, on whole frame px, so each frame's `at` is the same.
const outer = union(frames.map(({ reach }) => grow(reach, MARGIN)));
const box = {
  x: Math.floor(outer.x0),
  y: Math.floor(outer.y0),
  width: Math.ceil(outer.x1) - Math.floor(outer.x0),
  height: Math.ceil(outer.y1) - Math.floor(outer.y0),
};
const sheetFile = "aboard-holodisk-sheet.svg";
const wide = box.width * frames.length;
const page = packAtlas({ compare: () => 0, extrude: 0, maxSize: wide, widths: [wide] }, [
  { rectangles: frames.map(() => ({ width: box.width, height: box.height })), value: sheetFile },
])?.pages[0];
const slots = page?.placed[0]?.at;
if (!page || slots?.length !== frames.length) throw new Error("Cannot pack the holodisk frames");
// Each root is extracted on its own: its viewBox is the frame-px box, x and y only place it.
const roots = frames.map(({ id, body }, k) => {
  const { x, y } = slots[k]!;
  return `<svg id="${id}" x="${x}" y="${y}" width="${box.width}" height="${box.height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}">${body}</svg>`;
});
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${page.height}" viewBox="0 0 ${wide} ${page.height}">${roots.join("")}</svg>\n`;
const at = { x: box.x, y: box.y };
const entries = ids.map((id) => ({
  id,
  path: `/art/${sheetFile}`,
  width: box.width,
  height: box.height,
  displayWidth: box.width,
  displayHeight: box.height,
  facing: "front",
  pivot: { x: 0, y: 0 },
  at,
  svgSheet: true,
}));

// The aboard canvas, placed by the story camera as a story background is (storybook.md#canvas):
// the ship's frame box on it, and its subject band, everything aboard pages draw (the ship ink
// and every holodisk frame). The ship takes the largest whole frame size whose band fits the
// tightest aboard run strip (the first launch's, 93 rows above the questions page's panel at a
// 360 high view) with 2 px spare above and below. Its horizontal placement is authored on the aboard canvas.
const CANVAS = { width: 960, height: 540 } as const;
const STRIP = 93;
const SPARE = 2;
const BAND_TOP = 172;
const SHIP_CENTRE_X = 498;
const drawn = union([shipInk, ...frames.map(({ reach }) => reach)]);
let size = Math.floor(((STRIP - 2 * SPARE) * FRAME) / (drawn.y1 - drawn.y0));
const bandRows = (s: number) =>
  Math.ceil(BAND_TOP + ((drawn.y1 - drawn.y0) * s) / FRAME) - BAND_TOP;
while (bandRows(size) > STRIP - 2 * SPARE) size--;
const ship = {
  centre: {
    x: SHIP_CENTRE_X,
    y: Number((BAND_TOP - ((drawn.y0 - FRAME / 2) * size) / FRAME).toFixed(2)),
  },
  size,
};
const subject = { top: BAND_TOP, bottom: BAND_TOP + bandRows(size) };

const aboard = json({
  version: 1,
  shipHeadings: SHIP_HEADING_CONTRACT,
  frame: HEADING,
  field: { zoom: FIELD_ZOOM },
  canvas: CANVAS,
  // The title ship's 96 px frame drawn `size` square about `centre`, canvas logical px.
  ship,
  subject,
  emergency: EMERGENCY,
  // The holodisk sequence in story-overnight.json's step schema; each overlay's `at` is its
  // top-left in the ship's frame px, drawn at the ship frame's scale.
  holodisk: {
    overlays: Object.fromEntries(ids.map((id) => [id, { at }])),
    steps: ids.map((id, k) => ({ overlay: id, fadeMs: 0, holdMs: HOLDS[k] })),
    durationMs: HOLDS.reduce((sum, ms) => sum + ms, 0),
    reducedMotion: [
      { overlay: ids[0], fadeMs: 0, holdMs: 0 },
      { overlay: ids[3], fadeMs: 300, holdMs: 0 },
    ],
    reducedMotionMs: 300,
    exitFadeMs: 200,
  },
});
if (verify) {
  const core = readManifest("core");
  deepStrictEqual(
    core.assets.filter(({ id }) => id.startsWith("aboard")),
    entries,
  );
  deepStrictEqual(core.aboard, "/art/aboard.json");
  deepStrictEqual(Object.hasOwn(core, "aboardHolodisk"), false);
  deepStrictEqual(readFileSync(art + sheetFile, "utf8"), sheet);
  deepStrictEqual(readFileSync(`${art}aboard.json`, "utf8"), aboard);
} else {
  writeFileSync(art + sheetFile, sheet);
  placeEntries("core", "aboard", entries);
  writeFileSync(`${art}aboard.json`, aboard);
  editManifest("core", (manifest) => {
    delete (manifest as Record<string, unknown>).aboardHolodisk;
  });
  linkData("core", { aboard: "/art/aboard.json" });
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const toCanvas = (y: number) => ship.centre.y + ((y - FRAME / 2) * size) / FRAME;
console.log(
  JSON.stringify({
    canopy: [canopy.x0, canopy.y0, canopy.x1, canopy.y1].map(round1),
    drive: DRIVE.map(round1),
    box,
    ship,
    subject,
    shipInk: [round1(toCanvas(shipInk.y0)), round1(toCanvas(shipInk.y1))],
    drawn: [round1(toCanvas(drawn.y0)), round1(toCanvas(drawn.y1))],
  }),
);
