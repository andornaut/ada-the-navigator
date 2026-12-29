import { expect, it } from "vitest";

import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { CHARTING_BUOY_COUNT, chartingBuoysNear } from "./chartingBuoys.ts";

const at = (angle: number, radius = CHARTING_RADIUS): Vec => ({
  x: radius * Math.cos(angle),
  y: radius * Math.sin(angle),
});
/** The buoys inside the isometric view centred on Ada. */
const inView = (ada: Vec) =>
  chartingBuoysNear(ada).filter(({ x, y }) => {
    const [dx, dy] = [x - ada.x, y - ada.y];
    return Math.abs(dx - dy) <= SCREEN.width / 2 && Math.abs(dx + dy) / 2 <= SCREEN.height / 2;
  });

it("shows two or three buoys wherever Ada crosses the charting circle", () => {
  const counts = new Set<number>();
  for (let step = 0; step < 5000; step++) {
    counts.add(inView(at((step / 5000) * 2 * Math.PI)).length);
  }
  expect([...counts].sort()).toEqual([2, 3]);
});

it("places none away from the circle, the galaxy's origin included", () => {
  for (const radius of [0, CHARTING_RADIUS - 1000, CHARTING_RADIUS + 1000, 90_000]) {
    expect(chartingBuoysNear(at(1, radius))).toEqual([]);
  }
});

it("keeps every buoy in place as Ada flies round, across both ends of the angle range", () => {
  const places = new Set<string>();
  for (let step = 0; step < 3 * CHARTING_BUOY_COUNT; step++) {
    for (const buoy of chartingBuoysNear(at((step / (3 * CHARTING_BUOY_COUNT)) * 2 * Math.PI))) {
      places.add(`${buoy.x},${buoy.y}`);
    }
  }
  expect(places.size).toBe(CHARTING_BUOY_COUNT);
});
