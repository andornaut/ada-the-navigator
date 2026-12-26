import type { Rect } from "@andornaut/game-kit/runtime/rect";

import { EXPLORED_CELL, type LocalMap } from "../../model/index.ts";
import { UNLISTED_COLOURS } from "../layout/index.ts";
import { fogBlur, fogReveal, type MapView, toScreen } from "./layout/index.ts";

/**
 * Draw the fog with its light reveal: exactly the explored area, the union of its covered cells.
 * Each cell projects to a diamond `EXPLORED_CELL * scale` across each way and half that down;
 * the union is cut from the fog in one blurred fill, so its feather is the reveal's. Cells whose
 * diamond and feather miss the canvas are skipped. The filtered fill is clipped to the visible
 * diamonds' bounds plus eight Gaussian sigmas and two pixels for antialiasing.
 */
export function drawMapFog(
  context: CanvasRenderingContext2D,
  inner: Rect,
  current: MapView,
  map: Pick<LocalMap, "explored" | "revealRadius">,
  px: number,
  colour: string,
  width: number,
  height: number,
): void {
  const sigma = fogReveal(map.revealRadius, current.scale).sigma * px;
  const across = EXPLORED_CELL * current.scale * px;
  const down = across / 2;
  // A hair of overlap keeps neighbouring diamonds from leaving antialiased seams.
  const halfAcross = across + 0.5;
  const halfDown = down + 0.5;
  const reach = halfAcross + 3 * sigma;
  context.globalCompositeOperation = "source-over";
  context.filter = "none";
  context.fillStyle = colour;
  context.fillRect(0, 0, width, height);
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  // The fill closes each diamond implicitly, avoiding a closePath call for every cell.
  context.beginPath();
  for (const cell of map.explored) {
    const at = toScreen(inner, current, cell);
    const x = at.x * px;
    const y = at.y * px;
    if (x + reach < 0 || y + reach < 0 || x - reach > width || y - reach > height) {
      continue;
    }
    left = Math.min(left, x - halfAcross);
    right = Math.max(right, x + halfAcross);
    top = Math.min(top, y - halfDown);
    bottom = Math.max(bottom, y + halfDown);
    context.moveTo(x, y - halfDown);
    context.lineTo(x + halfAcross, y);
    context.lineTo(x, y + halfDown);
    context.lineTo(x - halfAcross, y);
  }
  if (left >= right || top >= bottom) {
    return;
  }
  const padding = Math.ceil(8 * sigma + 2);
  const x = Math.max(0, Math.floor(left) - padding);
  const y = Math.max(0, Math.floor(top) - padding);
  const clip = new Path2D();
  clip.rect(
    x,
    y,
    Math.min(width, Math.ceil(right) + padding) - x,
    Math.min(height, Math.ceil(bottom) + padding) - y,
  );
  context.save();
  context.clip(clip);
  context.globalCompositeOperation = "destination-out";
  context.filter = fogBlur(sigma);
  context.fillStyle = UNLISTED_COLOURS.fogMask;
  context.fill();
  context.restore();
}
