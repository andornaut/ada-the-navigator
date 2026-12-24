import { describe, expect, it } from "vitest";

import { ASTEROID_SHAPES } from "../asteroids.ts";
import { inNeedleChannel, type NeedleCourse } from "../needle/geometry.ts";
import type { SpaceObject } from "../types.ts";
import { worldDistance } from "../world/index.ts";
import { sceneryResolution } from "./flightShared.ts";
import { farScenery } from "./sceneryResolution.ts";

const rock = (asteroid: string, x: number, y: number): SpaceObject => ({
  asteroid,
  hp: 1,
  id: "rock",
  kind: "rock",
  radius: 1,
  x,
  y,
});

describe("far scenery", () => {
  it("never rules out a rock a body can touch, across the world seam too", () => {
    const world = { worldSide: 4000 };
    const reach = 20;
    let ruledOut = 0;
    for (const [id, { silhouette }] of ASTEROID_SHAPES) {
      const bound = (silhouette.reach + reach) * Math.SQRT2;
      for (let step = 0; step < 48; step++) {
        const angle = (step * Math.PI) / 24;
        for (const distance of [bound * 0.999, bound * 4, 1900]) {
          const object = rock(
            id,
            1990 + Math.cos(angle) * distance,
            -1990 + Math.sin(angle) * distance,
          );
          const at = { x: 1990, y: -1990 };
          if (farScenery(sceneryResolution, world, reach, at, object)) {
            ruledOut++;
            expect(worldDistance(world, at, object)).toBeGreaterThan(bound);
          }
        }
      }
    }
    expect(ruledOut).toBeGreaterThan(0);
  });
});

describe("Needle channel bounds", () => {
  it("holds the points within half its width and a body's radius of its path", () => {
    const course = {
      gates: [],
      kind: "eye",
      path: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 80 },
      ],
      width: 40,
    } as unknown as NeedleCourse;
    const holds = (x: number, y: number, radius = 5) =>
      inNeedleChannel({ radius }, course, { x, y });
    expect([holds(-25, 0), holds(125, 80), holds(50, 25), holds(100, 105)]).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect([holds(-25.1, 0), holds(125.1, 80), holds(50, 25.1), holds(100, 105.1)]).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
