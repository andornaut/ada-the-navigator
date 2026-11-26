// Review fixture for the 42 px flight ship. Set PLAYWRIGHT_MODULE to the cached Playwright module.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { anchor, json, rotate, SHIP_HEADINGS } from "./projection.ts";
import { forwardJetMouthGeometry, plumeOccluders, plumeRoot, shipVertices } from "./ship-model.ts";
import { plumeColor } from "./ship-plume.ts";
import { WARP_HEADING, WARP_POSES } from "./ship-poses.ts";
import { KEYLINE_ALPHA, keylineWidth, LIGHT_FIELD } from "../../src/game/lightField.ts";
import {
  engineJets,
  jetOccluderRegions,
  jetPlumes,
  jetsInFront,
  readEngineJets,
  travelJets,
} from "../../src/game/shipJets.ts";
import {
  readShipMaterialPalettes,
  readShipMaterials,
  ShipMaterialSources,
} from "../../src/game/shipMaterials.ts";

const inset = process.argv.includes("--inset-jets");
const relocated = inset || process.argv.includes("--outboard-roots");
const outboard = resolve(".check-results/ship-keyline-outboard-roots");
const alternate = relocated || process.argv.includes("--field-role-swap");
const revision = alternate || process.argv.includes("--rear-band");
const baseline = resolve(".check-results/ship-keyline");
const rearBand = resolve(".check-results/ship-keyline-rear-band");
const output = resolve(
  process.argv
    .slice(2)
    .find(
      (arg) =>
        !["--rear-band", "--field-role-swap", "--outboard-roots", "--inset-jets"].includes(arg),
    ) ??
    (inset
      ? ".check-results/ship-keyline-inset-jets"
      : relocated
        ? outboard
        : alternate
          ? ".check-results/ship-keyline-field-role-swap"
          : revision
            ? rearBand
            : baseline),
);
const retained = alternate ? [baseline, rearBand] : [baseline];
if (relocated) retained.push(resolve(".check-results/ship-keyline-field-role-swap"));
if (inset) retained.push(outboard);
assert.ok(!revision || retained.every((dir) => output !== dir && !output.startsWith(dir + "/")));
const art = new URL("../../public/art/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, art), "utf8"));
const display = { displayWidth: 42, displayHeight: 42, pivot: { x: 0.5, y: 0.5 } };
const previousHeadings = [0, 8, 16, 24, 32, 40, 48, 56];
const previousFields = ["sunflower", "whirlpool", "andromeda", "cartwheel", "needle", "phantom"];
const headings = inset
  ? [40, 8, 24]
  : relocated
    ? [8, 24, 40]
    : revision
      ? [24, 40]
      : previousHeadings;
const fields = inset ? ["sunflower"] : revision ? ["sunflower", "phantom"] : previousFields;
const fieldArt = read("galaxies.json");
const galaxies = fieldArt.galaxies;
const backgrounds = fields.map((id) => ({ id, color: galaxies[id].colors.background }));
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
const hulls = headings.map((heading) => sources.ship("classic", heading).url);
const ink = LIGHT_FIELD.ink;
const growth = keylineWidth(LIGHT_FIELD, "ship");
assert.equal(ink, 0x181425);
assert.equal(growth, 0.5);

function withoutHalo(shipJets) {
  return {
    ...shipJets,
    engineLevels: shipJets.engineLevels.map(({ level, layers }) => ({
      level,
      layers: layers.filter(({ name }) => name !== "halo"),
    })),
  };
}

const outboardRoot = [17.6, 20.2, 1.0];
const rootPosition = inset ? [15.65, 20.2, 1.0] : outboardRoot;
const insetWidth = 5.15;
const projectRoot = (heading, point) => anchor(SHIP_HEADINGS, 48, heading, point);
const relocatedMouth = (rootPosition, reach, heading, mouth, index) => {
  const sign = index === 0 ? -1 : 1;
  const root = [sign * rootPosition[0], rootPosition[1], rootPosition[2]];
  return {
    ...mouth,
    anchor: projectRoot(heading, root),
    occluders: plumeOccluders(
      48,
      { yaw: heading },
      root,
      { halfWidth: 4.2, length: 30 },
      mouth.half,
    ),
  };
};
function flightRoots(data, position) {
  const reach = {
    halfWidth: data.engineLevels[0].layers[0].width,
    length: data.length.base + data.length.scale,
  };
  return {
    ...data,
    headings: data.headings.map(({ index, mouths }) => ({
      index,
      mouths: headings.includes(index)
        ? mouths.map((mouth, i) => relocatedMouth(position, reach, index, mouth, i))
        : mouths,
    })),
  };
}

const rearSlots = ["engineOpening", "tailLeft", "tailRight"];

function darkerJets(shipJets, mix = 0.65) {
  return {
    ...shipJets,
    engineLevels: shipJets.engineLevels.map(({ level, layers }) => {
      const [halo, outer, core] = layers;
      assert.deepEqual(
        layers.map(({ name }) => name),
        ["halo", "outer", "core"],
      );
      return {
        level,
        layers: [
          {
            ...outer,
            colors: outer.colors.map((color, i) => plumeColor([color, halo.colors[i]], mix)),
          },
          { ...core, colors: outer.colors },
        ],
      };
    }),
  };
}

function sample(jets, heading, speed, restoreRear, edgeGrowth) {
  const paths = (slots) =>
    materials.headings
      .get(heading)
      .filter(({ slot }) => slots.includes(slot))
      .map(({ path }) => materials.paths[path])
      .filter(Boolean);
  const rear = paths(rearSlots);
  return {
    front: jetsInFront(jets, heading),
    mask: jetOccluderRegions(jets, display, heading),
    plumes: jetPlumes(jets, display, heading, speed).map(({ alpha, color, points }) => ({
      alpha,
      color,
      points,
    })),
    ...(revision ? { rear, restoreRear } : {}),
    ...(inset ? { tail: paths(["tailLeft", "tailRight"]) } : {}),
    ...(edgeGrowth === undefined ? {} : { edgeGrowth }),
  };
}

const ramps = (levels) =>
  levels.map(({ level, layers }) => ({
    level,
    ...Object.fromEntries(
      layers.filter(({ name }) => name !== "halo").map(({ name, colors }) => [name, colors]),
    ),
  }));
await mkdir(output, { recursive: true });
const samples = {};
const comparison = revision
  ? {
      speeds: [0.6, 1],
      fieldRows: fields.map((id) => previousFields.indexOf(id)),
      headingColumns: headings.map((heading) => previousHeadings.indexOf(heading)),
      previous: {},
      alternate,
      relocated,
      inset,
    }
  : null;
let palettesForReview;
for (const [mode, file] of [
  ["forward", "ship-jets.json"],
  ["retro", "ship-retro-jets.json"],
]) {
  if (inset && mode !== "forward") continue;
  const fileData = read(file);
  const candidate = revision ? darkerJets(fileData) : withoutHalo(fileData);
  const previous = readEngineJets(fileData);
  const before = readEngineJets(withoutHalo(fileData));
  const next = readEngineJets(candidate);
  assert.ok(previous && before && next);
  assert.deepEqual(next.headings, previous.headings);
  assert.deepEqual(next.profile, previous.profile);
  assert.deepEqual(next.length, previous.length);
  for (const level of [1, 2, 3]) {
    const old = engineJets(before, level);
    const current = engineJets(next, level);
    assert.deepEqual(
      current.layers.map(({ name }) => name),
      ["outer", "core"],
    );
    for (const heading of current.headings.keys()) {
      for (const speed of [0.25, 0.6, 1]) {
        const geometry = (jets) =>
          jetPlumes(jets, display, heading, speed).map(({ color, ...plume }) =>
            revision ? plume : { ...plume, color },
          );
        assert.deepEqual(geometry(current), geometry(old));
      }
    }
  }
  if (alternate) {
    const selectedByField = backgrounds.map(({ id }) => {
      const light = galaxies[id].tint.light === true;
      const selected = light ? fieldArt.lightField.jets.shipLevels : fileData.engineLevels;
      const source = {
        ...fileData,
        engineLevels: selected.map(({ level, layers }) => ({
          level,
          layers: fileData.engineLevels[level - 1].layers.map((layer) => ({
            ...layer,
            colors: layers.find(({ name }) => name === layer.name).colors,
          })),
        })),
      };
      const selectedBefore = readEngineJets(withoutHalo(source));
      const afterData = relocated
        ? {
            ...withoutHalo(source),
            engineLevels: withoutHalo(source).engineLevels.map((entry) =>
              entry.level !== 1
                ? entry
                : {
                    ...entry,
                    layers: entry.layers.map((layer) => ({
                      ...layer,
                      colors: Array(2).fill(
                        layer.name === "outer" ? paintFile.schemes[0].canopyRoof : "#64caff",
                      ),
                    })),
                  },
            ),
          }
        : darkerJets(source, 0.5);
      const beforeData = inset ? flightRoots(afterData, outboardRoot) : withoutHalo(source);
      const candidateData = inset
        ? {
            ...afterData,
            engineLevels: afterData.engineLevels.map((entry) => ({
              ...entry,
              layers: entry.layers.map((layer) =>
                layer.name === "outer" ? { ...layer, width: insetWidth } : layer,
              ),
            })),
          }
        : afterData;
      const before = readEngineJets(beforeData);
      const after = readEngineJets(
        relocated && mode === "forward" ? flightRoots(candidateData, rootPosition) : candidateData,
      );
      for (const level of [1, 2, 3]) {
        const live = travelJets(
          previous,
          previous,
          light ? LIGHT_FIELD.jets.shipLevels : undefined,
          level,
          mode === "forward" ? "forward" : "reverse",
        );
        const original = engineJets(selectedBefore, level);
        const swapped = engineJets(after, level);
        assert.deepEqual(
          original.layers,
          live.layers.filter(({ name }) => name !== "halo"),
        );
        if (!relocated) assert.deepEqual(swapped.layers[1].colors, original.layers[0].colors);
        if (relocated && level > 1 && !inset) assert.deepEqual(swapped.layers, original.layers);
        if (inset) {
          const base = engineJets(before, level);
          assert.deepEqual(swapped.layers[0], { ...base.layers[0], width: insetWidth });
          assert.deepEqual(swapped.layers[1], base.layers[1]);
        }
        if (relocated && mode === "retro") assert.deepEqual(swapped.headings, original.headings);
      }
      return {
        before,
        after,
        beforeRamps: ramps(inset ? beforeData.engineLevels : source.engineLevels),
        afterRamps: ramps(afterData.engineLevels),
      };
    });
    const review = Object.fromEntries(
      backgrounds.flatMap(({ id }, i) => [
        [id + "Before", selectedByField[i].beforeRamps],
        [id + "After", selectedByField[i].afterRamps],
      ]),
    );
    if (relocated) {
      for (const { id } of backgrounds) {
        const row = review[id + "After"][0];
        assert.deepEqual(row.outer, ["#2585d0", "#2585d0"]);
        assert.deepEqual(row.core, ["#64caff", "#64caff"]);
      }
    } else assert.deepEqual(review.sunflowerAfter[0].core, ["#1767b3", "#1767b3"]);
    if (palettesForReview) assert.deepEqual(review, palettesForReview);
    palettesForReview = review;
    samples[mode] = comparison.speeds.map((speed) =>
      selectedByField.map(({ before, after }) =>
        headings.map((heading) => [
          sample(
            engineJets(before, 1),
            heading,
            speed,
            mode === "forward",
            inset ? 0.25 : undefined,
          ),
          sample(
            engineJets(after, 1),
            heading,
            speed,
            mode === "forward",
            relocated ? 0.25 : undefined,
          ),
        ]),
      ),
    );
    if (inset)
      comparison.previous[mode] = Object.fromEntries(
        [1, 4].map((dpr) => [
          dpr,
          "data:image/png;base64," +
            readFileSync(resolve(outboard, mode + "-" + dpr + "x.png")).toString("base64"),
        ]),
      );
    continue;
  }
  await writeFile(resolve(output, file), json(candidate));
  const jets = engineJets(next, 1);
  if (!comparison) {
    samples[mode] = headings.map((heading) => sample(jets, heading, 1, false));
    continue;
  }
  const reviewRamps = {
    priorMockAndProductionPhantom: ramps(fileData.engineLevels),
    productionSunflower: ramps(fieldArt.lightField.jets.shipLevels),
    proposedAllFields: ramps(candidate.engineLevels),
  };
  if (palettesForReview) assert.deepEqual(reviewRamps, palettesForReview);
  palettesForReview = reviewRamps;
  const original = engineJets(before, 1);
  samples[mode] = comparison.speeds.map((speed) =>
    headings.map((heading) => [
      sample(original, heading, speed, false),
      sample(jets, heading, speed, mode === "forward"),
    ]),
  );
  comparison.previous[mode] = Object.fromEntries(
    [1, 4].map((dpr) => [
      dpr,
      "data:image/png;base64," +
        readFileSync(resolve(baseline, mode + "-" + dpr + "x.png")).toString("base64"),
    ]),
  );
}

// Chromium rasterizes the existing material SVG and plume paths. A half-device-pixel sample grid
// makes the hull's half-logical-pixel offset integral even in the 1x crop.
async function render({
  ink,
  growth,
  threshold,
  hulls,
  samples,
  headings,
  backgrounds,
  comparison,
}) {
  const side = 56;
  const oversample = comparison?.relocated ? 4 : 2;
  const displaySide = 42;
  function canvas(width, height = width) {
    const element = document.createElement("canvas");
    element.width = width;
    element.height = height;
    return element.getContext("2d", { willReadFrequently: true });
  }
  function polygon(points) {
    const path = new Path2D();
    path.moveTo(points[0].x, points[0].y);
    for (const { x, y } of points.slice(1)) path.lineTo(x, y);
    path.closePath();
    return path;
  }
  function hex(color) {
    return "#" + color.toString(16).padStart(6, "0");
  }
  async function load(url) {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  }
  const hullImages = await Promise.all(hulls.map(load));

  function alphaBounds(rgba, size) {
    const bounds = [size, size, -1, -1, 0];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!rgba[(y * size + x) * 4 + 3]) continue;
        bounds[0] = Math.min(bounds[0], x);
        bounds[1] = Math.min(bounds[1], y);
        bounds[2] = Math.max(bounds[2], x);
        bounds[3] = Math.max(bounds[3], y);
        bounds[4]++;
      }
    }
    return bounds;
  }

  function connectedSamples(rgba, size) {
    const start = rgba.findIndex((value, index) => index % 4 === 3 && value > 0);
    if (start === -1) return 0;
    const pending = [(start - 3) / 4];
    const visited = new Uint8Array(size * size);
    visited[pending[0]] = 1;
    for (let i = 0; i < pending.length; i++) {
      const at = pending[i];
      for (const next of [at - 1, at + 1, at - size, at + size]) {
        // The proof separately checks that the crop has transparent margins.
        if (!rgba[next * 4 + 3] || visited[next]) continue;
        visited[next] = 1;
        pending.push(next);
      }
    }
    return pending.length;
  }

  function measureAttachment(sprite, image, rear, hull) {
    const n = hull.canvas.width;
    const matrix = hull.getTransform();
    const scale = matrix.a;
    const bodyAlpha = hull.getImageData(0, 0, n, n).data;
    const mask = canvas(n);
    const measure = canvas(n);
    mask.setTransform(matrix);
    measure.setTransform(matrix);
    const restore = new Path2D();
    for (const points of sprite.mask) restore.addPath(polygon(points));
    if (sprite.restoreRear) restore.addPath(rear);
    mask.clip(restore);
    mask.drawImage(image, -displaySide / 2, -displaySide / 2, displaySide, displaySide);
    const restoreAlpha = mask.getImageData(0, 0, n, n).data;
    return sprite.plumes
      .filter((_, i) => i % 2 === 0)
      .map(({ points }) => {
        measure.clearRect(-side / 2, -side / 2, side, side);
        measure.fill(polygon(points));
        const plume = measure.getImageData(0, 0, n, n).data;
        let samples = 0;
        let overlap = 0;
        let occluded = 0;
        for (let i = 3; i < plume.length; i += 4) {
          if (plume[i] < 128) continue;
          samples++;
          if (bodyAlpha[i] >= 128) overlap++;
          if (restoreAlpha[i] >= 128) occluded++;
        }
        if (!overlap || occluded >= samples)
          throw Error("Forward plume detached or fully occluded");
        return {
          overlapLogicalPx2: overlap / scale ** 2,
          occludedLogicalPx2: occluded / scale ** 2,
          plumeLogicalPx2: samples / scale ** 2,
        };
      });
  }

  function foreground(sprite, image, dpr) {
    const scale = dpr * oversample;
    const deviceSide = side * dpr;
    const n = side * scale;
    const base = canvas(n);
    const shape = canvas(n);
    const horizontal = canvas(n);
    const outlined = canvas(n);
    base.setTransform(scale, 0, 0, scale, n / 2, n / 2);
    const hull = () =>
      base.drawImage(image, -displaySide / 2, -displaySide / 2, displaySide, displaySide);
    const rear = new Path2D();
    const frame = 96;
    const frameToDisplay = new DOMMatrix()
      .translate(-displaySide / 2, -displaySide / 2)
      .scale(displaySide / frame);
    for (const path of sprite.rear ?? []) rear.addPath(new Path2D(path), frameToDisplay);
    if (sprite.rear) hull();
    const nativeHull = canvas(deviceSide);
    if (sprite.rear) nativeHull.drawImage(base.canvas, 0, 0, deviceSide, deviceSide);
    const attachment =
      comparison?.relocated && sprite.front && sprite.edgeGrowth !== undefined
        ? measureAttachment(sprite, image, rear, base)
        : undefined;
    base.clearRect(-side / 2, -side / 2, side, side);

    const exhaust = () => {
      for (const { alpha, color, points } of sprite.plumes) {
        base.globalAlpha = alpha;
        base.fillStyle = hex(color);
        base.fill(polygon(points));
      }
      base.globalAlpha = 1;
    };
    if (sprite.front) {
      hull();
      exhaust();
      for (const points of sprite.mask) {
        base.save();
        base.clip(polygon(points));
        hull();
        base.restore();
      }
      if (sprite.restoreRear) {
        base.save();
        base.clip(rear);
        hull();
        base.restore();
      }
    } else {
      exhaust();
      hull();
    }

    const hullAndJets = base.getImageData(0, 0, n, n).data;
    const mask = shape.createImageData(n, n);
    const color = [ink >> 16, (ink >> 8) & 255, ink & 255];
    for (let i = 0; i < hullAndJets.length; i += 4) {
      if (hullAndJets[i + 3] >= threshold * 255) mask.data.set([...color, 255], i);
    }
    shape.putImageData(mask, 0, 0);
    const reach = (sprite.edgeGrowth ?? growth) * scale;
    // Fill every offset within the hull's square kernel. At high density, eight isolated
    // copies can leave a split at a plume tip narrower than the offset.
    for (let offset = -reach; offset <= reach; offset++) {
      horizontal.drawImage(shape.canvas, offset, 0);
    }
    for (let offset = -reach; offset <= reach; offset++) {
      outlined.drawImage(horizontal.canvas, 0, offset);
    }

    // Read back the ink pass, including its measured extension at all four extrema.
    const grown = outlined.getImageData(0, 0, n, n).data;
    const sourceBounds = alphaBounds(mask.data, n);
    const grownBounds = alphaBounds(grown, n);
    const extension = sourceBounds.slice(0, 4).map((value, i) => Math.abs(grownBounds[i] - value));
    if (extension.some((value) => value !== reach)) throw Error("Outline width mismatch");
    let dilatedSamples = 0;
    for (let i = 0; i < grown.length; i += 4) {
      if (mask.data[i + 3] && !grown[i + 3]) throw Error("Hole in the source mask");
      if (!grown[i + 3] || mask.data[i + 3]) continue;
      if (grown[i] !== color[0] || grown[i + 1] !== color[1] || grown[i + 2] !== color[2]) {
        throw Error("Outline ink mismatch");
      }
      dilatedSamples++;
    }
    const connected = connectedSamples(grown, n);
    if (connected !== grownBounds[4]) throw Error("Disconnected hull or plume silhouette");

    outlined.drawImage(base.canvas, 0, 0);
    const colored = outlined.getImageData(0, 0, n, n).data;
    for (let i = 0; i < colored.length; i += 4) {
      if (hullAndJets[i + 3] !== 255) continue;
      for (let c = 0; c < 4; c++) {
        if (colored[i + c] !== hullAndJets[i + c]) throw Error("Ink changed opaque interior");
      }
    }

    const native = canvas(deviceSide);
    native.drawImage(outlined.canvas, 0, 0, deviceSide, deviceSide);
    const rgba = native.getImageData(0, 0, deviceSide, deviceSide).data;
    const [left, top, right, bottom, covered] = alphaBounds(rgba, deviceSide);
    if (
      !covered ||
      left === 0 ||
      top === 0 ||
      right === deviceSide - 1 ||
      bottom === deviceSide - 1
    ) {
      throw Error("Empty or clipped crop");
    }
    function visibleMaterial(path) {
      const mask = canvas(deviceSide);
      mask.setTransform(dpr, 0, 0, dpr, deviceSide / 2, deviceSide / 2);
      mask.fill(path);
      const region = mask.getImageData(0, 0, deviceSide, deviceSide).data;
      const body = nativeHull.getImageData(0, 0, deviceSide, deviceSide).data;
      let eligible = 0;
      let visible = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        if (region[i + 3] < 128 || body[i + 3] < 250) continue;
        eligible++;
        if ([0, 1, 2].every((channel) => Math.abs(body[i + channel] - rgba[i + channel]) <= 8)) {
          visible++;
        }
      }
      return { eligible, visible };
    }
    const visibleRearPixels = sprite.rear ? visibleMaterial(rear).visible : undefined;
    let tail;
    if (sprite.tail) {
      const path = new Path2D();
      for (const fragment of sprite.tail) path.addPath(new Path2D(fragment), frameToDisplay);
      tail = visibleMaterial(path);
    }
    return {
      native,
      rgba,
      metrics: {
        ...(visibleRearPixels === undefined ? {} : { visibleRearPixels }),
        ...(attachment ? { attachment } : {}),
        ...(tail ? { tail } : {}),
        bounds: [left, top, right, bottom],
        covered,
        dilatedSamples,
        axialExtensionDevicePx: extension.map((value) => value / oversample),
        connectedSamples: connected,
      },
    };
  }

  function pasteCrop(sheet, { native, rgba }, field, x, y, tile) {
    sheet.drawImage(native.canvas, x, y);
    const actual = sheet.getImageData(x, y, tile, tile).data;
    let delta = 0;
    for (let i = 0; i < actual.length; i += 4) {
      const alpha = rgba[i + 3] / 255;
      for (let c = 0; c < 3; c++) {
        const expected = Math.round(rgba[i + c] * alpha + field[c] * (1 - alpha));
        delta = Math.max(Math.abs(expected - actual[i + c]), delta);
      }
    }
    return { actual, delta };
  }

  if (comparison) {
    const results = [];
    for (const [mode, speedGroups] of Object.entries(samples)) {
      for (const dpr of [1, 4]) {
        const tile = side * dpr;
        const gutter = 130;
        const top = 45;
        const sheet = canvas(
          gutter + headings.length * 2 * tile,
          top + backgrounds.length * 2 * tile,
        );
        const priorImage = comparison.previous[mode]
          ? await load(comparison.previous[mode][dpr])
          : null;
        const oldSheet = priorImage ? canvas(priorImage.width, priorImage.height) : null;
        if (oldSheet) oldSheet.drawImage(priorImage, 0, 0);
        sheet.fillStyle = "#191724";
        sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
        sheet.font = "13px sans-serif";
        sheet.textBaseline = "middle";
        sheet.fillStyle = "#f3efe7";
        sheet.fillText(mode + " · " + dpr + "× · 42 logical px", 8, 14);
        sheet.font = "11px sans-serif";
        headings.forEach((heading, column) => {
          ["Before", "After"].forEach((label, version) => {
            const x = gutter + (column * 2 + version) * tile;
            sheet.fillText(heading + " " + label, x + 2, 32);
          });
        });
        sheet.font = "13px sans-serif";
        const crops = [];
        let comparedPixels = 0;
        let maxCompositingDelta = 0;
        for (const [speedIndex, sprites] of speedGroups.entries()) {
          const speed = comparison.speeds[speedIndex];
          for (const [fieldIndex, { id, color }] of backgrounds.entries()) {
            const fieldSprites = comparison.alternate ? sprites[fieldIndex] : sprites;
            const set = fieldSprites.map((pair, column) =>
              pair.map((sprite) => foreground(sprite, hullImages[column], dpr)),
            );
            if (comparison.inset) {
              for (const [before, after] of set) {
                if (after.metrics.tail.visible < before.metrics.tail.visible) {
                  throw Error("Wider plume obscured visible tail");
                }
              }
            }
            if (comparison.alternate && !comparison.relocated) {
              for (const [before, after] of set) {
                if (before.rgba.some((value, i) => i % 4 === 3 && value !== after.rgba[i])) {
                  throw Error("Palette swap changed the foreground alpha mask");
                }
              }
            }
            if (comparison.alternate || fieldIndex === 0) {
              set.forEach((pair, column) =>
                pair.forEach(({ metrics, native }, version) =>
                  crops.push({
                    ...metrics,
                    heading: headings[column],
                    speed,
                    variant: version ? "after" : "before",
                    ...(comparison.alternate ? { field: id } : {}),
                    png: native.canvas.toDataURL(),
                  }),
                ),
              );
            }
            const y = top + (speedIndex * backgrounds.length + fieldIndex) * tile;
            sheet.fillStyle = "#f3efe7";
            sheet.fillText(id + " · " + Math.round(speed * 100) + "%", 8, y + tile / 2);
            sheet.fillStyle = color;
            sheet.fillRect(gutter, y, headings.length * 2 * tile, tile);
            const field = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
            for (const [column, pair] of set.entries()) {
              for (const [version, crop] of pair.entries()) {
                const x = gutter + (column * 2 + version) * tile;
                const { actual, delta } = pasteCrop(sheet, crop, field, x, y, tile);
                maxCompositingDelta = Math.max(delta, maxCompositingDelta);
                if (comparison.inset && version === 0) {
                  const previousColumn = [8, 24, 40].indexOf(headings[column]) * 2 + 1;
                  const prior = oldSheet.getImageData(
                    130 + previousColumn * tile,
                    45 + speedIndex * 2 * tile,
                    tile,
                    tile,
                  ).data;
                  if (prior.some((value, i) => value !== actual[i]))
                    throw Error("ba59f2a9 crop mismatch");
                  comparedPixels += tile * tile;
                }
                if (comparison.alternate || speed !== 1 || version !== 0) continue;
                const prior = oldSheet.getImageData(
                  112 + comparison.headingColumns[column] * tile,
                  43 + comparison.fieldRows[fieldIndex] * tile,
                  tile,
                  tile,
                ).data;
                if (prior.some((value, i) => value !== actual[i]))
                  throw Error("797c0eac2 crop mismatch");
                comparedPixels += tile * tile;
              }
            }
          }
        }
        if (maxCompositingDelta > 2) throw Error("Field changed foreground beyond blend rounding");
        results.push({
          mode,
          dpr,
          tile,
          comparedPixels,
          maxCompositingDelta,
          crops,
          png: sheet.canvas.toDataURL(),
        });
      }
    }
    return results;
  }

  const results = [];
  for (const [mode, sprites] of Object.entries(samples)) {
    for (const dpr of [1, 2, 4]) {
      const tile = side * dpr;
      const gutter = 112;
      const top = 43;
      const sheet = canvas(gutter + headings.length * tile, top + backgrounds.length * tile);
      sheet.fillStyle = "#191724";
      sheet.fillRect(0, 0, sheet.canvas.width, sheet.canvas.height);
      sheet.fillStyle = "#f3efe7";
      sheet.font = "13px sans-serif";
      sheet.textBaseline = "middle";
      sheet.fillText(mode + " · " + dpr + "×", 8, 15);
      headings.forEach((heading, i) =>
        sheet.fillText(String(heading), gutter + i * tile + tile / 2 - 6, 31),
      );
      const crops = sprites.map((sprite, i) => foreground(sprite, hullImages[i], dpr));

      let maxCompositingDelta = 0;
      backgrounds.forEach(({ id, color }, row) => {
        const y = top + row * tile;
        sheet.fillStyle = "#f3efe7";
        sheet.fillText(id[0].toUpperCase() + id.slice(1), 8, y + tile / 2);
        sheet.fillStyle = color;
        sheet.fillRect(gutter, y, headings.length * tile, tile);
        const field = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
        crops.forEach((crop, column) => {
          const x = gutter + column * tile;
          const { delta } = pasteCrop(sheet, crop, field, x, y, tile);
          maxCompositingDelta = Math.max(delta, maxCompositingDelta);
        });
      });
      if (maxCompositingDelta > 2) throw Error("Field changed foreground beyond blend rounding");
      results.push({
        mode,
        dpr,
        maxCompositingDelta,
        tile,
        crops: crops.map(({ metrics, native }, i) => ({
          ...metrics,
          heading: headings[i],
          png: native.canvas.toDataURL(),
        })),
        png: sheet.canvas.toDataURL(),
      });
    }
  }
  return results;
}

const moduleName = process.env.PLAYWRIGHT_MODULE ?? "playwright";
const { chromium } = await import(moduleName);
const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  channel: "chromium",
});
const bytes = (png) => Buffer.from(png.split(",")[1], "base64");
try {
  const page = await browser.newPage();
  const results = await page.evaluate(render, {
    backgrounds,
    comparison,
    growth,
    headings,
    hulls,
    ink,
    samples,
    threshold: KEYLINE_ALPHA,
  });
  for (const result of results) {
    const { png, mode, dpr } = result;
    await writeFile(resolve(output, mode + "-" + dpr + "x.png"), bytes(png));
    delete result.png;
    for (const crop of result.crops) {
      crop.foregroundSha256 = createHash("sha256").update(bytes(crop.png)).digest("hex");
      delete crop.png;
    }
  }
  const swatch = (color) =>
    '<span style="display:inline-block;background:' +
    color +
    ';width:1em;height:1em;border:1px solid #aaa;vertical-align:middle"></span> ' +
    color;
  const paletteTable = comparison
    ? "<h2>Engine 1 palette reference</h2>" +
      (inset
        ? "<p>Before is the exact ba59f2a9 After crop. New widens the forward outer plume inward while retaining the previous colours and thin ink. Heading 40 is north/tail-on; 8 is opposite; 24 checks profile contact.</p>"
        : relocated
          ? "<p>Before shows shipped field-selected colours with the prior root and housing restore. After shows the new flight roots, blue plume and thinner ink. Heading 8 is nose-on; 24 is profile; 40 is tail-on.</p>"
          : alternate
            ? "<p>Both columns use be98 rear housing and keyline geometry. Before uses the shipped field-selected outer and core colours; After swaps roles and darkens the outer. Values are shown outer first, then core.</p>"
            : "<p>Outer and core values are shown in that order. Full before crops reuse the 797c0eac2 sheet; the mid-speed before uses its same recipe.</p>") +
      "<table><thead><tr><th>Source</th><th>Range (f = 0 → 1)</th><th>60%</th><th>100%</th></tr></thead><tbody>" +
      Object.entries(palettesForReview)
        .map(([key, [level]]) => {
          const label = {
            priorMockAndProductionPhantom: "Shipped Phantom / prior mock on both fields",
            productionSunflower: "Shipped Sunflower override",
            proposedAllFields: "Proposed shared palette",
            sunflowerBefore: inset ? "ba59f2a9" : "Sunflower · shipped colours",
            sunflowerAfter: inset ? "New inset mock" : "Sunflower · role swap",
            phantomBefore: "Phantom · shipped colours",
            phantomAfter: "Phantom · role swap",
          }[key];
          return (
            "<tr><th>" +
            label +
            "</th><td>" +
            [level.outer, level.core].map((pair) => pair.map(swatch).join(" → ")).join("<br>") +
            "</td>" +
            comparison.speeds
              .map(
                (speed) =>
                  "<td>" +
                  [level.outer, level.core]
                    .map((pair) => swatch(plumeColor(pair, speed)))
                    .join("<br>") +
                  "</td>",
              )
              .join("") +
            "</tr>"
          );
        })
        .join("") +
      "</tbody></table>"
    : "";
  const labels = results.map(({ mode, dpr }) => {
    const image = mode + "-" + dpr + "x.png";
    return (
      "<figure><figcaption>" +
      mode +
      " · " +
      dpr +
      '×</figcaption><img src="' +
      image +
      '" alt="' +
      mode +
      " plumes at " +
      dpr +
      (revision
        ? '×, before and after on Sunflower and Phantom"></figure>'
        : '×, eight headings on six fields"></figure>')
    );
  });
  await writeFile(
    resolve(output, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Ada flight keyline</title>' +
      "<style>body{background:#191724;color:#f3efe7;font:16px system-ui;margin:24px}" +
      "figure{margin:22px 0;overflow:auto}img{display:block;margin-top:8px}th,td{text-align:left;padding:4px 12px}</style>" +
      "<h1>Ada flight keyline</h1><p>Classic paint, Engine 1, full-strength exhaust. " +
      "Each image uses its native browser pixels.</p>" +
      paletteTable +
      labels.join("\n") +
      "</html>\n",
  );
  await writeFile(
    resolve(output, "measurements.json"),
    JSON.stringify(
      {
        backgrounds,
        growth,
        ink: "#" + ink.toString(16),
        threshold: KEYLINE_ALPHA,
        ...(revision ? { palette: palettesForReview } : {}),
        ...(inset
          ? { outerHalfWidth: insetWidth, beforeOuterHalfWidth: 4.2, inkGrowthLogical: 0.25 }
          : {}),
        ...(relocated
          ? {
              roots: headings.map((heading) => ({
                heading,
                mouths: [-1, 1].map((sign) => {
                  const root = [sign * rootPosition[0], rootPosition[1], rootPosition[2]];
                  const tip = sign < 0 ? shipVertices().tipL : shipVertices().tipR;
                  const [x, y, z] = rotate(SHIP_HEADINGS, heading, root);
                  const anchor = projectRoot(heading, root);
                  const projectedTip = projectRoot(heading, tip);
                  const insetAt = (width) => {
                    const mouth = forwardJetMouthGeometry(48, { yaw: heading })[sign < 0 ? 0 : 1];
                    return (
                      ((Math.abs(anchor[0] - projectedTip[0]) - Math.abs(mouth.half[0]) * width) *
                        42) /
                      96
                    );
                  };
                  return {
                    sign,
                    root,
                    priorRoot: plumeRoot(sign),
                    tip,
                    cameraDepth: x + y + z,
                    anchor,
                    projectedTip,
                    ...(inset && heading !== 24
                      ? {
                          outerRootInsetLogical: insetAt(insetWidth * 0.85),
                          shoulderInsetLogical: insetAt(insetWidth),
                          outerRootInsetIncludingInkLogical: insetAt(insetWidth * 0.85) - 0.25,
                          shoulderInsetIncludingInkLogical: insetAt(insetWidth) - 0.25,
                        }
                      : {}),
                  };
                }),
              })),
            }
          : {}),
        results,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    inset
      ? "Rendered 24 inset-jet cells and matched every Before crop to ba59f2a9."
      : relocated
        ? "Rendered 96 outboard-root comparison cells and checked combined silhouettes."
        : alternate
          ? "Rendered 64 field-selected comparison cells with identical before/after alpha masks."
          : revision
            ? "Rendered 64 paired comparison cells and verified the full-strength before pixels against 797c0eac2."
            : "Rendered 288 crop cells from 48 transparent foregrounds and verified browser keyline and field composition.",
  );
} finally {
  await browser.close();
}
