import { describe, expect, it } from "vitest";

import { NO_EXPLORED } from "./explored.ts";
import { CHARTING_RADIUS, localMap, type MapContext, withinChartingRadius } from "./map.ts";

const near = { id: "near", kind: "beacon" as const, label: "near", x: 1000, y: 0 };
const far = { id: "far", kind: "beacon" as const, label: "far", x: 80000, y: 0 };
function context(charted: readonly (typeof near)[]): MapContext {
  return {
    areaPlaces: charted.map(({ id, kind, label, x, y }) => ({
      id,
      identified: true,
      kind: "landmark",
      label,
      symbol: kind,
      x,
      y,
    })),
    explored: NO_EXPLORED,
    flight: { facing: { x: 0, y: -1 }, galaxy: 1, objects: [], player: { x: 0, y: 0 } },
    holodisk: null,
    job: null,
    label: (id) => id,
    landmarks: { charted, surveyTotal: [near, far].filter(withinChartingRadius).length, total: 2 },
    objective: null,
    progress: { known: [], stations: [] },
    quests: { job: null, story: "", storyComplete: false },
  };
}

describe("landmark survey bounds", () => {
  it("fills every survey pip from the 25k circle's landmarks while far charted ones stay visible", () => {
    expect(CHARTING_RADIUS).toBe(25000);
    expect(localMap(context([near])).surveyed).toBe(1);
    const withFar = localMap(context([near, far]));
    expect(withFar.surveyed).toBe(1);
    expect(withFar.places).toContainEqual(
      expect.objectContaining({ id: far.id, x: far.x, y: far.y }),
    );
    expect(localMap(context([far])).surveyed).toBe(0);
  });
});
