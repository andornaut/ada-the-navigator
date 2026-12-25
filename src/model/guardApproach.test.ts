import { expect, it } from "vitest";

import { guardApproach } from "./guardApproach.ts";

const ZONE = { radius: 320, x: 0, y: 0 };

it.each([380, 381, 390, 500, 900])(
  "takes a ship %i from a zone's centre past it without pointing into the zone",
  (distance) => {
    const guard = { radius: 60, x: -distance, y: 1 };
    const way = guardApproach({}, [ZONE], { x: 800, y: 0 }, guard);
    const step = { x: way.x - guard.x, y: way.y - guard.y };
    const length = Math.hypot(step.x, step.y);
    expect(length).toBeGreaterThan(100);
    const beside = { x: guard.x + step.x / length, y: guard.y + step.y / length };
    expect(Math.hypot(guard.x + step.x / 2, guard.y + step.y / 2)).toBeGreaterThan(379);
    expect(beside.y).toBeGreaterThan(guard.y);
  },
);

it("flies straight at Ada with no zone between them", () => {
  const guard = { radius: 60, x: -900, y: 0 };
  expect(guardApproach({}, [], { x: 800, y: 0 }, guard)).toEqual({ x: 800, y: 0 });
});

it("makes for the zone's edge nearest Ada while she is inside it, round the zone if need be", () => {
  const ada = { x: 295, y: 0 };
  const near = guardApproach({}, [ZONE], ada, { radius: 60, x: 900, y: 0 });
  expect(near.x).toBeCloseTo(387.6);
  expect(near.y).toBeCloseTo(0);
  const far = { radius: 60, x: -380, y: 1 };
  const way = guardApproach({}, [ZONE], ada, far);
  expect(Math.hypot((far.x + way.x) / 2, (far.y + way.y) / 2)).toBeGreaterThan(379);
  expect(way.y).toBeGreaterThan(100);
});
