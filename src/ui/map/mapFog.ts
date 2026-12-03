import type { Rect } from "@andornaut/game-kit/runtime/rect";

import { EXPLORED_CELL } from "../../model/explored.ts";
import type { LocalMap } from "../../model/map.ts";
import { UNLISTED_COLOURS } from "../layout/index.ts";
import { fogBlur, fogReveal, type MapView, toScreen } from "./layout/index.ts";

/**
 * Draw the fog with its light reveal: exactly the explored area, the union of its covered cells.
 * Each cell projects to a diamond `EXPLORED_CELL * scale` across each way and half that down;
 * the union is cut from the fog in one blurred fill, so its feather is the reveal's. Cells whose
 * diamond and feather miss the canvas are skipped.
 */
export function drawMapFog(
  context: CanvasRenderingContext2D,
  inner: Rect,
  current: MapView,
  map: Pick<LocalMap, "explored">,
  px: number,
  colour: string,
  width: number,
  height: number,
): void {
  const sigma = fogReveal(current.scale).sigma * px;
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
  context.globalCompositeOperation = "destination-out";
  context.filter = fogBlur(sigma);
  context.fillStyle = UNLISTED_COLOURS.fogMask;
  context.beginPath();
  for (const cell of map.explored) {
    const at = toScreen(inner, current, cell);
    const x = at.x * px;
    const y = at.y * px;
    if (x + reach < 0 || y + reach < 0 || x - reach > width || y - reach > height) {
      continue;
    }
    context.moveTo(x, y - halfDown);
    context.lineTo(x + halfAcross, y);
    context.lineTo(x, y + halfDown);
    context.lineTo(x - halfAcross, y);
    context.closePath();
  }
  context.fill();
  context.globalCompositeOperation = "source-over";
  context.filter = "none";
}
