import { expect, it, vi } from "vitest";

import { PACK, type PackedFile, packInlineSvgs, type PackPorts } from "./svgPacks.ts";

const svg = (body = "<path/>", root = 'width="8" height="4" viewBox="0 0 8 4"') =>
  `<svg xmlns="http://www.w3.org/2000/svg" ${root}>${body}</svg>`;

type Rasterise = Parameters<PackPorts["rasterise"]>;

function setup() {
  let added: (key: string, type: string, loader: unknown, file: PackedFile) => void = () => {};
  const images: { done: Rasterise[2]; size: Rasterise[1]; svg: string }[] = [];
  const steps: (() => void)[] = [];
  let now = 0;
  const loaded = vi.fn();
  const stop = packInlineSvgs(
    { off: vi.fn(), on: (_event, listener) => (added = listener as typeof added) },
    {
      image: (picture) => picture,
      later: (step) => steps.push(step),
      loaded,
      now: () => (now += PACK.sliceMs / 2),
      rasterise: (text, size, done) => images.push({ done, size, svg: text }),
    },
  );
  const file = (key: string, fields: Partial<PackedFile> = {}, text = svg()) => {
    const made = {
      base64: true,
      config: { height: 4, width: 8 },
      data: undefined,
      key,
      onProcess: vi.fn(),
      onProcessComplete: vi.fn(),
      type: "svg",
      xhrLoader: { responseText: text },
      ...fields,
    };
    const alone = made.onProcess;
    added(key, made.type, undefined, made);
    return { alone, file: made };
  };
  return { file, images, loaded, steps, stop };
}

/** A picture whose texels hold their column and row. */
function drawn({ height, width }: Rasterise[1]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let texel = 0; texel < width * height; texel++) {
    data.set([texel % width, Math.floor(texel / width), 0, 255], texel * 4);
  }
  return { data, height, width };
}

it("draws the frames one task starts from one image, each cut from its own place", async () => {
  const { file, images, loaded, steps } = setup();
  const files = ["a", "b", "c"].map((key) => file(key).file);
  for (const each of files) {
    each.onProcess();
  }
  await Promise.resolve();
  expect(images).toHaveLength(1);
  expect(images[0]!.svg.match(/ x="\d+" y="\d+" width="8" height="4"/gu)).toEqual([
    ' x="0" y="0" width="8" height="4"',
    ' x="10" y="0" width="8" height="4"',
    ' x="20" y="0" width="8" height="4"',
  ]);
  images[0]!.done(drawn(images[0]!.size));
  // The textures of a long pack are made over several tasks.
  expect(files[2]!.onProcessComplete).not.toHaveBeenCalled();
  while (steps.length > 0) {
    steps.shift()!();
  }
  const { data, height, width } = files[1]!.data as ReturnType<typeof drawn>;
  expect([width, height, data[0], data[1], data.at(-4), data.at(-3)]).toEqual([8, 4, 10, 0, 17, 3]);
  expect(loaded.mock.calls.map(([key]) => key as string)).toEqual(["a", "b", "c"]);
});

it("starts another image at the limit of frames", async () => {
  const { file, images } = setup();
  for (let index = 0; index <= PACK.frames; index++) {
    file(`f${index}`).file.onProcess();
  }
  await Promise.resolve();
  expect(images.map(({ svg: text }) => text.match(/viewBox/gu)!.length)).toEqual([PACK.frames, 1]);
});

it.each([
  ["a file fetched by itself", { base64: false }, svg()],
  ["a raster drawn again for a resize", { alone: true }, svg()],
  ["a size that is no whole number of texels", { config: { scale: 1.3 } }, svg()],
  ["names a shared document could mix up", {}, svg('<g id="a"/><path fill="url(#a)"/>')],
  ["a root without a view box", {}, svg("<path/>", 'width="8" height="4"')],
])("leaves %s to the loader", async (_name, fields, text) => {
  const { file, images } = setup();
  const { alone, file: each } = file("a", fields, text);
  each.onProcess();
  await Promise.resolve();
  expect(alone).toHaveBeenCalledOnce();
  expect(images).toEqual([]);
});

it("leaves each frame to the loader when their image fails, and none once stopped", async () => {
  const { file, images, stop } = setup();
  const failed = file("a");
  failed.file.onProcess();
  await Promise.resolve();
  images[0]!.done(undefined);
  expect(failed.alone).toHaveBeenCalledOnce();
  const late = file("b");
  late.file.onProcess();
  await Promise.resolve();
  stop();
  images[1]!.done(drawn(images[1]!.size));
  expect(late.file.onProcessComplete).not.toHaveBeenCalled();
});
