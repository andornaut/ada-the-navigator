import { expect, it } from "vitest";

import { darkOpacity, flareLayers, flareLength } from "./bossWarnings.ts";

const warn = (kind: "charge" | "goDark", spent: number) => ({ kind, phase: "warn", spent });

it("flares the engines through a warning and settles as the move starts", () => {
  expect(flareLength(undefined, false)).toBeNull();
  expect(flareLength(warn("goDark", 0.5), false)).toBeNull();
  expect(flareLength(warn("charge", 0), false)).toBe(1);
  expect(flareLength(warn("charge", 0.15), false)).toBeCloseTo(1.3);
  expect(flareLength(warn("charge", 1), false)).toBeCloseTo(1.8);
  expect(flareLength(warn("charge", 0.6), true)).toBe(1.6);
  expect(flareLength({ kind: "charge", phase: "go", spent: 0.1 }, false)).toBeCloseTo(1.4);
  expect(flareLength({ kind: "charge", phase: "go", spent: 0.3 }, false)).toBeNull();
  expect(flareLayers([{ colors: [1, 2], length: 1, name: "outer", width: 1.6 }], 1.5)).toEqual([
    { colors: [0xff9a5c, 0xff9a5c], length: 1.5, name: "outer", width: 2 },
  ]);
});

it("dips, hides, shimmers and returns a boss that goes dark", () => {
  const at = (phase: string, spent: number, reduced = false) =>
    darkOpacity({ kind: "goDark", phase, spent }, reduced);
  expect(darkOpacity({ kind: "charge", phase: "warn", spent: 0.5 }, false)).toBe(1);
  expect(at("warn", 1 / 6)).toBeCloseTo(0.45);
  expect(at("warn", 1)).toBeCloseTo(1);
  expect(at("warn", 1, true)).toBeCloseTo(0.6);
  expect(at("fadeOut", 0.3)).toBe(0);
  expect(at("dark", 1)).toBe(0);
  expect(at("shimmer", 0)).toBeCloseTo(0.3);
  expect(at("shimmer", 0.75)).toBeCloseTo(0.6);
  expect(at("shimmer", 0.4, true)).toBe(0.45);
  expect(at("fadeIn", 0.3)).toBeCloseTo(1);
  expect(at("recover", 0)).toBe(1);
});
