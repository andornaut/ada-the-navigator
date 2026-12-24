// A texture strip of rising opacity for each of a feature's colours, so flat shapes of any colour
// and opacity draw as one mesh that takes both from its texture coordinates.

export const RAMP = { height: 4, width: 128 } as const;

/** Paints a strip for each colour, from the top left of the texture. */
export function paintRamps(colors: readonly string[], context: CanvasRenderingContext2D): void {
  for (const [row, color] of colors.entries()) {
    context.fillStyle = color;
    for (let x = 0; x < RAMP.width; x++) {
      context.globalAlpha = x / (RAMP.width - 1);
      context.fillRect(x, row * RAMP.height, 1, RAMP.height);
    }
  }
  context.globalAlpha = 1;
}

/** The texture coordinate across a strip at `alpha`, in a texture `width` texels wide. */
export const rampU = (alpha: number, width: number): number =>
  (0.5 + alpha * (RAMP.width - 1)) / width;

/** The texture coordinate of strip `row`, in a texture `height` texels high; it runs up, as WebGL's. */
export const rampV = (height: number, row: number): number =>
  1 - ((row + 0.5) * RAMP.height) / height;
