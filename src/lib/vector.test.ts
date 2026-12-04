import { describe, expect, it } from "vitest";

import {
  add,
  distance,
  dot,
  fromScreen,
  magnitude,
  rotate,
  scale,
  subtract,
  toScreen,
} from "./index.ts";

describe("vector arithmetic", () => {
  it("adds, subtracts, scales and measures", () => {
    expect(add({ x: 1, y: 2 }, { x: 3, y: -4 })).toEqual({ x: 4, y: -2 });
    expect(subtract({ x: 1, y: 2 }, { x: 3, y: -4 })).toEqual({ x: -2, y: 6 });
    expect(scale(2, { x: 1.5, y: -3 })).toEqual({ x: 3, y: -6 });
    expect(dot({ x: 1, y: 2 }, { x: 3, y: 4 })).toBe(11);
    expect(magnitude({ x: 3, y: 4 })).toBe(5);
    expect(distance({ x: 1, y: 1 }, { x: 4, y: 5 })).toBe(5);
  });

  it("turns from positive x toward positive y", () => {
    const turned = rotate(Math.PI / 2, { x: 1, y: 0 });
    expect(turned.x).toBeCloseTo(0);
    expect(turned.y).toBeCloseTo(1);
  });

  it("projects world offsets onto the screen and back", () => {
    expect(toScreen({ x: 2, y: 1 })).toEqual({ x: 1, y: 1.5 });
    expect(fromScreen({ x: 1, y: 1.5 })).toEqual({ x: 2, y: 1 });
  });
});
