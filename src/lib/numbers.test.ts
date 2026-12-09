import { describe, expect, it } from "vitest";

import { headingIndex } from "./index.ts";

describe("headingIndex", () => {
  it("counts headings by world angle from the positive x axis toward positive y", () => {
    expect(headingIndex(16, { x: 1, y: 0 })).toBe(0);
    expect(headingIndex(16, { x: 0, y: 1 })).toBe(4);
    expect(headingIndex(16, { x: -1, y: -1 })).toBe(10);
    expect(headingIndex(64, { x: -1, y: -1 })).toBe(40);
  });
});
