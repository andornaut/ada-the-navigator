import { describe, expect, it } from "vitest";

import type { Vec } from "../data/types.ts";
import { type Parts, unionContact } from "./convex.ts";

const square = (left: number, right: number): Vec[] => [
  { x: left, y: 0 },
  { x: right, y: 0 },
  { x: right, y: 10 },
  { x: left, y: 10 },
];

describe("the exit from inside a union of parts", () => {
  it("passes over a seam for a farther outer edge", () => {
    const parts: Parts = [square(0, 10), square(9, 19)];
    // The first square's right edge is 0.5 away, the outer bottom edge 2.
    expect(unionContact(parts, { x: 9.5, y: 8 }, 0)).toEqual({
      depth: 2,
      normal: { x: 0, y: 1 },
    });
  });
});
