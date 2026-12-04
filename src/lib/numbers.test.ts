import { describe, expect, it } from "vitest";

import { headingIndex, modulo } from "./index.ts";

describe("modulo", () => {
  it("takes the sign of the modulus", () => {
    expect([-17, -1, 0, 1, 16, 17].map((value) => modulo(16, value))).toEqual([15, 15, 0, 1, 0, 1]);
    expect(modulo(360, -90.5)).toBe(269.5);
  });
});

describe("headingIndex", () => {
  it("counts headings by world angle from the positive x axis toward positive y", () => {
    expect(headingIndex(16, { x: 1, y: 0 })).toBe(0);
    expect(headingIndex(16, { x: 0, y: 1 })).toBe(4);
    expect(headingIndex(16, { x: -1, y: -1 })).toBe(10);
    expect(headingIndex(64, { x: -1, y: -1 })).toBe(40);
  });
});
