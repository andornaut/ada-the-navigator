import type { Renderer, Scene, Textures } from "phaser";

import { type AlphaPixels, TextureAlpha } from "../art/index.ts";

/** The frame's alpha, drawn on `context`, which it resizes, unless its texture kept that alone. */
export function frameAlpha(frame: Textures.Frame, context: CanvasRenderingContext2D): AlphaPixels {
  // A strip cut into equal frames can give one a fraction of a texel.
  const x = Math.round(frame.cutX);
  const y = Math.round(frame.cutY);
  const width = Math.max(1, Math.floor(frame.cutWidth));
  const height = Math.max(1, Math.floor(frame.cutHeight));
  const image: unknown = frame.source.image;
  if (image instanceof TextureAlpha) {
    return image.read(x, y, width, height);
  }
  context.canvas.width = width;
  context.canvas.height = height;
  context.drawImage(image as CanvasImageSource, x, y, width, height, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
}

/** A picture to draw a frame from, and where in it the frame begins. */
export interface FramePicture {
  readonly image: CanvasImageSource;
  readonly x: number;
  readonly y: number;
}

/**
 * The frame's picture. One whose texture gave up its pixels is read back from the GPU, which makes
 * the page wait for it: only for work done once, such as a wreck's pieces.
 */
export function framePicture(scene: Pick<Scene, "game">, frame: Textures.Frame): FramePicture {
  const image: unknown = frame.source.image;
  if (!(image instanceof TextureAlpha)) {
    return { image: image as CanvasImageSource, x: frame.cutX, y: frame.cutY };
  }
  const width = Math.max(1, frame.cutWidth);
  const height = Math.max(1, frame.cutHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const { gl } = scene.game.renderer as Renderer.WebGL.WebGLRenderer;
  const texture = frame.source.glTexture?.webGLTexture;
  if (texture && !gl.isContextLost()) {
    const data = new Uint8Array(width * height * 4);
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    // A texture holds its rows from the bottom up.
    const bottom = frame.source.height - frame.cutY - height;
    gl.readPixels(frame.cutX, bottom, width, height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
    gl.deleteFramebuffer(target);
    // The GPU holds colour multiplied by alpha; a canvas takes it apart from alpha.
    const pixels = new Uint8ClampedArray(data.length);
    const stride = width * 4;
    for (let from = 0; from < data.length; from += 4) {
      const alpha = data[from + 3]!;
      if (alpha > 0) {
        const column = from % stride;
        const to = data.length - stride - (from - column) + column;
        for (let channel = 0; channel < 3; channel++) {
          pixels[to + channel] = (data[from + channel]! * 255) / alpha;
        }
        pixels[to + 3] = alpha;
      }
    }
    canvas.getContext("2d")?.putImageData(new ImageData(pixels, width, height), 0, 0);
  }
  return { image: canvas, x: 0, y: 0 };
}
