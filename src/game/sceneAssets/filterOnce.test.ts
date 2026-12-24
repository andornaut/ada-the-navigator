import { expect, it, vi } from "vitest";

import { type FilterRenderer, filterWithoutUpload } from "./filterOnce.ts";

function harness(lost = false) {
  const upload = vi.fn();
  const texture = { magFilter: 1, minFilter: 1, webGLTexture: {} };
  const other = { ...texture };
  const units = [other];
  const texParameteri = vi.fn();
  const renderer: FilterRenderer<typeof texture> = {
    gl: {
      LINEAR: 1,
      NEAREST: 2,
      TEXTURE_2D: 3,
      TEXTURE_MAG_FILTER: 4,
      TEXTURE_MIN_FILTER: 5,
      isContextLost: () => lost,
      texParameteri,
    },
    glTextureUnits: {
      bind: (bound, unit) => {
        units[unit] = bound;
      },
      units,
    },
    setTextureFilter: upload,
  };
  filterWithoutUpload(renderer);
  return { other, renderer, texParameteri, texture, units, upload };
}

it("sets a live texture's filter without uploading it, and leaves the bound texture bound", () => {
  const { other, renderer, texParameteri, texture, units, upload } = harness();
  renderer.setTextureFilter(texture, 1);
  expect(upload).not.toHaveBeenCalled();
  expect(texParameteri.mock.calls).toEqual([
    [3, 5, 2],
    [3, 4, 2],
  ]);
  expect(texture).toMatchObject({ magFilter: 2, minFilter: 2 });
  expect(units[0]).toBe(other);
  renderer.setTextureFilter(texture, 0);
  expect(texture).toMatchObject({ magFilter: 1, minFilter: 1 });
});

it("leaves a lost context to Phaser", () => {
  const { renderer, texture, upload } = harness(true);
  renderer.setTextureFilter(texture, 1);
  expect(upload).toHaveBeenCalledWith(texture, 1);
});
