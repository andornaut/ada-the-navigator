import { segmentDistance } from "@andornaut/game-kit/runtime/rect";
import { describe, expect, it } from "vitest";

import { radarRanges } from "../data/ranges.ts";
import type { Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import {
  CHARTING_RADIUS,
  EXPLORED_CELL,
  exploredArea,
  exploredCells,
  exploredFlownCells,
  exploredPercent,
  insideExplored,
  NO_EXPLORED,
  recordFlownPath,
  validExploredRecord,
} from "./explored.ts";

const REVEAL_RADIUS = radarRanges(2).places;

/** A flight along a polyline, recorded step by step as the model records it. */
function fly(path: readonly Vec[], step = 40): string {
  let explored = NO_EXPLORED;
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1]!;
    const to = path[index]!;
    const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / step));
    for (let at = 0; at < count; at++) {
      const a = {
        x: from.x + ((to.x - from.x) * at) / count,
        y: from.y + ((to.y - from.y) * at) / count,
      };
      const b = {
        x: from.x + ((to.x - from.x) * (at + 1)) / count,
        y: from.y + ((to.y - from.y) * (at + 1)) / count,
      };
      explored = recordFlownPath(explored, a, b);
    }
  }
  return explored;
}

/** The exact explored share of the charting circle, in percent, sampled every 100 units. */
function exactPercent(path: readonly Vec[]): number {
  const spacing = 100;
  let inside = 0;
  let covered = 0;
  for (let y = -CHARTING_RADIUS + spacing / 2; y < CHARTING_RADIUS; y += spacing) {
    for (let x = -CHARTING_RADIUS + spacing / 2; x < CHARTING_RADIUS; x += spacing) {
      if (x * x + y * y > CHARTING_RADIUS ** 2) {
        continue;
      }
      inside++;
      for (let index = 1; index < path.length; index++) {
        if (segmentDistance(path[index - 1]!, path[index]!, { x, y }) <= REVEAL_RADIUS) {
          covered++;
          break;
        }
      }
    }
  }
  return (100 * covered) / inside;
}

/** The record's unrounded percent, from its covered samples in the circle. */
function recordPercent(explored: string): number {
  const inCircle = (point: Vec) => point.x ** 2 + point.y ** 2 <= CHARTING_RADIUS ** 2;
  const area = (CHARTING_RADIUS * 2) / EXPLORED_CELL;
  // Every sample is one cell's area; the circle holds about pi r^2 of them.
  const total = (Math.PI * area * area) / 4;
  return (100 * exploredCells(REVEAL_RADIUS, explored).filter(inCircle).length) / total;
}

describe("explored area", () => {
  it("reveals each radar level's range round everywhere already flown, forgetting none of it", () => {
    const explored = fly([
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
    ]);
    const charted = [1, 2, 3, 4, 5].map((level) => {
      const { places } = radarRanges(level);
      expect(insideExplored(places, explored, { x: 1500, y: places - 100 })).toBe(true);
      expect(insideExplored(places, explored, { x: 1500, y: places + 400 })).toBe(false);
      return exploredArea(places, explored).charted;
    });
    expect(charted).toEqual([...new Set(charted)].sort((a, b) => a - b));
    // The next cells widen the area last read as a fresh read of the whole record would.
    const { places } = radarRanges(5);
    const on = recordFlownPath(explored, { x: 3000, y: 0 }, { x: 3500, y: 0 });
    const grown = exploredArea(places, on);
    exploredArea(radarRanges(1).places, on);
    expect(exploredArea(places, on)).toEqual(grown);
  });

  it("starts empty and covers every point within the radius of the path, and none beyond", () => {
    expect(exploredPercent(REVEAL_RADIUS, NO_EXPLORED)).toBe(0);
    expect(insideExplored(REVEAL_RADIUS, NO_EXPLORED, { x: 0, y: 0 })).toBe(false);
    const explored = fly([
      { x: 0, y: 0 },
      { x: 3000, y: 0 },
    ]);
    for (const point of [
      { x: 1500, y: REVEAL_RADIUS - 100 },
      { x: -(REVEAL_RADIUS - 200), y: 0 },
      { x: 3000 + REVEAL_RADIUS - 100, y: 0 },
    ]) {
      expect(insideExplored(REVEAL_RADIUS, explored, point), JSON.stringify(point)).toBe(true);
    }
    for (const point of [
      { x: 1500, y: REVEAL_RADIUS + 400 },
      { x: -(REVEAL_RADIUS + 400), y: 0 },
      { x: 3000 + REVEAL_RADIUS + 400, y: 0 },
    ]) {
      expect(insideExplored(REVEAL_RADIUS, explored, point), JSON.stringify(point)).toBe(false);
    }
  });

  it("maps a known straight path's percent: 7 of the 25000 circle", () => {
    const path = [
      { x: -10000, y: 0 },
      { x: 10000, y: 0 },
    ];
    // A 20000 by 6000 band with round ends: 7.55% of the circle.
    const exact =
      (100 * (20000 * 2 * REVEAL_RADIUS + Math.PI * REVEAL_RADIUS ** 2)) / (Math.PI * 25000 ** 2);
    expect(exact).toBeCloseTo(7.55, 2);
    expect(exploredPercent(REVEAL_RADIUS, fly(path))).toBe(7);
  });

  it.each([
    [
      "diagonal",
      [
        { x: -12000, y: -11000 },
        { x: 12000, y: 13000 },
      ],
    ],
    [
      "turning",
      [
        { x: -20000, y: 3000 },
        { x: 2000, y: -9000 },
        { x: 6000, y: 15000 },
        { x: -9000, y: 9000 },
      ],
    ],
    [
      "sweeping",
      [-18000, -6000, 6000, 18000].flatMap((y, row) =>
        row % 2 === 0
          ? [
              { x: -20000, y: y + 2000 },
              { x: 20000, y: y - 2000 },
            ]
          : [
              { x: 20000, y: y + 2000 },
              { x: -20000, y: y - 2000 },
            ],
      ),
    ],
  ] as const)("keeps a %s flight's reveal and percent within one point of exact", (_, path) => {
    const explored = fly(path);
    const exact = exactPercent(path);
    expect(Math.abs(recordPercent(explored) - exact)).toBeLessThan(1);
    expect(Math.abs(exploredPercent(REVEAL_RADIUS, explored) - exact)).toBeLessThan(1);
  });

  it("covers across the galaxy's seam", () => {
    const edge = GALAXY_SIDE / 2 - 100;
    const explored = fly([
      { x: edge - 1000, y: 0 },
      { x: edge, y: 0 },
    ]);
    expect(insideExplored(REVEAL_RADIUS, explored, { x: -GALAXY_SIDE / 2 + 2000, y: 0 })).toBe(
      true,
    );
    expect(
      exploredCells(REVEAL_RADIUS, explored).some(({ x }) => x < -GALAXY_SIDE / 2 + 3000),
    ).toBe(true);
  });

  it("encodes compactly, round-trips and refuses a malformed record", () => {
    const explored = fly([
      { x: 0, y: 0 },
      { x: 20000, y: 20000 },
    ]);
    expect(validExploredRecord(explored)).toBe(true);
    expect(explored.length).toBeLessThan(2000);
    expect(exploredArea(REVEAL_RADIUS, explored).flown.reduce((sum, value) => sum + value, 0)).toBe(
      exploredFlownCells(explored).length,
    );
    expect(validExploredRecord(NO_EXPLORED)).toBe(true);
    for (const bad of ["0.", "1.0", "1.0.1", "zzzzzzz", "0.1.", 3, null, []]) {
      expect(validExploredRecord(bad), JSON.stringify(bad)).toBe(false);
    }
    // Flying the same cells again leaves the record as it was.
    expect(recordFlownPath(explored, { x: 0, y: 0 }, { x: 100, y: 100 })).toBe(explored);
  });

  it("decodes a record again to the cells and reveal it was recorded with", () => {
    const path = [
      { x: -GALAXY_SIDE / 2 + 100, y: -GALAXY_SIDE / 2 + 100 },
      { x: -GALAXY_SIDE / 2 + 3000, y: -GALAXY_SIDE / 2 + 2000 },
      { x: 9000, y: -4000 },
      { x: GALAXY_SIDE / 2 - 100, y: GALAXY_SIDE / 2 - 100 },
    ];
    const explored = fly(path, 200);
    const recorded = exploredArea(REVEAL_RADIUS, explored);
    const flown = recorded.flown.slice();
    const covered = recorded.covered.slice();
    // Recording other flights retires this record's decoded area, so it decodes afresh.
    for (let index = 0; index < 12; index++) {
      const point = { x: index * 3000, y: 50000 };
      recordFlownPath(NO_EXPLORED, point, point);
    }
    const decoded = exploredArea(REVEAL_RADIUS, explored);
    expect(decoded).not.toBe(recorded);
    expect(decoded.flown).toEqual(flown);
    expect(decoded.covered).toEqual(covered);
    expect(decoded.charted).toBe(recorded.charted);
  });
});
