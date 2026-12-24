import { expect, it } from "vitest";

import { alphaTopRow } from "./lightField.ts";
import { TextureAlpha } from "./textureAlpha.ts";

const pixels = (alphas: readonly number[], width: number) => ({
  data: new Uint8ClampedArray(alphas.flatMap((alpha) => [9, 9, 9, alpha])),
  height: alphas.length / width,
  width,
});

it("keeps which texels show and which a keyline takes, for any region", () => {
  const kept = new TextureAlpha(pixels([0, 1, 127, 128, 255, 0, 0, 60, 200], 3));
  const alphas = (left: number, top: number, width: number, height: number) =>
    [...kept.read(left, top, width, height).data].filter((_, index) => index % 4 === 3);
  expect(alphas(0, 0, 3, 3)).toEqual([0, 1, 1, 255, 255, 0, 0, 1, 255]);
  expect(alphas(1, 1, 2, 2)).toEqual([255, 0, 1, 255]);
  // A region past the edge is clear there.
  expect(alphas(2, 2, 2, 2)).toEqual([255, 0, 0, 0]);
});

it("reads the same highest row as the picture, at either threshold", () => {
  const picture = pixels([0, 0, 0, 1, 90, 0, 0, 130], 2);
  const kept = new TextureAlpha(picture).read(0, 0, 2, 4);
  for (const threshold of [0.5, 1 / 255]) {
    expect(alphaTopRow(kept.data, 2, 4, threshold)).toBe(
      alphaTopRow(picture.data, 2, 4, threshold),
    );
  }
});
