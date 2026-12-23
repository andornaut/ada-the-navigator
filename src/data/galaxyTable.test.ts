import { describe, expect, it } from "vitest";

import { byPosition } from "./galaxies.ts";

describe("sparse galaxy tables", () => {
  it("keeps explicit rows independent of chapter availability", () => {
    const own = { value: "own" };
    expect(byPosition({ 1: { value: "fallback" }, 4: own }, 5)).toBe(own);
  });

  it("keeps a shared table usable when a galaxy has no row of its own", () => {
    const inherited = { value: "shared" };
    expect(byPosition({ 1: { value: "first" }, 2: inherited }, 5)).toBe(inherited);
    expect(byPosition({ 1: inherited }, 5)).toBe(inherited);
  });

  it("rejects a table with no applicable row instead of returning undefined", () => {
    expect(() => byPosition({}, 1)).toThrow(RangeError);
  });
});
