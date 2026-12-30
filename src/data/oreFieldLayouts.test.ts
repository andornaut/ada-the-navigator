import { describe, expect, it } from "vitest";

import art from "../../public/art/cartwheel/ore-field.json";
import { ORE_FIELD_LAYOUTS, oreFieldLayout, readOreFieldLayouts } from "./oreFieldLayouts.ts";

const families = [
  "loose-cluster",
  "crescent",
  "two-pockets",
  "broken-ring",
  "scattered-trail",
  "three-pockets",
  "forked-trail",
  "open-spiral",
];
const altered = (change: (copy: typeof art) => void) => {
  const copy = structuredClone(art);
  change(copy);
  return copy;
};

describe("ore field family catalog", () => {
  it("reads eight distinct families, each realizing the ten-through-fourteen counts", () => {
    expect(ORE_FIELD_LAYOUTS.variants.map(({ id }) => id)).toEqual(families);
    expect(ORE_FIELD_LAYOUTS.count).toEqual([10, 14]);
    expect(ORE_FIELD_LAYOUTS.radius).toBe(450);
    expect(ORE_FIELD_LAYOUTS.gap).toBe(55);
    for (const count of [10, 11, 12, 13, 14]) {
      const loose = oreFieldLayout("loose-cluster", count);
      const compositions = loose.map(({ asteroid, frame }) => ({ asteroid, frame }));
      const positions = new Set<string>();
      for (const id of families) {
        const rocks = oreFieldLayout(id, count);
        expect(rocks).toHaveLength(count);
        expect(rocks.map(({ asteroid, frame }) => ({ asteroid, frame }))).toEqual(compositions);
        positions.add(JSON.stringify(rocks.map(({ position }) => position)));
      }
      expect(positions.size).toBe(families.length);
    }
  });

  it("rejects empty or duplicate families and incomplete or duplicate counts", () => {
    expect(() => readOreFieldLayouts({ ...art, variants: [] })).toThrow();
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants.push(copy.variants[0]!);
        }),
      ),
    ).toThrow("duplicate family");
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants[0]!.layouts.pop();
        }),
      ),
    ).toThrow("lacks a supported count");
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants[0]!.layouts.push(copy.variants[0]!.layouts[0]!);
        }),
      ),
    ).toThrow("do not match its count");
    expect(() => oreFieldLayout("unknown", 10)).toThrow();
    expect(() => oreFieldLayout("loose-cluster", 9)).toThrow();
  });

  it("rejects unsupported shapes, frames and overlapping or out-of-bounds geometry", () => {
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants[0]!.layouts[0]!.rocks[0]!.id = "asteroid-m99";
        }),
      ),
    ).toThrow("does not read");
    // Ore fields place medium and large rocks only.
    for (const id of ["asteroid-s1", "asteroid-h1", "resource-m1"]) {
      expect(() =>
        readOreFieldLayouts(
          altered((copy) => {
            copy.variants[0]!.layouts[0]!.rocks[0]!.id = id;
          }),
        ),
      ).toThrow("does not read");
    }
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants[0]!.layouts[0]!.rocks[0]!.frame = 99;
        }),
      ),
    ).toThrow("does not read");
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          copy.variants[0]!.layouts[0]!.rocks[0]!.position = [9999, 0];
        }),
      ),
    ).toThrow("field clearance");
    expect(() =>
      readOreFieldLayouts(
        altered((copy) => {
          const row = copy.variants[0]!.layouts[0]!;
          row.rocks[1]!.position = [...row.rocks[0]!.position];
        }),
      ),
    ).toThrow("field clearance");
    expect(() => readOreFieldLayouts({ ...art, version: 1 })).toThrow("version 2");
  });
});
