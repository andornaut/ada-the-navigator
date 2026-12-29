import { expect, it } from "vitest";

import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { distance, toScreen } from "../lib/vector.ts";
import { CHARTING_DASH_COUNT, chartingDashesNear } from "./chartingLine.ts";

const at = (angle: number, radius = CHARTING_RADIUS): Vec => ({
  x: radius * Math.cos(angle),
  y: radius * Math.sin(angle),
});
const turn = 2 * Math.PI;

it("crosses the whole view in dashes 12 px on and 8 off wherever Ada leaves the circle", () => {
  // The offset puts Ada on both sides of the angle where the dashes start again.
  for (let step = 0; step < 400; step++) {
    const ada = at(((step + 0.5) / 400) * turn);
    const centre = toScreen(ada);
    const dashes = chartingDashesNear(ada).map((ends) => ends.map(toScreen));
    for (const [index, [from, to]] of dashes.entries()) {
      expect(distance(from!, to!)).toBeCloseTo(12, 1);
      const next = dashes[index + 1];
      if (next) {
        expect(distance(to!, next[0]!)).toBeCloseTo(8, 1);
      }
    }
    // Both ends of the run lie outside the view.
    for (const end of [dashes[0]![0]!, dashes.at(-1)![1]!]) {
      expect(
        Math.abs(end.x - centre.x) > SCREEN.width / 2 ||
          Math.abs(end.y - centre.y) > SCREEN.height / 2,
      ).toBe(true);
    }
  }
});

it("draws nothing away from the circle, the galaxy's origin included", () => {
  for (const radius of [0, CHARTING_RADIUS - 1000, CHARTING_RADIUS + 1000, 90_000]) {
    expect(chartingDashesNear(at(1, radius))).toEqual([]);
  }
});

it("keeps every dash in place as Ada flies round", () => {
  const places = new Set<string>();
  for (let step = 0; step < 400; step++) {
    for (const [{ x, y }] of chartingDashesNear(at((step / 400) * turn))) {
      places.add(`${x},${y}`);
    }
  }
  expect(places.size).toBe(CHARTING_DASH_COUNT);
});
