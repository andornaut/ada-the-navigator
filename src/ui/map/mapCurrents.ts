import type { Rect } from "@andornaut/game-kit/runtime/rect";

import CURRENT_ART from "../../../public/art/whirlpool/currents.json" with { type: "json" };
import { type Current, type LocalMap, pointOnCurrent } from "../../model/index.ts";
import {
  MAP_SCREEN,
  mapProjection,
  type MapView,
  type Point,
  projectedToScreen,
  type zoomStepsFromLimits,
} from "./layout/index.ts";

/** One current in projected units: its path, that path's bounds and its chevron. */
interface CurrentLine {
  readonly bottom: number;
  readonly chevron: { readonly along: Point; readonly tip: Point };
  readonly left: number;
  readonly points: readonly Point[];
  readonly right: number;
  readonly top: number;
}

function currentLine(current: Current): CurrentLine {
  // Every second sample keeps a bend smooth at the closest view. The last sample stays.
  const last = current.points.length - 1;
  const points = current.points
    .filter((_, index) => index % 2 === 0 || index === last)
    .map(mapProjection);
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const { point, tangent } = pointOnCurrent(current, current.length / 2);
  const flow = mapProjection(tangent);
  const size = Math.hypot(flow.x, flow.y);
  return {
    bottom: Math.max(...ys),
    chevron: { along: { x: flow.x / size, y: flow.y / size }, tip: mapProjection(point) },
    left: Math.min(...xs),
    points,
    right: Math.max(...xs),
    top: Math.min(...ys),
  };
}

/** Each currents list's lines: the model keeps one list until the reveal changes. */
const lines = new WeakMap<readonly Current[], readonly CurrentLine[]>();

function linesOf(currents: readonly Current[]): readonly CurrentLine[] {
  let built = lines.get(currents);
  if (!built) {
    built = currents.map(currentLine);
    lines.set(currents, built);
  }
  return built;
}

/**
 * Whirlpool's currents, one faint stroke behind the fog already on the canvas, so the fog and its
 * feather hide them exactly as they hide the field. `steps` places the view in the zoom range:
 * no line at the farthest view, and chevrons pointing downstream only near the closest.
 */
export function drawMapCurrents(
  context: CanvasRenderingContext2D,
  inner: Rect,
  view: MapView,
  steps: ReturnType<typeof zoomStepsFromLimits>,
  map: Pick<LocalMap, "currents">,
  px: number,
): void {
  const { alpha, chevron, chevronSteps, shownSteps, width } = MAP_SCREEN.currents;
  if (!map.currents || steps.fromFarthest < shownSteps) {
    return;
  }
  const withChevrons = steps.fromClosest <= chevronSteps;
  const { height: canvasHeight, width: canvasWidth } = context.canvas;
  const at = (projected: Point): Point => {
    const { x, y } = projectedToScreen(inner, view, projected);
    return { x: x * px, y: y * px };
  };
  context.save();
  context.beginPath();
  for (const line of linesOf(map.currents())) {
    const from = at({ x: line.left, y: line.top });
    const to = at({ x: line.right, y: line.bottom });
    if (to.x < 0 || to.y < 0 || from.x > canvasWidth || from.y > canvasHeight) {
      continue;
    }
    line.points.forEach((point, index) => {
      const { x, y } = at(point);
      if (index === 0) {
        context.moveTo(x, y);
      } else {
        context.lineTo(x, y);
      }
    });
    if (withChevrons) {
      const { along, tip } = line.chevron;
      const { x, y } = at(tip);
      const back = { x: x - along.x * chevron.back * px, y: y - along.y * chevron.back * px };
      const side = { x: -along.y * chevron.side * px, y: along.x * chevron.side * px };
      context.moveTo(back.x + side.x, back.y + side.y);
      context.lineTo(x, y);
      context.lineTo(back.x - side.x, back.y - side.y);
    }
  }
  context.filter = "none";
  context.globalAlpha = alpha;
  context.globalCompositeOperation = "destination-over";
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = width * px;
  context.strokeStyle = CURRENT_ART.streaks.color;
  context.stroke();
  context.restore();
}
