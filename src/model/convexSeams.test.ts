import { describe, expect, it } from "vitest";

import type { Vec } from "../data/types.ts";
import { ASTEROID_SHAPES } from "./asteroids.ts";
import { grownParts, type Parts, unionContact } from "./convex.ts";
import { shipSilhouette } from "./nose.ts";

const square = (left: number, right: number): Vec[] => [
  { x: left, y: 0 },
  { x: right, y: 0 },
  { x: right, y: 10 },
  { x: left, y: 10 },
];
const copy = (parts: Parts): Parts => parts.map((part) => part.map((at) => ({ ...at })));

describe("the exit from inside a union of parts", () => {
  it("passes over a seam for a farther outer edge, on the first call and after", () => {
    const parts: Parts = [square(0, 10), square(9, 19)];
    for (let call = 0; call < 3; call++) {
      // The first square's right edge is 0.5 away, the outer bottom edge 2.
      expect(unionContact(parts, { x: 9.5, y: 8 }, 0)).toEqual({
        depth: 2,
        normal: { x: 0, y: 1 },
      });
    }
  });

  it("answers the same from an outline already searched as from a new one", () => {
    let inside = 0;
    [...ASTEROID_SHAPES.values()].slice(0, 6).forEach((shape, turn) => {
      const parts = grownParts(shape.silhouette.frames[0]!, shipSilhouette(turn * 9));
      for (let index = 0; index < 24; index++) {
        const reach = shape.silhouette.reach * (index / 24);
        const center = { x: Math.cos(index * 2.4) * reach, y: Math.sin(index * 2.4) * reach };
        const contact = unionContact(parts, center, 0);
        inside += contact ? 1 : 0;
        expect(contact).toEqual(unionContact(copy(parts), center, 0));
      }
    });
    expect(inside).toBeGreaterThan(20);
  });
});
