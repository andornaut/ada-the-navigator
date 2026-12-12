import { composite, filledImage, resizeLanczos3 } from "@andornaut/art-kit/build/raster";
import { blankImage, type RgbaImage } from "@andornaut/art-kit/build/rgbaImage";
import { fillPolygon, rgba } from "./paint.ts";

export const CINEMATIC_WARP_CELL = { width: 480, height: 270 } as const;
export const CINEMATIC_WARP_FRAMES = Array.from({ length: 40 }, (_, frame) => `t${frame}` as const);

// Retain the approved 960 by 540 composition in its authored coordinate space.
const width = 960;
const height = 540;
const scale = 2;
const fullTurn = Math.PI * 2;
const bands = [
  { radius: 410, colour: "29324e", drift: 28, phase: 0.2 },
  { radius: 325, colour: "343557", drift: 35, phase: 0.8 },
  { radius: 259, colour: "46416b", drift: 25, phase: 1.35 },
  { radius: 188, colour: "373552", drift: 22, phase: 1.9 },
  { radius: 147, colour: "292b4c", drift: 24, phase: 2.4 },
  { radius: 102, colour: "232241", drift: 18, phase: 2.9 },
  { radius: 67, colour: "15182f", drift: 10, phase: 3.45 },
  { radius: 41, colour: "0f1126", drift: 8, phase: 3.95 },
] as const;

function point(angle: number, radius: number, drift: number, phase: number, motion: number) {
  const breath = Math.sin(motion - radius / 78);
  const contour =
    1 +
    0.25 * Math.sin(2 * angle + phase) +
    0.16 * Math.cos(3 * angle - phase * 1.14) +
    0.055 * Math.sin(5 * angle + phase);
  const bend = 0.44 * Math.sin(angle + phase * 0.8) + 0.27 * breath;
  const distance = radius * contour * (1 + 0.075 * breath);
  const x = width / 2 + drift * Math.cos(phase + motion) + 1.18 * distance * Math.cos(angle + bend);
  const y =
    height / 2 + drift * 0.5 * Math.sin(phase + motion) + 0.79 * distance * Math.sin(angle + bend);
  return [x * scale, y * scale] as const;
}

export function cinematicWarpSheet(): RgbaImage {
  const cell = CINEMATIC_WARP_CELL;
  const columns = 8;
  const count = CINEMATIC_WARP_FRAMES.length;
  const atlas = blankImage(columns * cell.width, Math.ceil(count / columns) * cell.height);
  for (let frame = 0; frame < count; frame++) {
    const motion = (frame * fullTurn) / count;
    const image = filledImage(rgba("202b45"), width * scale, height * scale);
    for (const { radius, colour, drift, phase } of bands) {
      const outline = Array.from({ length: 192 }, (_, index) =>
        point((index * fullTurn) / 192, radius, drift, phase, motion),
      );
      fillPolygon(image, outline, rgba(colour));
    }
    const tile = resizeLanczos3(cell.width, cell.height, image);
    composite(
      { x: (frame % columns) * cell.width, y: Math.floor(frame / columns) * cell.height },
      tile,
      atlas,
    );
  }
  return atlas;
}
