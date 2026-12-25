import { describe, expect, it } from "vitest";

import { TRAIL_RULES } from "../data/featureTrails.ts";
import { armDirection, armPoint, trailLayout } from "../model/index.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import { rampU } from "./colourRamps.ts";
import type { FeatureView } from "./featureMesh.ts";
import { readSeedDriftArt } from "./seedDriftArt.ts";
import { seedDriftAtlas } from "./seedDriftAtlas.ts";
import { profileAt, type SeedDriftPart, seedDriftParts } from "./seedDriftMesh.ts";

const DATA = publicJson(GALAXY_MANIFESTS.get(1)!.links.seedDrift!) as Record<string, unknown>;
const ART = readSeedDriftArt(DATA)!;
const ATLAS = seedDriftAtlas(ART, 2);
const PLACE = { x: 4000, y: -9000 };
const LAYOUT = trailLayout(TRAIL_RULES, 11, [{ id: "growers", place: PLACE }]);
const { arms: ARMS } = LAYOUT.trails[0]!;
const build = () =>
  seedDriftParts(ART, ATLAS, LAYOUT, TRAIL_RULES).map(({ build: make }) => make(() => false)!);
const fill = (part: SeedDriftPart, seconds: number, view: FeatureView) =>
  part.fill({ ...view, cleared: 0, seconds });

interface Corner {
  readonly u: number;
  readonly v: number;
  readonly x: number;
  readonly y: number;
}

/** The listed quads' corners, empty ones left out. */
function quads(part: SeedDriftPart): Corner[][] {
  return Array.from({ length: part.quads }, (_, quad) =>
    [0, 1, 2, 6].map((corner) => {
      const at = part.indices[quad * 8 + corner]! * 4;
      const [x, y, u, v] = part.vertices.subarray(at, at + 4);
      return { u: u!, v: v!, x: x!, y: y! };
    }),
  );
}

/** A view of the play area centred `out` world units along an arm. */
function viewAt(arm: number, out: number, width = 720, height = 360): FeatureView {
  const point = armPoint(ARMS[arm]!, out);
  const x = point.x - point.y;
  const y = (point.x + point.y) / 2;
  return { bottom: y + height / 2, left: x - width / 2, right: x + width / 2, top: y - height / 2 };
}

const area = (quad: readonly Corner[]) => {
  const [a, b, c, d] = quad as [Corner, Corner, Corner, Corner];
  const triangle = (p: Corner, q: Corner, r: Corner) =>
    Math.abs((q.x - p.x) * (r.y - p.y) - (r.x - p.x) * (q.y - p.y)) / 2;
  return triangle(a, b, c) + triangle(b, c, d);
};
const bandArea = (part: SeedDriftPart) =>
  quads(part)
    .slice(0, part.quads - part.marks)
    .reduce((sum, quad) => sum + area(quad), 0);

describe("readSeedDriftArt", () => {
  it("rejects data it cannot draw", () => {
    const patch = DATA.patch as Record<string, unknown>;
    for (const wrong of [
      { version: 2 },
      { fade: 0 },
      { profile: [[0, 0]] },
      { bands: [] },
      { bands: [{ color: "gold", d: 0, from: 0, half: 1, length: 1, s: 0 }] },
      { seeds: [[0, 0, 0, 3, 1, 0]] },
      { spores: [[0, 0, 0, 0]] },
      { patch: { ...patch, bands: undefined } },
    ]) {
      expect(readSeedDriftArt({ ...DATA, ...wrong }), JSON.stringify(wrong)).toBeUndefined();
    }
    expect(readSeedDriftArt(undefined)).toBeUndefined();
  });

  it("keeps the patch within the largest lookalike and the tile as wide as an arm", () => {
    expect(ART.patch.length).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.length);
    expect(ART.patch.width).toBeLessThanOrEqual(TRAIL_RULES.lookalikes.width);
    expect(ART.tile.width).toBe(TRAIL_RULES.armWidth);
  });
});

describe("seed drift mesh", () => {
  it("joins a profile's points without overshoot", () => {
    for (const { profile } of [ART.tile, ART.patch]) {
      for (const [u, h] of profile) {
        expect(profileAt(profile, u)).toBeCloseTo(h);
      }
      const between = Array.from({ length: 101 }, (_, step) => profileAt(profile, step / 100));
      expect(Math.min(...between)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...between)).toBeLessThanOrEqual(1);
    }
  });

  it("thickens towards the place along both arms", () => {
    const [trail] = build();
    for (const arm of [0, 1]) {
      const shown = [7000, 5000, 3000, 1000].map((out) => {
        // A whole tile's length either side evens out where its bands and seeds happen to lie.
        fill(trail!, 0, viewAt(arm, out, 2400, 1200));
        return { bands: bandArea(trail!), marks: trail!.marks };
      });
      for (const key of ["bands", "marks"] as const) {
        const values = shown.map((entry) => entry[key]);
        expect(values, key).toEqual([...values].sort((a, b) => a - b));
      }
    }
  });

  it("draws every band opaque", () => {
    for (const part of build()) {
      fill(part, 0, { bottom: 1e5, left: -1e5, right: 1e5, top: -1e5 });
      const bands = quads(part)
        .slice(0, part.quads - part.marks)
        .flat();
      expect(bands.length).toBeGreaterThan(0);
      expect(new Set(bands.map(({ u }) => u))).toEqual(
        new Set([Math.fround(rampU(1, ATLAS.width))]),
      );
    }
  });

  it("lists every seed and spore a view shows, and few it does not", () => {
    const [trail] = build();
    const view = viewAt(0, 600);
    const inside = (quad: readonly Corner[]) => {
      const x = quad.reduce((sum, corner) => sum + corner.x, 0) / 4;
      const y = quad.reduce((sum, corner) => sum + corner.y, 0) / 4;
      return x >= view.left && x <= view.right && y >= view.top && y <= view.bottom;
    };
    const marks = () => quads(trail!).slice(trail!.quads - trail!.marks);
    fill(trail!, 500, view);
    const near = marks();
    const shown = near.filter(inside);
    expect(shown.length).toBeGreaterThan(100);
    expect(near.length - shown.length).toBeLessThan(shown.length * 0.2);
    fill(trail!, 500, viewAt(0, 600, 1600, 800));
    expect(marks().filter(inside)).toEqual(shown);
  });

  it("moves only the seeds and spores, towards the place at the data's speed", () => {
    const [trail] = build();
    const view = viewAt(0, 2000);
    const snapshot = (seconds: number) => {
      fill(trail!, seconds, view);
      const all = quads(trail!);
      return { bands: all.slice(0, -trail!.marks), marks: all.slice(-trail!.marks) };
    };
    const before = snapshot(0);
    const after = snapshot(1);
    expect(after.bands).toEqual(before.bands);
    const direction = armDirection(ARMS[0], 2000);
    const step = {
      x: (direction.x - direction.y) * ART.speed,
      y: ((direction.x + direction.y) / 2) * ART.speed,
    };
    const middle = (quad: readonly Corner[]) => ({
      x: (quad[0]!.x + quad[3]!.x) / 2,
      y: (quad[0]!.y + quad[3]!.y) / 2,
    });
    const moved = before.marks.filter((mark) => {
      const from = middle(mark);
      return after.marks.some((other) => {
        const to = middle(other);
        return Math.hypot(to.x - from.x - step.x, to.y - from.y - step.y) < 1.5;
      });
    });
    expect(moved.length).toBeGreaterThan(before.marks.length * 0.9);
  });

  it("draws nothing past an arm's tip, and shows each lookalike whole and still", () => {
    const [trail, ...lookalikes] = build();
    fill(trail!, 0, viewAt(0, TRAIL_RULES.armLength + 1500));
    expect(trail!.quads).toBe(0);
    expect(lookalikes).toHaveLength(LAYOUT.lookalikes.length);
    const all = { bottom: 2000, left: -2000, right: 2000, top: -2000 };
    for (const part of lookalikes) {
      fill(part, 0, all);
      expect(part.marks).toBe(ART.patch.seeds.s.length + ART.patch.spores.s.length);
      const still = quads(part);
      fill(part, 1000, all);
      expect(quads(part)).toEqual(still);
    }
  });

  it("fills the same buffers each frame, padded with empty quads", () => {
    const [trail] = build();
    const { buffer } = trail!.indices;
    fill(trail!, 0, viewAt(1, 300));
    fill(trail!, 0, viewAt(1, 7900));
    expect(trail!.indices.buffer).toBe(buffer);
    expect([...trail!.indices.subarray(trail!.quads * 8)].every((index) => index === 0)).toBe(true);
  });
});
