import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { ADA_ROOM_SUBJECT, ADA_ROOM_THUMBNAIL } from "./pixel-house.ts";
import { exportScene, LOGICAL, NATIVE, PixelCanvas, SCALE } from "./pixel-scene.ts";
import { PIXEL_SCENES, PIXEL_STATES } from "./pixel-scenes.ts";

test("the export is an exact 6x nearest-neighbour copy of the native canvas", () => {
  // Exercise the exporter at both canvas widths.
  for (const id of ["story-ada-room", "story-grandma-garden"]) {
    const { draw, width } = PIXEL_SCENES.find((scene) => scene.id === id)!;
    const canvas = draw();
    assert.deepEqual([canvas.width, canvas.height], [width, NATIVE.height], id);
    const image = exportScene(canvas);
    assert.deepEqual([image.width, image.height], [width * SCALE, NATIVE.height * SCALE], id);
    for (let y = 0; y < image.height; y++)
      for (let x = 0; x < image.width; x++) {
        const at = (y * image.width + x) * 4;
        const [r, g, b] = canvas.get(Math.floor(x / SCALE), Math.floor(y / SCALE));
        if (
          image.data[at] !== r ||
          image.data[at + 1] !== g ||
          image.data[at + 2] !== b ||
          image.data[at + 3] !== 255
        )
          assert.fail(`${id} differs at (${x}, ${y})`);
      }
  }
});

test("subject boxes lie inside their canvas and fit a 720 by 405 desktop view", () => {
  for (const { id, subject, width } of [...PIXEL_SCENES, ...PIXEL_STATES]) {
    const { bottom, left, right, top } = subject;
    assert(left >= 0 && left < right && right <= width * LOGICAL, `${id} columns`);
    assert(top >= 0 && top < bottom && bottom <= NATIVE.height * LOGICAL, `${id} rows`);
    assert(right - left <= 716 && bottom - top <= 157, `${id} fits above the panel`);
  }
});

test("the Earth thumbnail crops Ada's room 2:1 inside the house, as the manifest row gives it", () => {
  const { height, width, x, y } = ADA_ROOM_THUMBNAIL;
  assert.equal(width, 2 * height);
  assert(x >= 0 && y >= 0 && x + width <= 1440 && y + height <= NATIVE.height * LOGICAL);
  const { bottom, left, right, top } = ADA_ROOM_SUBJECT;
  assert(x <= left && x + width >= right && y <= top && y + height >= bottom);
  const manifest = JSON.parse(
    readFileSync(new URL("../../public/art/manifest.json", import.meta.url), "utf8"),
  ) as { assets: { id: string; subject?: unknown; thumbnail?: unknown }[] };
  const row = manifest.assets.find(({ id }) => id === "story-ada-room")!;
  assert.deepEqual(row.thumbnail, ADA_ROOM_THUMBNAIL);
  assert.deepEqual(row.subject, ADA_ROOM_SUBJECT);
});

test("a lighting grade keeps light sources and recolours the rest", () => {
  const canvas = new PixelCanvas(4, 1, [100, 100, 100]);
  canvas.light(1, 0, [10, 200, 180]);
  canvas.light(2, 0, [10, 200, 180]);
  canvas.px(2, 0, [50, 50, 50]);
  canvas.grade(() => [0, 0, 0]);
  assert.deepEqual(
    [0, 1, 2, 3].map((x) => canvas.get(x, 0)),
    [
      [0, 0, 0],
      [10, 200, 180],
      [0, 0, 0],
      [0, 0, 0],
    ],
  );
});

test("polygons fill by pixel centre and dithering follows the Bayer level", () => {
  const canvas = new PixelCanvas(8, 8, [0, 0, 0]);
  canvas.poly(
    [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
    ],
    [9, 9, 9],
  );
  const filled = (c: PixelCanvas) =>
    Array.from({ length: c.width * c.height }, (_, i) =>
      c.get(i % c.width, Math.floor(i / c.width)),
    );
  assert.equal(filled(canvas).filter(([r]) => r === 9).length, 16);
  const half = new PixelCanvas(4, 4, [0, 0, 0]);
  half.dither(0, 0, 3, 3, [0, 0, 0], [1, 1, 1], 8);
  assert.equal(filled(half).filter(([r]) => r === 1).length, 8);
});
