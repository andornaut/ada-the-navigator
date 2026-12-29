import { describe, expect, it } from "vitest";

import type { Current } from "../../model/index.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../../model/world/index.ts";
import { MAP_SCREEN, type MapView, toScreen, zoomStepsFromLimits } from "./layout/index.ts";
import { drawMapCurrents } from "./mapCurrents.ts";

const INNER = { height: 156, width: 644, x: 38, y: 110, zoomHeight: 284 };
const FIELD = { height: 360, width: 720, x: 0, y: 0 };
const SIDE = CURRENT_FLIGHT_TOPOLOGY.side;
const { zoomStep } = MAP_SCREEN;

/** A straight current along world +x from `x`, `length` long. */
function straight(x: number, length: number): Current {
  const stations = [0, length / 2, length];
  return {
    debris: false,
    id: `current:${x}`,
    length,
    points: stations.map((along) => ({ x: x + along, y: 0 })),
    stations,
    width: 400,
  };
}

const limits = (() => {
  const view = { centre: { x: 0, y: 0 }, scale: 1, worldSide: SIDE };
  const { fromClosest, fromFarthest } = zoomStepsFromLimits(INNER, FIELD, view);
  return { max: zoomStep ** fromClosest, min: zoomStep ** -fromFarthest };
})();

/** Each stroked subpath, with the stroke's composite and alpha. */
function drawn(scale: number, currents: readonly Current[] | undefined) {
  const paths: { x: number; y: number }[][] = [];
  const strokes: { alpha: number; composite: string }[] = [];
  const context = {
    beginPath: () => {},
    canvas: { height: 360, width: 720 },
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    lineTo: (x: number, y: number) => paths.at(-1)!.push({ x, y }),
    moveTo: (x: number, y: number) => paths.push([{ x, y }]),
    restore: () => {},
    save: () => {},
    stroke: () =>
      strokes.push({ alpha: context.globalAlpha, composite: context.globalCompositeOperation }),
  };
  const view: MapView = { centre: { x: 0, y: 0 }, scale, worldSide: SIDE };
  drawMapCurrents(
    context as unknown as CanvasRenderingContext2D,
    INNER,
    view,
    zoomStepsFromLimits(INNER, FIELD, view),
    currents ? { currents: () => currents } : {},
    1,
  );
  return { paths, strokes, view };
}

describe("currents on the Map", () => {
  it("strokes once behind the fog, and only the currents in view", () => {
    const { paths, strokes } = drawn(limits.max / zoomStep ** 2, [
      straight(0, 3000),
      straight(80_000, 3000),
    ]);
    expect(paths).toHaveLength(1);
    expect(strokes).toEqual([{ alpha: MAP_SCREEN.currents.alpha, composite: "destination-over" }]);
  });

  it("draws nothing at the farthest view or without currents, and lines one step in", () => {
    const current = [straight(0, 3000)];
    expect(drawn(limits.min, current).strokes).toEqual([]);
    expect(drawn(limits.max, undefined).strokes).toEqual([]);
    expect(drawn(limits.min * zoomStep, current).paths).toHaveLength(1);
  });

  it("adds one chevron to each, only at the two closest steps", () => {
    const count = (scale: number) => drawn(scale, [straight(0, 3000)]).paths.length - 1;
    expect(count(limits.max)).toBe(1);
    expect(count(limits.max / zoomStep)).toBe(1);
    expect(count(limits.max / zoomStep ** 2)).toBe(0);
  });

  it("points each chevron downstream", () => {
    const { paths, view } = drawn(limits.max, [straight(0, 3000)]);
    const [from, tip, to] = paths[1]!;
    const middle = toScreen(INNER, view, { x: 1500, y: 0 });
    expect(tip!.x).toBeCloseTo(middle.x);
    expect(tip!.y).toBeCloseTo(middle.y);
    // World +x flows right and down on the Map: both arms trail up and left of the tip.
    const flow = { x: 2 / Math.sqrt(5), y: 1 / Math.sqrt(5) };
    for (const arm of [from!, to!]) {
      const along = (arm.x - tip!.x) * flow.x + (arm.y - tip!.y) * flow.y;
      expect(along).toBeCloseTo(-MAP_SCREEN.currents.chevron.back);
    }
  });
});
