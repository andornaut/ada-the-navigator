import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { decodePng } from "@andornaut/art-kit/build/png";

import { playing } from "./ada-sprites.ts";
import { catCurled, catLying, pennyAtDoor, wholePenny } from "./family-sprites.ts";
import { CONCERT_HALL, STAGE_FIGURE } from "./pixel-concert-hall.ts";
import {
  ADA_ROOM_SUBJECT,
  HALL_FIGURES,
  ADA_ROOM_THUMBNAIL,
  brightestWindow,
  GLOW,
  house,
  HOUSE_SCENES,
  type HouseOptions,
  ROOM_FIGURES,
  ROOM_VARIANTS,
  ROOMS,
} from "./pixel-house.ts";
import { exportScene, LOGICAL, luma, NATIVE, PixelCanvas, SCALE, sameRgb } from "./pixel-scene.ts";
import { PIXEL_SCENES, PIXEL_STATES } from "./pixel-scenes.ts";

const drawn = new Map(PIXEL_SCENES.map((scene) => [scene.id, scene.draw()]));

test("every pixel scene redraws byte-identically", () => {
  for (const scene of PIXEL_SCENES)
    assert.deepEqual(scene.draw().data, drawn.get(scene.id)!.data, scene.id);
});

test("the export is an exact 6x nearest-neighbour copy of the native canvas", () => {
  for (const { id, width } of PIXEL_SCENES) {
    const canvas = drawn.get(id)!;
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

test("the house pans across 1440 and every other scene keeps the 960-wide canvas", () => {
  const widths = Object.fromEntries(PIXEL_SCENES.map(({ id, width }) => [id, width * LOGICAL]));
  assert.deepEqual(widths, {
    "story-park": 960,
    "story-ada-room": 1440,
    "story-ada-room-night": 1440,
    "story-ada-room-morning": 1440,
    "story-kitchen": 1440,
    "story-front-door": 1440,
    "story-grandma-garden": 960,
    "story-community-garden": 960,
    "story-community-garden-rain": 960,
    "story-schoolyard": 960,
    "story-schoolyard-friends": 960,
    "story-school-hallway": 960,
    "story-concert-hall": 960,
  });
});

test("subject boxes lie inside their canvas and fit a 720 by 405 desktop view", () => {
  for (const { id, subject, width } of [...PIXEL_SCENES, ...PIXEL_STATES]) {
    const { bottom, left, right, top } = subject;
    assert(left >= 0 && left < right && right <= width * LOGICAL, `${id} columns`);
    assert(top >= 0 && top < bottom && bottom <= NATIVE.height * LOGICAL, `${id} rows`);
    assert(right - left <= 716 && bottom - top <= 157, `${id} fits above the panel`);
  }
});

test("the bed cats, Penny at the door and Ada on stage stand inside their scenes' subject boxes", () => {
  const hall = PIXEL_SCENES.find(({ id }) => id === "story-front-door")!.subject;
  for (const [subject, { x, y }, { height, width }] of [
    [ADA_ROOM_SUBJECT, ROOM_FIGURES.gadget, catLying("gadget").image],
    [ADA_ROOM_SUBJECT, ROOM_FIGURES.kiwi, catLying("kiwi", true).image],
    [ADA_ROOM_SUBJECT, ROOM_FIGURES.gadgetCurled, catCurled("gadget").image],
    [ADA_ROOM_SUBJECT, ROOM_FIGURES.kiwiCurled, catCurled("kiwi").image],
    [hall, HALL_FIGURES.penny, pennyAtDoor()],
    [CONCERT_HALL.subject, STAGE_FIGURE, playing()],
  ] as const) {
    assert(Number.isInteger(x) && Number.isInteger(y));
    assert(x >= subject.left! && x + width <= subject.right!, `${x} + ${width}`);
    assert(y >= subject.top && y + height <= subject.bottom, `${y} + ${height}`);
  }
  // The cats rest on one row of the blanket, lying or curled.
  assert.equal(
    ROOM_FIGURES.gadget.y + catLying("gadget").image.height,
    ROOM_FIGURES.kiwiCurled.y + 14,
  );
  assert.equal(catCurled("kiwi").image.height, 14);
  // Penny's paws rest on the hall floor's figure row, as Ada's feet do in her doorway.
  assert.equal(HALL_FIGURES.penny.y + pennyAtDoor().height, hall.bottom - 2 * LOGICAL);
  assert.equal(ROOM_FIGURES.list.y + 54, ADA_ROOM_SUBJECT.bottom - 2 * LOGICAL);
});

test("the door and rain Pennys are the Garden Party Penny made whole, the rain one still wet", () => {
  const source = decodePng(
    readFileSync(new URL("../sources/story/party-penny.png", import.meta.url)),
  );
  const door = pennyAtDoor();
  const rain = wholePenny({ door: false, dry: false });
  const pixel = (image: typeof door, x: number, y: number) =>
    [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)].join();
  const drop = [0xa8, 0xe0, 0xe6, 255].join();
  for (const penny of [door, rain]) {
    assert.deepEqual([penny.width, penny.height], [source.width, source.height]);
    for (let y = 0; y < penny.height; y++)
      for (let x = 0; x < penny.width; x++) {
        // Her face and paws keep their source pixels.
        if (pixel(source, x, y) !== drop && ((y >= 11 && y <= 24 && x >= 10 && x <= 36) || y >= 48))
          assert.equal(pixel(penny, x, y), pixel(source, x, y), `${x}, ${y}`);
        // Below the collar her flanks are mirror images.
        if (y >= 27 && y <= 38 && x > 23 && x <= 36)
          assert.equal(pixel(penny, x, y), pixel(penny, 46 - x, y), `${x}, ${y}`);
      }
  }
  // The door Penny is dry; the rain Penny keeps every drop.
  for (let y = 0; y < source.height; y++)
    for (let x = 0; x < source.width; x++) {
      assert.notEqual(pixel(door, x, y), drop);
      if (pixel(source, x, y) === drop) assert.equal(pixel(rain, x, y), drop);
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

test("the house rooms centre left, middle and right of the pan", () => {
  const centre = (id: string) => {
    const { left, right } = PIXEL_SCENES.find((scene) => scene.id === id)!.subject;
    return (left + right) / 2;
  };
  assert(Math.abs(centre("story-front-door") - 390) <= 15);
  assert(Math.abs(centre("story-ada-room") - 720) <= 15);
  assert(Math.abs(centre("story-kitchen") - 1050) <= 15);
});

test("kitchen and front door share one drawing; Ada's room differs only by supper", () => {
  assert.deepEqual(drawn.get("story-kitchen")!.data, drawn.get("story-front-door")!.data);
  assert.equal(HOUSE_SCENES["story-kitchen"].base, HOUSE_SCENES["story-front-door"].base);
  assert.notDeepEqual(drawn.get("story-ada-room")!.data, drawn.get("story-kitchen")!.data);
});

const allOptions: HouseOptions[] = [
  ...Object.values(HOUSE_SCENES).map(({ options }) => options),
  ...Object.values(ROOM_VARIANTS),
];

test("outside the boarding glow, every window, the lit attic one included, stays dimmer than the rock's glow", () => {
  for (const options of allOptions.filter(({ glow }) => !glow)) {
    const drawing = house(options);
    assert(drawing.windows.length >= 7);
    assert(brightestWindow(drawing) < luma(GLOW) - 20, `brightest ${brightestWindow(drawing)}`);
  }
});

test("the rock is the brightest point of every glowing room, and of the whole night house", () => {
  for (const options of allOptions.filter(({ glow, lighting }) => glow || lighting === "night")) {
    const { canvas, rock } = house(options);
    const area =
      options.lighting === "night" ? { left: 0, top: 0, right: 479, bottom: 179 } : ROOMS.adaRoom;
    let [inside, outside] = [0, 0];
    for (let y = area.top; y <= area.bottom; y++)
      for (let x = area.left; x <= area.right; x++) {
        const value = luma(canvas.get(x, y));
        const onRock = x >= rock.left && x <= rock.right && y >= rock.top && y <= rock.bottom;
        if (onRock) inside = Math.max(inside, value);
        else outside = Math.max(outside, value);
      }
    assert(inside > outside, `${JSON.stringify(options)}: rock ${inside}, elsewhere ${outside}`);
  }
});

test("Ada's-room variants change only her room, so their patches stay inside it", () => {
  const bases = new Map<string, PixelCanvas>();
  for (const options of Object.values(ROOM_VARIANTS)) {
    const key = options.lighting;
    if (!bases.has(key))
      bases.set(key, house({ lighting: options.lighting, rock: "polished", supper: false }).canvas);
    const base = bases.get(key)!;
    const { canvas } = house(options);
    const { bottom, left, right, top } = ROOMS.adaRoom;
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++)
        if (x < left || x > right || y < top || y > bottom)
          assert.deepEqual(
            canvas.get(x, y),
            base.get(x, y),
            `${JSON.stringify(options)} at (${x}, ${y})`,
          );
  }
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

test("Grandma's garden states change only the potting table's corner of the lawn", () => {
  const base = drawn.get("story-grandma-garden")!;
  for (const state of PIXEL_STATES) {
    assert.equal(state.base, "base-grandma-garden", state.id);
    const canvas = state.draw();
    const changed: [number, number][] = [];
    for (let y = 0; y < canvas.height; y++)
      for (let x = 0; x < canvas.width; x++)
        if (!sameRgb(canvas.get(x, y), base.get(x, y))) changed.push([x, y]);
    assert(changed.length > 0, state.id);
    for (const [x, y] of changed) assert(x >= 99 && x <= 163 && y >= 59 && y <= 94, state.id);
  }
});

test("the schoolyard friends share the schoolyard's drawing", () => {
  assert.deepEqual(
    drawn.get("story-schoolyard-friends")!.data,
    drawn.get("story-schoolyard")!.data,
  );
});
