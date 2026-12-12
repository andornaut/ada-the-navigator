import { insetRect, type Rect, rectContains } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { SHIP_NOSE } from "../../model/nose.ts";
import { NOTCH } from "../../testing/deviceViews.ts";
import { SPACING } from "./core/tokens.ts";
import {
  GALAXY_MAP,
  GALAXY_MAP_ARC,
  GALAXY_MAP_LEGS,
  galaxyMapRects,
  restingTangent,
  routeDistance,
  routeHeading,
  trimmedRouteLeg,
  unlockFlightSeconds,
  unlockSeconds,
} from "./galaxyMap.ts";

const BASE = { height: 360, width: 720 };
const box = ({ height, width, x, y }: Rect) => [x, y, width, height];
const near = (value: number) => expect.closeTo(value, 2);
const inside = (outer: Rect, inner: Rect) => rectContains(insetRect(-1e-9, outer), inner);

describe("route map layout", () => {
  it("places the panel, capture, text and the destination action at 720x360 and on the phone", () => {
    // On the notched phone the game area starts at 31 and the 18.81 bottom inset, past the 16
    // page margin, lifts the column by 2.81.
    const plain = galaxyMapRects(NO_INSETS, BASE);
    const phone = galaxyMapRects(NOTCH.insets, NOTCH.view);
    expect([plain, phone].map((rects) => box(rects.available))).toEqual([
      [16, 16, 688, 328],
      [near(55.52), 16, near(671.64), near(325.19)],
    ]);
    expect([plain, phone].map((rects) => box(rects.panel))).toEqual([
      [53, 176, 614, 112],
      [84, near(173.19), 614, 112],
    ]);
    expect([plain, phone].map((rects) => box(rects.capture))).toEqual([
      [61, 184, 182, 92],
      [92, near(181.19), 182, 92],
    ]);
    expect([plain, phone].map(({ text }) => [text.x, text.y, text.width])).toEqual([
      [255, 184, 404],
      [286, near(181.19), 404],
    ]);
    // The action's widest box: the panel's width, centred on the view.
    expect([plain, phone].map(({ action }) => box(action))).toEqual([
      [53, 296, 614, 48],
      [near(84.34), near(293.19), 614, 48],
    ]);
  });

  it("keeps every rect in the available rect, the end labels 13 and 10.19 above the panel", () => {
    expect(GALAXY_MAP.label.top).toBe(21);
    // Markers 1 and 6 sit lowest on the arc. Their pills and Earth's end at 163.
    const labelBottoms = GALAXY_MAP.centres.map(
      ({ y }) => y + GALAXY_MAP.label.top + GALAXY_MAP.label.height,
    );
    expect(labelBottoms[0]).toBeCloseTo(163, 9);
    expect(labelBottoms[5]).toBeCloseTo(163, 9);
    expect(Math.max(...labelBottoms)).toBeCloseTo(163, 9);
    // Subtract the safe bottom margin (16, or 18.81 on the phone) from the 29 px gap.
    for (const [insets, view, gap] of [
      [NO_INSETS, BASE, 13],
      [NOTCH.insets, NOTCH.view, 29 - NOTCH.insets.bottom],
    ] as const) {
      const rects = galaxyMapRects(insets, view);
      for (const rect of [rects.panel, rects.action, ...rects.markers]) {
        expect(inside(rects.available, rect)).toBe(true);
      }
      expect(rects.panel.y - Math.max(...labelBottoms)).toBeCloseTo(gap, 9);
      expect(gap).toBeGreaterThanOrEqual(SPACING.gap);
    }
  });

  it("keeps marker press areas apart from each other", () => {
    for (const [insets, view] of [
      [NO_INSETS, BASE],
      [NOTCH.insets, NOTCH.view],
    ] as const) {
      const { markers } = galaxyMapRects(insets, view);
      const overlap = (a: Rect, b: Rect) =>
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      for (const [index, marker] of markers.entries()) {
        for (const other of markers.slice(index + 1)) {
          expect(overlap(marker, other)).toBe(false);
        }
      }
    }
  });
});

describe("route arc", () => {
  it("puts the six markers left to right along it at equal angles, as Art's table", () => {
    const art = [
      [96, 122],
      [196.12, 73.82],
      [304.45, 49.12],
      [415.55, 49.12],
      [523.88, 73.82],
      [624, 122],
    ];
    for (const [index, { x, y }] of GALAXY_MAP.centres.entries()) {
      expect(x).toBeCloseTo(art[index]![0]!, 2);
      expect(y).toBeCloseTo(art[index]![1]!, 2);
      expect(Math.hypot(x - GALAXY_MAP_ARC.centre.x, y - GALAXY_MAP_ARC.centre.y)).toBeCloseTo(
        GALAXY_MAP_ARC.radius,
        9,
      );
    }
    const lefts = GALAXY_MAP.centres.map(({ x }) => x);
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
  });
});

describe("route legs", () => {
  it("trims both ends of every leg on the authored circle", () => {
    for (const leg of GALAXY_MAP_LEGS) {
      const trimmed = trimmedRouteLeg(GALAXY_MAP.path.trim, leg);
      expect(Math.hypot(trimmed.from.x - leg.from.x, trimmed.from.y - leg.from.y)).toBeCloseTo(
        15,
        9,
      );
      expect(Math.hypot(trimmed.to.x - leg.to.x, trimmed.to.y - leg.to.y)).toBeCloseTo(15, 9);
      for (const { x, y } of [trimmed.from, trimmed.to]) {
        expect(Math.hypot(x - leg.centre.x, y - leg.centre.y)).toBeCloseTo(leg.radius, 9);
      }
      expect(trimmed.length).toBeCloseTo(81.34, 2);
    }
    expect(GALAXY_MAP.path.open.width).toBe(4);
    expect(GALAXY_MAP.path.locked).toMatchObject({ off: 4, on: 6, width: 2 });
  });
});

describe("route moves", () => {
  it("flies an unlock's trip at clamp(length / 180, 0.8, 2.0) s by its whole arc length", () => {
    const legs = (count: number) => routeDistance((1 + count) as 2 | 3 | 4 | 5 | 6);
    // One leg flies the 0.8 s floor; two legs, 222.68 px, fly 1.237 s, not two floors.
    expect(unlockFlightSeconds(legs(1))).toBe(0.8);
    expect(unlockFlightSeconds(legs(2))).toBeCloseTo(1.237, 3);
    expect(unlockFlightSeconds(359)).toBeLessThan(2);
    expect([360, legs(4), legs(5)].map(unlockFlightSeconds)).toEqual([2, 2, 2]);
  });

  it("arrives 400 ms after the flight starts its departure: Sunflower to Whirlpool at 1200 ms", () => {
    expect(unlockSeconds(1, 2)).toBeCloseTo(1.2, 9);
    // Whirlpool to Cartwheel, three legs of 334.02: 1856 ms of flight, arrival at 2256 ms.
    expect(unlockFlightSeconds(routeDistance(5) - routeDistance(2))).toBeCloseTo(1.856, 3);
    expect(unlockSeconds(2, 5)).toBeCloseTo(2.256, 3);
    expect(unlockSeconds(1, 6)).toBe(2.4);
  });
});

describe("route ship", () => {
  it("draws the heading whose nose angle is nearest the direction", () => {
    for (const [heading, { x, y }] of SHIP_NOSE.noses.entries()) {
      const half = SHIP_NOSE.frame / 2;
      expect(routeHeading({ x: x - half, y: y - half })).toBe(heading);
    }
  });

  it("rests facing the outgoing leg, and at galaxy 6 the incoming leg's end", () => {
    const positions = [1, 2, 3, 4, 5, 6] as const;
    // The arc runs right throughout, rising to its top between galaxies 3 and 4, then falling.
    expect(positions.map((position) => restingTangent(position).x > 0)).toEqual(
      positions.map(() => true),
    );
    expect(positions.map((position) => Math.sign(restingTangent(position).y))).toEqual([
      -1, -1, -1, 1, 1, 1,
    ]);
    // Galaxy 6 faces along the circle's tangent at its own centre, the incoming leg's end.
    const end = restingTangent(6);
    const angle = GALAXY_MAP_ARC.first + 5 * GALAXY_MAP_ARC.step;
    expect(Math.atan2(end.y, end.x)).toBeCloseTo(angle, 2);
    for (const position of positions) {
      const tangent = restingTangent(position);
      const selected = routeHeading(tangent);
      const nose = SHIP_NOSE.noses[selected]!;
      const pivot = SHIP_NOSE.frame / 2;
      const angle = Math.atan2(tangent.y, tangent.x);
      const error = (point: { x: number; y: number }) =>
        Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(point.y - pivot, point.x - pivot) - angle),
            Math.cos(Math.atan2(point.y - pivot, point.x - pivot) - angle),
          ),
        );
      expect(error(nose)).toBe(Math.min(...SHIP_NOSE.noses.map(error)));
    }
  });
});
