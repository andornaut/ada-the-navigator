import { describe, expect, it } from "vitest";

import {
  sceneryBodyContact,
  sceneryContact,
  type Silhouette,
  worldSceneryBlocksSegment,
  worldSceneryBodyContact,
  worldSceneryContact,
} from "../asteroids.ts";
import type { Parts } from "../convex.ts";
import type { SpaceObject } from "../types.ts";
import { worldApart, worldCoordinate, worldDelta, worldDistance, worldPoint } from "./index.ts";

const torus = { worldSide: 1000 };
const square: Parts = [
  [
    { x: -10, y: -10 },
    { x: 10, y: -10 },
    { x: 10, y: 10 },
    { x: -10, y: 10 },
  ],
];
const drawn: Silhouette = { frames: [square], reach: Math.SQRT2 * 10 };
const rock = (x: number, y: number): SpaceObject => ({
  hp: 3,
  id: "one-rock",
  kind: "rock",
  radius: 10,
  x,
  y,
});

describe("explicit world contact operands", () => {
  it("preserves legacy coordinates without inferring a world from their values", () => {
    const a = { x: 498, y: 498 },
      b = { x: -498, y: -498 };
    expect(worldDelta({}, a, b)).toEqual({ x: -996, y: -996 });
    expect(worldDistance({}, a, b)).toBe(Math.hypot(996, 996));
    expect(worldPoint({}, a, b)).toBe(b);
    expect(worldDelta(torus, a, b)).toEqual({ x: 4, y: 4 });
    expect(worldDistance(torus, a, b)).toBe(Math.hypot(4, 4));
    expect(worldPoint(torus, a, b)).toEqual({ x: 502, y: 502 });
  });

  it.each([
    [498, 0, -498, 0],
    [0, 498, 0, -498],
    [498, 498, -498, -498],
  ])("uses one whole circle image across a seam or corner (%s,%s)", (x, y, ox, oy) => {
    const object = Object.freeze(rock(ox, oy));
    const center = { x, y };
    const image = { ...object, ...worldPoint(torus, center, object) };
    expect(sceneryContact(object, center, 2)).toBeNull();
    expect(worldSceneryContact(torus, object, center, 2)).toEqual(sceneryContact(image, center, 2));
    expect(worldSceneryContact(torus, object, center, 2)).not.toBeNull();
    expect(worldSceneryContact({}, object, center, 2)).toBeNull();
    expect(object).toEqual(rock(ox, oy));
  });

  it("keeps authored silhouettes and body vertices local and unchanged", () => {
    const object = Object.freeze(rock(-498, -498));
    const center = { x: 498, y: 498 };
    const body: Parts = [
      [
        { x: -3, y: -3 },
        { x: 3, y: -3 },
        { x: 3, y: 3 },
        { x: -3, y: 3 },
      ],
    ];
    const before = structuredClone({ body, drawn });
    const image = { ...object, x: 502, y: 502 };
    expect(worldSceneryContact(torus, object, center, 2, 0, drawn)).toEqual(
      sceneryContact(image, center, 2, 0, drawn),
    );
    expect(worldSceneryBodyContact(torus, object, center, body, 0, 1, drawn)).toEqual(
      sceneryBodyContact(image, center, body, 0, 1, drawn),
    );
    expect(worldSceneryBodyContact(torus, object, center, body, 0, 1, drawn)).not.toBeNull();
    expect({ body, drawn }).toEqual(before);
    expect(object.x).toBe(-498);
    expect(object.id).toBe("one-rock");
  });

  it("calls points apart only beyond the reach and images one axis as the whole point", () => {
    const values = [-1498, -499, -480, -20, 0, 20, 480, 499, 1502];
    for (const context of [torus, {}]) {
      for (const reach of [0, 15, 45, 600]) {
        for (const ax of values) {
          for (const bx of values) {
            const a = { x: ax, y: bx };
            const b = { x: bx, y: 20 };
            if (worldApart(context, a, b, reach)) {
              expect(worldDistance(context, a, b)).toBeGreaterThan(reach);
            }
            const image = worldPoint(context, a, b);
            expect(worldCoordinate(context, a.x, b.x)).toBe(image.x);
            expect(worldCoordinate(context, a.y, b.y)).toBe(image.y);
          }
        }
      }
    }
    expect(worldApart(torus, { x: 0, y: 0 }, { x: 100, y: 0 }, 40)).toBe(true);
    expect(worldApart(torus, { x: 0, y: 0 }, { x: 0, y: -100 }, 40)).toBe(true);
    expect(worldApart(torus, { x: 490, y: 0 }, { x: -490, y: 0 }, 40)).toBe(false);
    expect(worldApart({}, { x: 490, y: 0 }, { x: -490, y: 0 }, 40)).toBe(true);
    // Coordinates a whole period apart are left to the exact test.
    expect(worldApart(torus, { x: 0, y: 0 }, { x: 1000, y: 0 }, 40)).toBe(false);
    expect(worldApart(torus, { x: NaN, y: 0 }, { x: 0, y: 0 }, 40)).toBe(false);
  });

  it.each([false, true])(
    "tests a continuous seam sweep once without wrapping endpoints (corner=%s)",
    (corner) => {
      const object = Object.freeze(rock(-495, corner ? -495 : 0));
      const start = Object.freeze({ x: 490, y: corner ? 490 : 0 });
      const end = Object.freeze({ x: 515, y: corner ? 515 : 0 });
      expect(worldSceneryBlocksSegment(torus, object, start, end, 0)).toBe(true);
      expect(worldSceneryBlocksSegment(torus, object, end, start, 0)).toBe(true);
      expect(worldSceneryBlocksSegment({}, object, start, end, 0)).toBe(false);
      expect(
        worldSceneryBlocksSegment(
          torus,
          object,
          { x: 490, y: 460 },
          { x: 515, y: 460 },
          0,
          0,
          drawn,
        ),
      ).toBe(false);
      expect(end.x).toBe(515);
      expect(object.id).toBe("one-rock");
    },
  );
});
