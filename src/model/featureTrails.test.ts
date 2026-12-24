import { describe, expect, it } from "vitest";

import { TRAIL_RULES } from "../data/featureTrails.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { armDirection, armPoint, storyPlacePoint, trailLayout } from "./featureTrails.ts";
import type { FlightState } from "./types.ts";

const { armLength, armWidth, lookalikes } = TRAIL_RULES;
const SEEDS = Array.from({ length: 40 }, (_, index) => index * 7919 + 1);
const PLACES: readonly Vec[] = [
  { x: 0, y: -3000 },
  { x: 17_000, y: 17_000 },
  { x: -24_900, y: 0 },
];

const apart = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

describe("trailLayout", () => {
  it("depends only on the seed and the place", () => {
    const place = PLACES[1]!;
    const layout = trailLayout(TRAIL_RULES, 11, [{ id: "growers", place }]);
    expect(trailLayout(TRAIL_RULES, 11, [{ id: "growers", place: { ...place } }])).toEqual(layout);
    expect(trailLayout(TRAIL_RULES, 12, [{ id: "growers", place }])).not.toEqual(layout);
  });

  it("bends two arms gently from opposite sides of the place, without a corner there", () => {
    for (const seed of SEEDS) {
      const { trails } = trailLayout(TRAIL_RULES, seed, [{ id: "growers", place: PLACES[0]! }]);
      const { arms } = trails[0]!;
      const [first, second] = arms;
      expect(Math.hypot(...Object.values(armPoint(first, 0)))).toBe(0);
      const ahead = armDirection(first, 0);
      const back = armDirection(second, 0);
      expect(ahead.x + back.x).toBeCloseTo(0);
      expect(ahead.y + back.y).toBeCloseTo(0);
      for (const arm of arms) {
        const turn = Math.abs(arm.bend * armLength);
        expect(turn).toBeGreaterThanOrEqual(TRAIL_RULES.turn[0]);
        expect(turn).toBeLessThanOrEqual(TRAIL_RULES.turn[1]);
        // The middle line runs the way armDirection says, at one world unit a unit.
        const from = armPoint(arm, 5001);
        const to = armPoint(arm, 5000);
        const direction = armDirection(arm, 5000.5);
        expect(to.x - from.x).toBeCloseTo(direction.x, 4);
        expect(to.y - from.y).toBeCloseTo(direction.y, 4);
      }
    }
  });

  it("keeps the trails of one galaxy apart, so none crosses another or its bank", () => {
    const places = [
      { id: "a", place: { x: 0, y: -6000 } },
      { id: "b", place: { x: 6000, y: 0 } },
      { id: "c", place: { x: -2000, y: 4000 } },
    ];
    for (const seed of SEEDS) {
      const { lookalikes: patches, trails } = trailLayout(TRAIL_RULES, seed, places);
      expect(patches).toHaveLength(lookalikes.count);
      const lines = trails.map(({ arms, place }) =>
        arms.flatMap((arm) =>
          Array.from({ length: armLength / 100 + 1 }, (_, step) => {
            const point = armPoint(arm, step * 100);
            return { x: place.x + point.x, y: place.y + point.y };
          }),
        ),
      );
      for (const [index, line] of lines.entries()) {
        for (const other of lines.slice(0, index)) {
          const nearest = Math.min(...line.flatMap((a) => other.map((b) => apart(a, b))));
          expect(nearest).toBeGreaterThanOrEqual(TRAIL_RULES.apart);
        }
      }
    }
  });

  it("keeps every lookalike in the charting circle and clear of the trail and its place", () => {
    const reach = Math.hypot(lookalikes.length, lookalikes.width) / 2;
    for (const place of PLACES) {
      for (const seed of SEEDS) {
        const layout = trailLayout(TRAIL_RULES, seed, [{ id: "growers", place }]);
        expect(layout.lookalikes).toHaveLength(lookalikes.count);
        const trail = layout.trails[0]!.arms.flatMap((arm) =>
          Array.from({ length: armLength / 50 + 1 }, (_, step) => {
            const point = armPoint(arm, step * 50);
            return { x: place.x + point.x, y: place.y + point.y };
          }),
        );
        for (const lookalike of layout.lookalikes) {
          expect(apart(lookalike, { x: 0, y: 0 }) + reach).toBeLessThanOrEqual(CHARTING_RADIUS);
          const nearest = Math.min(...trail.map((point) => apart(lookalike, point)));
          // A world unit's slack for the points between the ones placement tests.
          expect(nearest - reach - armWidth / 2).toBeGreaterThan(lookalikes.clearance - 1);
        }
      }
    }
  });
});

describe("storyPlacePoint", () => {
  const flight = (part: Partial<FlightState>) =>
    ({ objects: [], ...part }) as unknown as FlightState;
  const object = { hp: 1, id: "growers", kind: "destination", radius: 30, x: 1, y: 2 } as const;

  it("reads the flight's place, then its reserved site, then the one the campaign keeps", () => {
    const plans = { growers: { site: { ...object, x: 3, y: 4 } } } as unknown as NonNullable<
      FlightState["requiredPlans"]
    >;
    const progress = { requiredSites: { growers: { x: 5, y: 6 } } };
    const placed = flight({ objects: [object], requiredPlans: plans });
    expect(storyPlacePoint(placed, progress, "growers")).toMatchObject({ x: 1, y: 2 });
    const reserved = flight({ requiredPlans: plans });
    expect(storyPlacePoint(reserved, progress, "growers")).toMatchObject({ x: 3, y: 4 });
    expect(storyPlacePoint(flight({}), progress, "growers")).toEqual({ x: 5, y: 6 });
    expect(storyPlacePoint(flight({}), {}, "growers")).toBeUndefined();
  });
});
