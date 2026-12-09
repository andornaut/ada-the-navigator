import { describe, expect, it } from "vitest";

import {
  fields,
  finitePair,
  fraction,
  isHexColour,
  isRecord,
  nonEmptyText,
  nonnegative,
  positive,
  readPoint,
} from "./index.ts";

describe("JSON guards", () => {
  it("read objects other than arrays and null as records", () => {
    expect([{}, { a: 1 }].every(isRecord)).toBe(true);
    expect([null, [], 0, "", undefined].some(isRecord)).toBe(false);
    expect(fields([1])).toBeUndefined();
    expect(fields({ a: 1 })).toEqual({ a: 1 });
  });

  it("bound finite numbers", () => {
    expect([1, 0.5].every(positive)).toBe(true);
    expect([0, -1, Infinity, NaN, "1"].some(positive)).toBe(false);
    expect(nonnegative(0)).toBe(true);
    expect([0, 1, 0.25].every(fraction)).toBe(true);
    expect([-0.1, 1.1, NaN, Infinity].some(fraction)).toBe(false);
  });

  it("read text, colours and points", () => {
    expect(nonEmptyText("a")).toBe(true);
    expect(nonEmptyText("")).toBe(false);
    expect(["#a0B1c2", "#000000"].every(isHexColour)).toBe(true);
    expect(["#abc", "a0b1c2", 0xa0b1c2].some(isHexColour)).toBe(false);
    expect(finitePair([1, 2])).toBe(true);
    expect([[1], [1, 2, 3], [1, NaN]].some(finitePair)).toBe(false);
    expect(readPoint([3, -4])).toEqual({ x: 3, y: -4 });
    expect(readPoint([3, "4"])).toBeUndefined();
  });
});
