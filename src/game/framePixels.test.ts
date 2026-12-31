import type { Scene, Textures } from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { TextureAlpha } from "../art/index.ts";
import { frameAlpha, framePicture } from "./framePixels.ts";

/** A texture of two columns and three rows whose GPU copy holds its rows from the bottom up. */
const WIDTH = 2;
const ROWS = [
  [
    [200, 100, 50, 255],
    [0, 0, 0, 0],
  ],
  [
    [64, 32, 0, 128],
    [10, 20, 30, 255],
  ],
  [
    [1, 2, 3, 255],
    [4, 5, 6, 255],
  ],
];

const put = vi.fn();

beforeEach(() => {
  put.mockClear();
  vi.stubGlobal(
    "ImageData",
    class {
      readonly data: Uint8ClampedArray;
      constructor(data: Uint8ClampedArray) {
        this.data = data;
      }
    },
  );
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => ({ putImageData: put }) }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const image = new TextureAlpha({
  data: new Uint8ClampedArray(ROWS.flat(2)),
  height: ROWS.length,
  width: WIDTH,
});

const frame = (cutY: number, cutHeight: number) =>
  ({
    cutHeight,
    cutWidth: WIDTH,
    cutX: 0,
    cutY,
    source: { glTexture: { webGLTexture: {} }, height: ROWS.length, image },
  }) as unknown as Textures.Frame;

const gl = {
  FRAMEBUFFER: 1,
  bindFramebuffer: vi.fn(),
  createFramebuffer: () => ({}),
  deleteFramebuffer: vi.fn(),
  framebufferTexture2D: vi.fn(),
  getParameter: () => "bound",
  isContextLost: () => false,
  readPixels: (...args: [number, number, number, number, number, number, Uint8Array]) => {
    const [, y, , height, , , into] = args;
    into.set(
      [...ROWS]
        .reverse()
        .slice(y, y + height)
        .flat(2),
    );
  },
};
const scene = { game: { renderer: { gl } } } as unknown as Pick<Scene, "game">;

it("reads a frame back from the GPU the right way up, its colour apart from its alpha", () => {
  expect(framePicture(scene, frame(0, 2))).toMatchObject({ x: 0, y: 0 });
  const [{ data }] = put.mock.calls[0] as [{ data: Uint8ClampedArray }];
  expect([...data]).toEqual([200, 100, 50, 255, 0, 0, 0, 0, 128, 64, 0, 128, 10, 20, 30, 255]);
  // The renderer's own framebuffer is bound again.
  expect(gl.bindFramebuffer).toHaveBeenLastCalledWith(1, "bound");
});

it("reads a frame's alpha without a canvas once its texture gave up its pixels", () => {
  const { data } = frameAlpha(frame(1, 1), undefined as unknown as CanvasRenderingContext2D);
  expect([data[3], data[7]]).toEqual([255, 255]);
});

it("reads whole rows of a frame whose strip gives it a fraction of a texel", () => {
  const cut = { ...frame(1.5, 1.5), cutWidth: 1.5 } as unknown as Textures.Frame;
  const pixels = frameAlpha(cut, undefined as unknown as CanvasRenderingContext2D);
  expect(pixels).toMatchObject({ height: 1, width: 1 });
  expect([...pixels.data]).toEqual([0, 0, 0, 255]);
});
