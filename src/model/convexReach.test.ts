import { describe, expect, it } from "vitest";

import { ASTEROID_SHAPES } from "./asteroids.ts";
import { type Parts, partsExit, partsReach, worldParts } from "./convex.ts";
import { shipSilhouette } from "./nose.ts";

const reference = (parts: Parts) =>
  Math.max(0, ...parts.flatMap((part) => part.map((at) => Math.hypot(at.x, at.y))));

describe("immutable outline reach", () => {
  it("preserves every ship heading and asteroid frame radius in screen and world coordinates", () => {
    const outlines = [
      ...Array.from({ length: 64 }, (_, heading) => shipSilhouette(heading)),
      ...[...ASTEROID_SHAPES.values()].flatMap((shape) => shape.silhouette.frames),
    ];
    for (const outline of outlines) {
      for (const parts of [outline, worldParts(outline)]) {
        expect(partsReach(parts)).toBe(reference(parts));
        expect(partsReach(parts)).toBe(reference(parts));
      }
    }
    expect(partsReach([])).toBe(0);
  });

  it("reads an immutable outline once and independently prepares a replacement identity", () => {
    let reads = 0;
    const outline: Parts = [
      [
        {
          get x() {
            reads++;
            return 3;
          },
          get y() {
            reads++;
            return 4;
          },
        },
      ],
    ];
    expect(partsReach(outline)).toBe(5);
    const preparedReads = reads;
    expect(preparedReads).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) {
      expect(partsReach(outline)).toBe(5);
    }
    expect(reads).toBe(preparedReads);
    expect(partsReach([[{ x: 6, y: 8 }]])).toBe(10);
  });
});

describe("the way out of an outline", () => {
  const box = (left: number, right: number) => [
    { x: left, y: 0 },
    { x: right, y: 0 },
    { x: right, y: 10 },
    { x: left, y: 10 },
  ];
  const outline: Parts = [box(0, 10), box(30, 40)];

  it("clears a disc's whole width past the last part it meets", () => {
    const a = { x: 5, y: 5 };
    expect(partsExit(outline, a, { x: 105, y: 5 }, 5) * 100).toBeCloseTo(40, 1);
    expect(partsExit([outline[0]!], a, { x: 105, y: 5 }, 5) * 100).toBeCloseTo(10, 1);
  });

  it("answers 0 for a path that never meets the outline and 1 for one that ends in it", () => {
    expect(partsExit(outline, { x: 0, y: 20 }, { x: 40, y: 20 }, 5)).toBe(0);
    expect(partsExit(outline, { x: 5, y: 5 }, { x: 8, y: 5 }, 5)).toBe(1);
  });
});
