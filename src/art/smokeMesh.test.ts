import { describe, expect, it } from "vitest";

import { TRAIL_RULES } from "../data/featureTrails.ts";
import { armPoint, trailLayout } from "../model/index.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import type { FeaturePart } from "./featureMesh.ts";
import { readSmokeArt, type SmokeRibbon } from "./smokeArt.ts";
import { bankAlpha, readSmoke, thinRibbon } from "./smokeMesh.ts";

const DATA = publicJson(GALAXY_MANIFESTS.get(6)!.links.smoke!) as Record<string, unknown>;
const ART = readSmokeArt(DATA)!;
const PLACES = [
  { id: "a", place: { x: 0, y: -7000 } },
  { id: "b", place: { x: 8000, y: 0 } },
];
const LAYOUT = trailLayout(TRAIL_RULES, 11, PLACES);
const build = () =>
  readSmoke(DATA)!
    .parts(LAYOUT, TRAIL_RULES)
    .map(({ build: make }) => make(() => false)!);
const ALL = { bottom: 1e5, left: -1e5, right: 1e5, top: -1e5 };

interface Corner {
  readonly alpha: number;
  /** World units about the part's origin. */
  readonly x: number;
  readonly y: number;
}

/** The listed quads' corners. */
function quads(part: FeaturePart): Corner[][] {
  return Array.from({ length: part.quads }, (_, quad) =>
    [0, 1, 2, 6].map((corner) => {
      const at = part.indices[quad * 8 + corner]! * 4;
      const [x, y, u] = part.vertices.subarray(at, at + 3) as unknown as [number, number, number];
      return { alpha: (u * 128 - 0.5) / 127, x: y + x / 2, y: y - x / 2 };
    }),
  );
}

const triangle = (p: readonly number[], q: readonly number[], r: readonly number[]) =>
  Math.abs((q[0]! - p[0]!) * (r[1]! - p[1]!) - (r[0]! - p[0]!) * (q[1]! - p[1]!)) / 2;
/** The area a ribbon's quads fill, each the two triangles a mesh draws it as. */
const filled = (ribbon: SmokeRibbon) =>
  ribbon.slice(1).reduce((sum, [c, d], rib) => {
    const [a, b] = ribbon[rib]!;
    return sum + triangle(a, b, c) + triangle(b, c, d);
  }, 0);
const enclosed = (ribbon: SmokeRibbon) => {
  const outline = [...ribbon.map(([left]) => left), ...ribbon.map(([, right]) => right).reverse()];
  const twice = outline.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = outline[(index + 1) % outline.length]!;
    return sum + x * nextY - nextX * y;
  }, 0);
  return Math.abs(twice) / 2;
};

it("builds the same part a piece at a time", () => {
  const [plan] = readSmoke(DATA)!.parts(LAYOUT, TRAIL_RULES);
  let calls = 1;
  let part = plan!.build(() => true);
  for (; !part; calls++) {
    part = plan!.build(() => true);
  }
  expect(calls).toBeGreaterThan(ART.bank.wisps.length);
  expect(part.vertices).toEqual(build()[0]!.vertices);
});

describe("readSmokeArt", () => {
  it("rejects data it cannot draw", () => {
    const trail = DATA.trail as Record<string, unknown>;
    for (const wrong of [
      { version: 2 },
      { fade: 0 },
      { tones: { body: "violet" } },
      { shapes: [{ body: [[0, 0]], light: [] }] },
      { trail: { ...trail, wisps: [[0, 0, 0, 3, 200, 0, 1]] } },
      { trail: { ...trail, wisps: [[0, 0, 0, 0, 200, 0, 0.5]] } },
    ]) {
      expect(readSmokeArt({ ...DATA, ...wrong }), JSON.stringify(wrong)).toBeUndefined();
    }
  });

  it("keeps to the rules' sizes", () => {
    expect(ART.patch.length).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.length);
    expect(ART.patch.width).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.width);
    expect(ART.trail.width).toBe(TRAIL_RULES.armWidth);
    expect(TRAIL_RULES.apart).toBe(ART.bank.radius + TRAIL_RULES.armWidth / 2);
  });

  it("fills each outline as a ribbon of quads, thinned without changing its shape", () => {
    for (const { body, light } of ART.shapes) {
      for (const ribbon of [body, light]) {
        const area = enclosed(ribbon);
        expect(Math.abs(filled(ribbon) / area - 1)).toBeLessThan(0.02);
        // As a wisp of 300 world units is thinned, or tighter.
        const ribs = thinRibbon(Float64Array.from(ribbon.flat(2)), 0.75 / 300);
        const thin = Array.from({ length: ribs.length / 4 }, (_, rib) => {
          const [ax, ay, bx, by] = ribs.subarray(4 * rib) as unknown as readonly number[];
          return [[ax!, ay!] as const, [bx!, by!] as const] as const;
        });
        expect(thin.length).toBeLessThan(ribbon.length * 0.75);
        expect(Math.abs(filled(thin) / area - 1)).toBeLessThan(0.02);
      }
    }
  });
});

describe("smoke mesh", () => {
  it("keeps the trail out of the bank, behind no tip and thickening towards the settlement", () => {
    const [part] = build();
    part!.fill({ ...ALL, cleared: 0, seconds: 0 });
    const outside = quads(part!)
      .flat()
      .filter(({ x, y }) => Math.hypot(x, y) > ART.bank.radius + 1);
    const { arms } = LAYOUT.trails[0]!;
    const near = (out: number) =>
      outside.filter(({ x, y }) =>
        arms.some((arm) => {
          const at = armPoint(arm, out);
          return Math.hypot(x - at.x, y - at.y) < 600;
        }),
      ).length;
    expect(near(2400)).toBeGreaterThan(near(4800));
    expect(near(4800)).toBeGreaterThan(near(7200));
    expect(Math.max(...outside.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThan(
      TRAIL_RULES.armLength + TRAIL_RULES.armWidth / 2,
    );
  });

  it("keeps every wisp opaque at rest, and only ever fades one while the bank thins", () => {
    const { density, wisps } = ART.bank;
    for (const { from } of wisps) {
      const steps = Array.from({ length: 101 }, (_, step) => bankAlpha(ART, step / 100, from));
      expect(steps[0]).toBe(from < density.whole ? 1 : 0);
      expect(steps.at(-1)).toBe(from < density.thinned ? 1 : 0);
      expect(steps).toEqual([...steps].sort((a, b) => b - a));
    }
    const [part] = build();
    const least = (cleared: number) => {
      part!.fill({ ...ALL, cleared, seconds: 0 });
      return Math.min(...quads(part!).flatMap((quad) => quad.map(({ alpha }) => alpha)));
    };
    expect(least(0)).toBeCloseTo(1, 4);
    expect(least(0.5)).toBeLessThan(0.99);
    expect(least(1)).toBeCloseTo(1, 4);
  });

  it("leaves a quarter of the bank once cleared, and the trail as it was", () => {
    const [part] = build();
    const shown = (cleared: number) => {
      part!.fill({ ...ALL, cleared, seconds: 0 });
      const all = quads(part!);
      const banked = all.filter((quad) =>
        quad.every(({ x, y }) => Math.hypot(x, y) < ART.bank.radius),
      );
      return {
        bank: banked.reduce((sum, [corner]) => sum + corner!.alpha, 0),
        trail: all.length - banked.length,
      };
    };
    const whole = shown(0);
    const half = shown(0.5);
    const thin = shown(1);
    expect(thin.bank / whole.bank).toBeGreaterThan(0.18);
    expect(thin.bank / whole.bank).toBeLessThan(0.3);
    expect(half.bank).toBeLessThan(whole.bank);
    expect(half.bank).toBeGreaterThan(thin.bank);
    expect([half.trail, thin.trail]).toEqual([whole.trail, whole.trail]);
    expect(shown(0)).toEqual(whole);
  });

  it("lists every wisp a view shows, never moves, and draws a lookalike whole", () => {
    const [part, , lookalike] = build();
    const view = { bottom: 180, left: -360, right: 360, top: -180 };
    const inside = ({ x, y }: Corner) => Math.abs(x - y) < 360 && Math.abs(x + y) / 2 < 180;
    const seen = (seconds: number, frame: typeof view) => {
      part!.fill({ ...frame, cleared: 0, seconds });
      return quads(part!).filter((quad) => quad.some(inside));
    };
    const near = seen(0, view);
    expect(near.length).toBeGreaterThan(100);
    // Hardly a rib off screen: those past an edge by less than their own length.
    expect(part!.quads - near.length).toBeLessThan(near.length / 4);
    expect(seen(50, view)).toEqual(near);
    expect(seen(50, ALL)).toEqual(near);
    lookalike!.fill({ ...ALL, cleared: 0, seconds: 0 });
    const whole = quads(lookalike!).flat();
    expect(whole.every(({ alpha }) => Math.abs(alpha - 1) < 1e-4)).toBe(true);
    const { length, width } = TRAIL_RULES.lookalikes;
    expect(Math.max(...whole.map(({ x, y }) => Math.hypot(x, y)))).toBeLessThan(
      Math.hypot(length, width) / 2 + 40,
    );
  });
});
