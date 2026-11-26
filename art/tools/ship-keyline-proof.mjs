// Review fixture for the 42 px flight ship. Set PLAYWRIGHT_MODULE to the cached Playwright module.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { json } from "./projection.ts";
import { WARP_HEADING, WARP_POSES } from "./ship-poses.ts";
import { KEYLINE_ALPHA, keylineWidth, LIGHT_FIELD } from "../../src/game/lightField.ts";
import {
  engineJets,
  jetOccluderRegions,
  jetPlumes,
  jetsInFront,
  readEngineJets,
} from "../../src/game/shipJets.ts";
import {
  readShipMaterialPalettes,
  readShipMaterials,
  ShipMaterialSources,
} from "../../src/game/shipMaterials.ts";

const output = resolve(process.argv[2] ?? ".check-results/ship-keyline");
const art = new URL("../../public/art/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, art), "utf8"));
const display = { displayWidth: 42, displayHeight: 42, pivot: { x: 0.5, y: 0.5 } };
const headings = [0, 8, 16, 24, 32, 40, 48, 56];
const fields = ["sunflower", "whirlpool", "andromeda", "cartwheel", "needle", "phantom"];
const galaxies = read("galaxies.json").galaxies;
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

await mkdir(output, { recursive: true });
const samples = {};
for (const [mode, file] of [
  ["forward", "ship-jets.json"],
  ["retro", "ship-retro-jets.json"],
]) {
  const fileData = read(file);
  const candidate = withoutHalo(fileData);
  const previous = readEngineJets(fileData);
  const next = readEngineJets(candidate);
  assert.ok(previous && next);
  assert.deepEqual(next.headings, previous.headings);
  assert.deepEqual(next.profile, previous.profile);
  assert.deepEqual(next.length, previous.length);
  for (const level of [1, 2, 3]) {
    const old = engineJets(previous, level);
    const current = engineJets(next, level);
    assert.deepEqual(
      current.layers.map(({ name }) => name),
      ["outer", "core"],
    );
    assert.deepEqual(
      current.layers,
      old.layers.filter(({ name }) => name !== "halo"),
    );
    for (const heading of current.headings.keys()) {
      for (const speed of [0.25, 0.6, 1]) {
        const oldPlumes = jetPlumes(old, display, heading, speed);
        const newPlumes = jetPlumes(current, display, heading, speed);
        assert.deepEqual(
          newPlumes,
          oldPlumes.filter((_, index) => index % 3 !== 0),
        );
      }
    }
  }
  await writeFile(resolve(output, file), json(candidate));
  const jets = engineJets(next, 1);
  samples[mode] = headings.map((heading) => ({
    front: jetsInFront(jets, heading),
    mask: jetOccluderRegions(jets, display, heading),
    plumes: jetPlumes(jets, display, heading, 1).map(({ alpha, color, points }) => ({
      alpha,
      color,
      points,
    })),
  }));
}

// Chromium rasterizes the existing material SVG and plume paths. A half-device-pixel sample grid
// makes the hull's half-logical-pixel offset integral even in the 1x crop.
async function render({ ink, growth, threshold, hulls, samples, headings, backgrounds }) {
  const side = 56;
  const oversample = 2;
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
  const hullImages = await Promise.all(
    hulls.map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    }),
  );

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
    const reach = growth * scale;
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
    return {
      native,
      rgba,
      metrics: {
        bounds: [left, top, right, bottom],
        covered,
        dilatedSamples,
        axialExtensionDevicePx: extension.map((value) => value / oversample),
        connectedSamples: connected,
      },
    };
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
        crops.forEach(({ native, rgba }, column) => {
          const x = gutter + column * tile;
          sheet.drawImage(native.canvas, x, y);
          const actual = sheet.getImageData(x, y, tile, tile).data;
          for (let i = 0; i < actual.length; i += 4) {
            const alpha = rgba[i + 3] / 255;
            for (let c = 0; c < 3; c++) {
              const expected = Math.round(rgba[i + c] * alpha + field[c] * (1 - alpha));
              maxCompositingDelta = Math.max(
                Math.abs(expected - actual[i + c]),
                maxCompositingDelta,
              );
            }
          }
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
      '×, eight headings on six fields"></figure>'
    );
  });
  await writeFile(
    resolve(output, "index.html"),
    '<!doctype html><html lang="en"><meta charset="utf-8"><title>Ada flight keyline</title>' +
      "<style>body{background:#191724;color:#f3efe7;font:16px system-ui;margin:24px}" +
      "figure{margin:22px 0;overflow:auto}img{display:block;margin-top:8px}</style>" +
      "<h1>Ada flight keyline</h1><p>Classic paint, Engine 1, full-strength exhaust. " +
      "Each image uses its native browser pixels.</p>" +
      labels.join("\n") +
      "</html>\n",
  );
  await writeFile(
    resolve(output, "measurements.json"),
    JSON.stringify(
      { backgrounds, growth, ink: "#" + ink.toString(16), threshold: KEYLINE_ALPHA, results },
      null,
      2,
    ) + "\n",
  );
  console.log(
    "Rendered 288 crop cells from 48 transparent foregrounds and verified browser keyline and field composition.",
  );
} finally {
  await browser.close();
}
