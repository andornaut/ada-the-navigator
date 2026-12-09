// Review sheet: Ada's flight sprite and start screen ship as main draws them against the
// unified keyline proposal. Set PLAYWRIGHT_MODULE to the installed Playwright module.
// Usage: node art/tools/ship-keyline-review.mjs [output directory]
import { easeProgress } from "@andornaut/game-kit/runtime/motion";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

import { WARP_HEADING, WARP_POSES } from "./ship-poses.ts";
import {
  forwardFlightPlumes,
  forwardFlightPoint,
  readForwardFlightJets,
} from "../../src/art/forwardFlightJets.ts";
import { keylineWidth, LIGHT_FIELD } from "../../src/art/lightField.ts";
import { jetPlumes, readEngineJets, readJetMouths, travelJets } from "../../src/art/shipJets.ts";
import {
  readShipMaterialPalettes,
  readShipMaterials,
  ShipMaterialSources,
} from "../../src/art/shipMaterials.ts";

const output = resolve(process.argv[2] ?? ".check-results/unified-keyline-review");
const art = new URL("../../public/art/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, art), "utf8"));

const HEADINGS = [0, 8, 16, 24, 32, 40, 48, 56];
const STATES = [
  { id: "F25", travel: "forward", speed: 0.25, label: "fwd S" },
  { id: "F60", travel: "forward", speed: 0.6, label: "fwd M" },
  { id: "F100", travel: "forward", speed: 1, label: "fwd L" },
  { id: "R100", travel: "reverse", speed: 1, label: "retro L" },
];
const FIELDS = ["sunflower", "cartwheel", "andromeda", "needle", "whirlpool", "phantom"];
const SCALES = [1, 2, 4];
const TITLE_SCALES = [1, 2];
const LEVEL = 1;
const display = { displayWidth: 42, displayHeight: 42, pivot: { x: 0.5, y: 0.5 } };

// The values main draws with. The flight Engine 1 colours are GameScene's constant.
const scene = readFileSync(new URL("../../src/game/scene.ts", import.meta.url), "utf8");
assert.match(
  scene,
  /ENGINE_ONE_FLIGHT_JET_COLORS = \{\s*core: \[0x64caff, 0x64caff\],\s*outer: \[0x2585d0, 0x2585d0\],/u,
);
const ENGINE_ONE = { core: [0x64caff, 0x64caff], outer: [0x2585d0, 0x2585d0] };
const forwardSource = readFileSync(new URL("../../src/game/sceneForwardJets.ts", import.meta.url));
assert.match(String(forwardSource), /const GROW = 0\.25;/u);
const MAIN_PLUME_INK = 0.25;
const MAIN_HULL_INK = keylineWidth(LIGHT_FIELD, "ship");
assert.equal(MAIN_HULL_INK, 0.5);
// The proposal draws one keyline round the composed hull and plumes at the plume width main
// already draws, the width of the approved ee196e16e mock, for the hull as well.
const UNIFIED_INK = MAIN_PLUME_INK;
// The option row draws the same union at the hull keyline width main draws today.
const ALTERNATIVE_INK = MAIN_HULL_INK;
const TAIL_EDGE = MAIN_PLUME_INK;
const ink = LIGHT_FIELD.ink;
assert.equal(ink, 0x181425);

const galaxies = read("galaxies.json").galaxies;
const backgrounds = FIELDS.map((id) => ({ id, color: galaxies[id].colors.background }));
const paintFile = read("ship-paint.json");
const materials = readShipMaterials(
  { warpHeading: WARP_HEADING, poses: WARP_POSES.map(({ id }) => id) },
  read("ship-materials.json"),
);
const palettes = readShipMaterialPalettes(
  paintFile.schemes.map(({ id }) => id),
  paintFile,
);
assert.ok(materials && palettes);
const sources = new ShipMaterialSources(materials, palettes);
const forwardFile = readEngineJets(read("ship-jets.json"));
const retroFile = readEngineJets(read("ship-retro-jets.json"));
const forwardFlight = readForwardFlightJets(read("ship-forward-flight.json"));
assert.ok(forwardFile && retroFile && forwardFlight);

const plain = ({ alpha, color, points, underHull }) => ({
  alpha,
  color,
  points: points.map(({ x, y }) => ({ x, y })),
  ...(underHull ? { underHull: true } : {}),
});

// GameScene's rear restore for one heading (drawForwardJetComposition).
function rearRestore(jets, heading) {
  const axis = jets.headings[heading][0].axis;
  const endOn = (2 * Math.abs(axis.y)) / Math.hypot(axis.x, 2 * axis.y);
  const lateral = Math.abs(axis.x) / Math.hypot(axis.x, axis.y);
  return Math.max(easeProgress("smoothstep", (lateral - 0.55) / 0.45), endOn ** 4);
}

const cells = HEADINGS.map((heading) => {
  const hull = sources.ship("classic", heading).url;
  const mask = sources.flightMask(heading);
  assert.ok(hull && mask);
  return STATES.map((state) => {
    const jets = travelJets(forwardFile, retroFile, undefined, LEVEL, state.travel, ENGINE_ONE);
    assert.ok(jets);
    if (state.travel === "reverse") {
      const plumes = jetPlumes(jets, display, heading, state.speed).map(plain);
      assert.ok(plumes.some(({ underHull }) => underHull));
      return { ...state, heading, hull, kind: "retro", plumes };
    }
    const flight = forwardFlight[heading];
    const plumes = forwardFlightPlumes(jets, flight, heading, display, state.speed);
    assert.ok(plumes);
    return {
      ...state,
      heading,
      hull,
      kind: "forward",
      tail: mask.tail,
      rear: mask.rear,
      rearRestore: rearRestore(jets, heading),
      split: flight.farMouth !== undefined,
      plumes: plumes.map((plume) => ({
        ...plain(plume),
        near: flight.farMouth !== undefined && plume.mouth !== flight.farMouth,
      })),
      ...(flight.tailEdge
        ? { tailEdge: flight.tailEdge.map((point) => forwardFlightPoint(display, point)) }
        : {}),
    };
  });
});
const reach = Math.max(
  21,
  ...cells
    .flat()
    .flatMap(({ plumes }) =>
      plumes.flatMap(({ points }) => points.map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)))),
    ),
);
const side = 2 * Math.ceil(reach + 2);

// The start screen: Classic ship-52 at 280 px with the title's own mouths and length scale,
// Engine 1 at the title speed. Main uses the authored ramps; the proposal the flight colours.
const title = read("title-screen.json");
const titleFrame = title.ship.frame;
const titleSize = 280;
function titlePlumes(colors) {
  const jets = travelJets(forwardFile, undefined, undefined, LEVEL, "forward", colors);
  const mouths = readJetMouths(title.ship.jetMouths);
  const scale = title.ship.jetLengthScale;
  const titleJets = {
    ...jets,
    headings: jets.headings.map((own, heading) => (heading === titleFrame ? mouths : own)),
    length: { ...jets.length, base: jets.length.base * scale, scale: jets.length.scale * scale },
  };
  const plumes = jetPlumes(
    titleJets,
    {
      displayWidth: titleSize,
      displayHeight: titleSize,
      includeOccluders: true,
      pivot: display.pivot,
    },
    titleFrame,
    title.ship.jetSpeed,
  );
  assert.ok(plumes.length && plumes.every(({ occluders, underHull }) => occluders && !underHull));
  return {
    plumes: plumes.map(plain),
    occluders: plumes[0].occluders.map((region) => region.map(({ x, y }) => ({ x, y }))),
  };
}
const titleMain = titlePlumes(undefined);
const titleProposal = titlePlumes(ENGINE_ONE);
assert.deepEqual(titleMain.occluders, titleProposal.occluders);
const fieldPng = readFileSync(new URL("title-field.png", art)).toString("base64");
// The crop holds the plumes, which reach past the ship's 280 px box.
const titleSide = titleSize + 80;
const titleData = {
  hull: sources.ship("classic", titleFrame).url,
  size: titleSize,
  side: titleSide,
  // The crop in field logical px: the layout centre (378, 84) less the field origin (-120, -120).
  box: { x: 378 + 120 - titleSide / 2, y: 84 + 120 - titleSide / 2 },
  field: "data:image/png;base64," + fieldPng,
  fieldScale: 2,
  main: titleMain,
  proposal: titleProposal,
};

// Composition runs in Chromium on premultiplied float pixels at OVERSAMPLE samples per device
// pixel, then box-filters to device pixels.
async function render({ cells, side, scales, titleScales, ink, inks, title, backgrounds }) {
  const OVERSAMPLE = 4;
  const VARIANTS = ["main", "proposal", "0.5 px option"];
  const display = 42;
  const inkRgb = [(ink >> 16) / 255, ((ink >> 8) & 255) / 255, (ink & 255) / 255];
  const load = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  };
  const canvas = (width, height = width) => {
    const element = document.createElement("canvas");
    element.width = width;
    element.height = height;
    return element.getContext("2d", { willReadFrequently: true });
  };
  const premultiplied = (context, n) => {
    const data = context.getImageData(0, 0, n, n).data;
    const out = new Float32Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3] / 255;
      out[i] = (data[i] / 255) * a;
      out[i + 1] = (data[i + 1] / 255) * a;
      out[i + 2] = (data[i + 2] / 255) * a;
      out[i + 3] = a;
    }
    return out;
  };
  const hex = (color) => "#" + color.toString(16).padStart(6, "0");
  function polygon(points) {
    const path = new Path2D();
    path.moveTo(points[0].x, points[0].y);
    for (const { x, y } of points.slice(1)) path.lineTo(x, y);
    path.closePath();
    return path;
  }
  // A frame of `n` samples, `s` samples per logical px, the origin at the ship's pivot.
  function frame(n, s) {
    const fill = (plumes) => {
      const context = canvas(n);
      context.setTransform(s, 0, 0, s, n / 2, n / 2);
      for (const { alpha, color, points } of plumes) {
        context.globalAlpha = alpha;
        context.fillStyle = hex(color);
        context.fill(polygon(points));
      }
      return premultiplied(context, n);
    };
    const image = (source, size) => {
      const context = canvas(n);
      context.setTransform(s, 0, 0, s, n / 2, n / 2);
      context.drawImage(source, -size / 2, -size / 2, size, size);
      return premultiplied(context, n);
    };
    const paths = (list, size) => {
      const context = canvas(n);
      context.setTransform(s, 0, 0, s, n / 2, n / 2);
      context.translate(-size / 2, -size / 2);
      context.scale(size / 96, size / 96);
      context.fillStyle = "#fff";
      for (const path of list) context.fill(new Path2D(path));
      const rgba = premultiplied(context, n);
      const alpha = new Float32Array(n * n);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
      return alpha;
    };
    const regions = (list) => {
      const context = canvas(n);
      context.setTransform(s, 0, 0, s, n / 2, n / 2);
      context.fillStyle = "#fff";
      for (const points of list) context.fill(polygon(points));
      const rgba = premultiplied(context, n);
      const alpha = new Float32Array(n * n);
      for (let i = 0; i < alpha.length; i++) alpha[i] = rgba[i * 4 + 3];
      return alpha;
    };
    // Binary strip within `half` logical px of segment ab (GameScene's lineCoverage).
    const strip = ([a, b], half) => {
      const out = new Float32Array(n * n);
      const ax = b.x - a.x;
      const ay = b.y - a.y;
      const length2 = ax * ax + ay * ay;
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          const px = (x + 0.5 - n / 2) / s - a.x;
          const py = (y + 0.5 - n / 2) / s - a.y;
          const along = px * ax + py * ay;
          if (along < 0 || along > length2) continue;
          out[y * n + x] = Math.abs(ax * py - ay * px) <= half * Math.sqrt(length2) ? 1 : 0;
        }
      }
      return out;
    };
    return { fill, image, paths, regions, strip };
  }
  const over = (front, back, frontScale) => {
    const out = new Float32Array(back.length);
    for (let i = 0; i < back.length; i += 4) {
      const k = typeof frontScale === "number" ? frontScale : frontScale ? frontScale[i / 4] : 1;
      const fa = front[i + 3] * k;
      for (let c = 0; c < 4; c++) out[i + c] = front[i + c] * k + back[i + c] * (1 - fa);
    }
    return out;
  };
  // Square-kernel growth of the samples whose alpha is at least 0.5, as opaque ink.
  function keyline(rgba, n, radius) {
    const source = new Uint8Array(n * n);
    for (let i = 0; i < source.length; i++) source[i] = rgba[i * 4 + 3] >= 0.5 ? 1 : 0;
    const row = new Uint8Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let hit = 0;
        for (let d = -radius; d <= radius && !hit; d++) {
          const xx = x + d;
          if (xx >= 0 && xx < n) hit = source[y * n + xx];
        }
        row[y * n + x] = hit;
      }
    }
    const grown = new Float32Array(n * n * 4);
    let bounds = [n, n, -1, -1];
    let sourceBounds = [n, n, -1, -1];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        let hit = 0;
        for (let d = -radius; d <= radius && !hit; d++) {
          const yy = y + d;
          if (yy >= 0 && yy < n) hit = row[yy * n + x];
        }
        if (source[y * n + x]) {
          sourceBounds = [
            Math.min(sourceBounds[0], x),
            Math.min(sourceBounds[1], y),
            Math.max(sourceBounds[2], x),
            Math.max(sourceBounds[3], y),
          ];
        }
        if (!hit) continue;
        bounds = [
          Math.min(bounds[0], x),
          Math.min(bounds[1], y),
          Math.max(bounds[2], x),
          Math.max(bounds[3], y),
        ];
        const i = (y * n + x) * 4;
        grown[i] = inkRgb[0];
        grown[i + 1] = inkRgb[1];
        grown[i + 2] = inkRgb[2];
        grown[i + 3] = 1;
      }
    }
    const extension = bounds.map((value, i) => Math.abs(value - sourceBounds[i]));
    if (extension.some((value) => value !== radius)) throw Error("Keyline width mismatch");
    if (bounds[0] === 0 || bounds[1] === 0 || bounds[2] === n - 1 || bounds[3] === n - 1)
      throw Error("Clipped cell");
    return grown;
  }
  function reduce(rgba, n, factor = OVERSAMPLE) {
    const m = n / factor;
    const out = new Float32Array(m * m * 4);
    const weight = 1 / (factor * factor);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const o = (Math.floor(y / factor) * m + Math.floor(x / factor)) * 4;
        for (let c = 0; c < 4; c++) out[o + c] += rgba[i + c] * weight;
      }
    }
    const image = new ImageData(m, m);
    for (let i = 0; i < out.length; i += 4) {
      const a = out[i + 3];
      image.data[i + 3] = Math.round(a * 255);
      for (let c = 0; c < 3; c++) image.data[i + c] = a ? Math.round((out[i + c] / a) * 255) : 0;
    }
    return image;
  }

  // Main, proposal and alternative foregrounds for one cell at `s` samples per logical px.
  function compose(cell, hullImage, s) {
    const n = side * s;
    const f = frame(n, s);
    const body = f.image(hullImage, display);
    const hullInk = keyline(body, n, inks.mainHull * s);
    if (cell.kind === "retro") {
      const halo = f.fill(cell.plumes.filter(({ underHull }) => underHull));
      const jets = f.fill(cell.plumes.filter(({ underHull }) => !underHull));
      const main = over(body, over(jets, over(hullInk, halo)));
      const composed = over(body, jets);
      const unified = (width) => over(composed, keyline(composed, n, width * s));
      return { n, variants: [main, unified(inks.unified), unified(inks.alternative)] };
    }
    const far = f.fill(cell.plumes.filter(({ near }) => !near));
    const near = f.fill(cell.plumes.filter(({ near }) => near));
    const tail = f.paths(cell.tail, display);
    const rear = f.paths(cell.rear, display);
    // GameScene's ForwardJetComposition shader, its tail edge `half` logical px each side.
    const shader = (half) => {
      const edge = cell.tailEdge ? f.strip(cell.tailEdge, half) : null;
      let composed = over(far, body);
      if (!cell.split) {
        const restore = rear.map((value) => Math.max(value, cell.rearRestore));
        composed = over(body, composed, restore);
      } else {
        composed = over(body, composed, tail);
        if (edge) {
          for (let i = 0; i < edge.length; i++) {
            const coverage = edge[i] * far[i * 4 + 3] * (1 - body[i * 4 + 3]);
            for (let c = 0; c < 3; c++) {
              const j = i * 4 + c;
              composed[j] += (inkRgb[c] * composed[i * 4 + 3] - composed[j]) * coverage;
            }
          }
        }
        composed = over(near, composed);
        composed = over(
          body,
          composed,
          tail.map((value) => 1 - value),
        );
      }
      return composed;
    };
    const composed = shader(inks.tailEdge);
    const plumes = new Float32Array(n * n * 4);
    for (let i = 3; i < plumes.length; i += 4) plumes[i] = Math.max(far[i], near[i]);
    const plumeInk = keyline(plumes, n, inks.mainPlume * s);
    const main = over(over(composed, plumeInk), hullInk);
    const wider = shader(inks.alternative);
    return {
      n,
      variants: [
        main,
        over(composed, keyline(composed, n, inks.unified * s)),
        over(wider, keyline(wider, n, inks.alternative * s)),
      ],
    };
  }

  const hulls = new Map();
  for (const cell of cells.flat()) {
    if (!hulls.has(cell.hull)) hulls.set(cell.hull, await load(cell.hull));
  }
  // about:blank has no crypto.subtle. FNV-1a identifies equal foregrounds in the record.
  const digest = (image) => {
    let hash = 0x811c9dc5;
    for (const byte of image.data) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
    return hash.toString(16).padStart(8, "0");
  };

  const sheets = {};
  const measurements = { cells: [] };
  const columns = cells.flat();
  for (const scale of scales) {
    const s = scale * OVERSAMPLE;
    const cellSide = side * scale;
    const labelWidth = 150 * scale;
    const headerHeight = 44 * scale;
    const gap = 2 * scale;
    const groupGap = 8 * scale;
    const width = labelWidth + cells.length * (4 * (cellSide + gap) + groupGap);
    const height =
      headerHeight + backgrounds.length * (VARIANTS.length * (cellSide + gap) + groupGap);
    const sheet = canvas(width, height);
    sheet.fillStyle = "#191724";
    sheet.fillRect(0, 0, width, height);
    sheet.fillStyle = "#f3efe7";
    sheet.font = `${11 * scale}px system-ui, sans-serif`;
    sheet.textBaseline = "middle";
    const columnX = (index) =>
      labelWidth +
      Math.floor(index / 4) * (4 * (cellSide + gap) + groupGap) +
      (index % 4) * (cellSide + gap);
    const rowY = (field, variant) =>
      headerHeight +
      field * (VARIANTS.length * (cellSide + gap) + groupGap) +
      variant * (cellSide + gap);
    columns.forEach((cell, index) => {
      if (index % 4 === 0) sheet.fillText("heading " + cell.heading, columnX(index), 12 * scale);
      sheet.fillText(cell.label, columnX(index), 32 * scale);
    });
    backgrounds.forEach(({ id }, field) => {
      sheet.fillText(id, 6 * scale, rowY(field, 0) + cellSide / 2 - 8 * scale);
      VARIANTS.forEach((label, variant) =>
        sheet.fillText(
          label,
          6 * scale,
          rowY(field, variant) + cellSide / 2 + (variant ? 0 : 8 * scale),
        ),
      );
    });
    for (const [index, cell] of columns.entries()) {
      const { variants, n } = compose(cell, hulls.get(cell.hull), s);
      for (const [variant, rgba] of variants.entries()) {
        const image = reduce(rgba, n);
        const sprite = canvas(cellSide);
        sprite.putImageData(image, 0, 0);
        measurements.cells.push({
          scale,
          heading: cell.heading,
          state: cell.id,
          variant: VARIANTS[variant],
          foregroundFnv1a: digest(image),
        });
        backgrounds.forEach(({ color }, field) => {
          const x = columnX(index);
          const y = rowY(field, variant);
          sheet.fillStyle = color;
          sheet.fillRect(x, y, cellSide, cellSide);
          sheet.drawImage(sprite.canvas, x, y);
        });
      }
    }
    sheets["flight-" + scale + "x.png"] = sheet.canvas.toDataURL("image/png");
  }

  // The start screen ship on its field crop, main beside the proposal, one row per scale.
  const titleHull = await load(title.hull);
  const field = await load(title.field);
  {
    const pad = 20;
    const label = 28;
    const rows = titleScales.map((scale) => title.side * scale);
    const width = pad + VARIANTS.length * (rows.at(-1) + pad);
    const height = rows.reduce((sum, row) => sum + row + label + pad, pad);
    const sheet = canvas(width, height);
    sheet.fillStyle = "#191724";
    sheet.fillRect(0, 0, width, height);
    sheet.font = "16px system-ui, sans-serif";
    sheet.textBaseline = "middle";
    let y = pad;
    for (const scale of titleScales) {
      // Two samples per device px keep the 360 px crop within the container's memory.
      const s = scale * 2;
      const n = title.side * s;
      const f = frame(n, s);
      const body = f.image(titleHull, title.size);
      const occluders = f.regions(title.main.occluders);
      const titleShip = (plumes) => over(body, over(f.fill(plumes), body), occluders);
      const main = titleShip(title.main.plumes);
      const composed = titleShip(title.proposal.plumes);
      const unified = (width) =>
        over(composed, keyline(composed, n, Math.round(((width * title.size) / display) * s)));
      const variants = [main, unified(inks.unified), unified(inks.alternative)];
      const cellSide = title.side * scale;
      for (const [variant, rgba] of variants.entries()) {
        const x = pad + variant * (rows.at(-1) + pad);
        sheet.fillStyle = "#f3efe7";
        sheet.fillText(VARIANTS[variant] + " · start screen · " + scale + "×", x, y + label / 2);
        sheet.imageSmoothingEnabled = true;
        sheet.drawImage(
          field,
          title.box.x * title.fieldScale,
          title.box.y * title.fieldScale,
          title.side * title.fieldScale,
          title.side * title.fieldScale,
          x,
          y + label,
          cellSide,
          cellSide,
        );
        const sprite = canvas(cellSide);
        const image = reduce(rgba, n, 2);
        sprite.putImageData(image, 0, 0);
        sheet.drawImage(sprite.canvas, x, y + label);
        measurements.cells.push({
          scale,
          heading: "start",
          variant: VARIANTS[variant],
          foregroundFnv1a: digest(image),
        });
      }
      y += cellSide + label + pad;
    }
    sheets["start-screen.png"] = sheet.canvas.toDataURL("image/png");
  }
  return { sheets, measurements };
}

const moduleName = process.env.PLAYWRIGHT_MODULE ?? "playwright";
const { chromium } = await import(moduleName);
const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  channel: "chromium",
});
let result;
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  result = await page.evaluate(render, {
    cells,
    side,
    scales: SCALES,
    titleScales: TITLE_SCALES,
    ink,
    inks: {
      mainHull: MAIN_HULL_INK,
      mainPlume: MAIN_PLUME_INK,
      unified: UNIFIED_INK,
      alternative: ALTERNATIVE_INK,
      tailEdge: TAIL_EDGE,
    },
    title: titleData,
    backgrounds,
  });
} finally {
  await browser.close();
}

await mkdir(output, { recursive: true });
const sums = [];
for (const [name, url] of Object.entries(result.sheets)) {
  const bytes = Buffer.from(url.split(",")[1], "base64");
  await writeFile(resolve(output, name), bytes);
  sums.push(createHash("sha256").update(bytes).digest("hex") + "  " + name);
}
const settings = {
  level: LEVEL,
  paint: "classic",
  headings: HEADINGS,
  states: STATES,
  fields: backgrounds,
  cellLogicalPx: side,
  ink: "#181425",
  main: {
    hullKeylineLogicalPx: MAIN_HULL_INK,
    forwardPlumeInkLogicalPx: MAIN_PLUME_INK,
    tailEdgeHalfWidthLogicalPx: MAIN_PLUME_INK,
    retro: "halo under the hull keyline, no plume ink",
    engineOne: { outer: "#2585d0", core: "#64caff" },
    startScreen: "authored Engine 1 ramps, no keyline",
  },
  proposal: {
    unifiedKeylineLogicalPx: UNIFIED_INK,
    tailEdgeHalfWidthLogicalPx: TAIL_EDGE,
    retro: "no halo, one keyline round hull and plumes",
    engineOne: { outer: "#2585d0", core: "#64caff" },
    startScreenKeylineLogicalPx: (UNIFIED_INK * titleSize) / display.displayWidth,
  },
  option: {
    unifiedKeylineLogicalPx: ALTERNATIVE_INK,
    tailEdgeHalfWidthLogicalPx: ALTERNATIVE_INK,
    startScreenKeylineLogicalPx: (ALTERNATIVE_INK * titleSize) / display.displayWidth,
  },
};
await writeFile(
  resolve(output, "measurements.json"),
  JSON.stringify({ settings, ...result.measurements }, null, 2) + "\n",
);
const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8" />
<title>Ada unified keyline</title>
<style>
  body { background: #191724; color: #f3efe7; font: 16px system-ui, sans-serif; margin: 24px; }
  figure { margin: 24px 0; overflow: auto; }
  img { display: block; margin-top: 8px; image-rendering: pixelated; }
  li { margin: 4px 0; }
</style>
<h1>Ada unified keyline</h1>
<p>Classic paint, Engine 1. Columns: headings 0 to 56, forward at 25, 60 and 100 percent
speed (S, M, L) and retro at 100 percent. Rows per galaxy field: main, the proposal and the
0.5 px option. Each sheet is drawn at its own device scale; the same foreground sits on all six
fields.</p>
<ul>
  <li>main: hull keyline ${MAIN_HULL_INK} logical px, forward plume ink ${MAIN_PLUME_INK} px,
  retro plumes over a dark halo with no ink, start screen without a keyline.</li>
  <li>proposal: one ${UNIFIED_INK} px #181425 keyline round the composed hull and plumes,
  forward and retro, no halo, the same image on every field; start screen in the flight
  Engine 1 colours with the same keyline scaled with the ship.</li>
  <li>0.5 px option: the proposal at main's current hull keyline width.</li>
</ul>
${["flight-1x.png", "flight-2x.png", "flight-4x.png", "start-screen.png"]
  .map(
    (name) =>
      `<figure><figcaption>${name}</figcaption><img src="${name}" alt="${name}" /></figure>`,
  )
  .join("\n")}
</html>
`;
await writeFile(resolve(output, "index.html"), page);
await writeFile(resolve(output, "SHA256SUMS"), sums.join("\n") + "\n");
console.log(sums.join("\n"));
