import { describe, expect, it } from "vitest";

import { EDGE_MARKERS } from "../../data/edgeMarkers.ts";
import type { TargetMarker } from "../../model/targetMarkers.ts";
import {
  clearWorldMarkerUse,
  layoutTargetMarkers,
  type TargetMarkerExtent,
} from "./targetMarkers.ts";
const size = { height: 24, width: 24 };
const context = {
  area: { height: 360, width: 720, x: 0, y: 0 },
  extent: () => size,
  gap: 4,
  player: { x: 0, y: 0 },
};
const marker = (id: string, x = 4000, y = 0): TargetMarker => ({
  id,
  identified: true,
  symbol: "station",
  x,
  y,
});
const directions = [
  { screen: { x: 1, y: 0 }, world: { x: 1, y: -1 } },
  { screen: { x: -1, y: 0 }, world: { x: -1, y: 1 } },
  { screen: { x: 0, y: 1 }, world: { x: 1, y: 1 } },
  { screen: { x: 0, y: -1 }, world: { x: -1, y: -1 } },
  { screen: { x: 1, y: 1 }, world: { x: 3, y: 1 } },
  { screen: { x: -1, y: -1 }, world: { x: -3, y: -1 } },
  { screen: { x: 1, y: -1 }, world: { x: -1, y: -3 } },
  { screen: { x: -1, y: 1 }, world: { x: 1, y: 3 } },
];
function bearing(
  at: {
    x: number;
    y: number;
  },
  direction: {
    x: number;
    y: number;
  },
) {
  const x = at.x - 360,
    y = at.y - 180;
  expect(x * direction.y - y * direction.x).toBeCloseTo(0, 8);
  expect(x * direction.x + y * direction.y).toBeGreaterThan(0);
}
function contact(
  area: typeof context.area,
  extent: TargetMarkerExtent,
  at: {
    x: number;
    y: number;
  },
) {
  const offset = extent.offset ?? { x: 0, y: 0 };
  const gaps = [
    at.x + offset.x - extent.width / 2 - area.x,
    at.y + offset.y - extent.height / 2 - area.y,
    area.x + area.width - at.x - offset.x - extent.width / 2,
    area.y + area.height - at.y - offset.y - extent.height / 2,
  ];
  expect(Math.min(...gaps)).toBeCloseTo(EDGE_MARKERS.gap, 8);
}
describe("displayed marker bearing", () => {
  it("reports actual edge contact, using the horizontal edge at an exact corner tie", () => {
    const [corner, nearTop] = layoutTargetMarkers(context, [
      marker("corner", 65, -3405),
      marker("near-top", 70, -3405),
    ]);
    expect(corner!.at).toEqual({ x: 707, y: 13 });
    expect(corner!.edge).toBe("top");
    expect(nearTop!.at.x).toBe(707);
    expect(nearTop!.at.y).toBeGreaterThan(13);
    expect(nearTop!.edge).toBe("right");
  });

  it.each([
    { x: 0, y: 0 },
    { x: 12000, y: -8000 },
  ])("keeps every final cardinal/diagonal centre on the actual ray for player %j", (player) => {
    for (const diameter of [6, 8, 12, 14, 24]) {
      for (const { screen, world } of directions) {
        const extent = { height: diameter, width: diameter };
        const target = marker("target", player.x + world.x * 1000, player.y + world.y * 1000);
        const [result] = layoutTargetMarkers({ ...context, extent: () => extent, player }, [
          target,
        ]);
        bearing(result!.at, screen);
        contact(context.area, extent, result!.at);
      }
    }
  });
  it("retains coincident collinear IDs and stable order without separation or deletion", () => {
    const targets = [marker("b", 4000, -4000), marker("a", 2000, -2000)];
    const results = layoutTargetMarkers(context, targets);
    expect(results.map((p) => p.target.id)).toEqual(["a", "b"]);
    expect(results[0]!.at).toEqual(results[1]!.at);
    expect(results).toEqual(layoutTargetMarkers(context, [...targets].reverse()));
  });
  it("retains full asymmetric native glyph support while keeping its displayed centre on the ray", () => {
    const extent = { height: 24, offset: { x: 0.5, y: 0 }, width: 25 };
    const [result] = layoutTargetMarkers({ ...context, extent: () => extent }, [
      marker("native", 4000, -4000),
    ]);
    expect(result!.at.x + extent.offset.x + extent.width / 2).toBe(719);
    bearing(result!.at, { x: 1, y: 0 });
    contact(context.area, extent, result!.at);
  });
  it.each([1, 8 / 9])(
    "intersects the ray AFTER support-grid alignment at physical scale %s",
    (scale) => {
      const raster = { origin: { x: 45 + 1 / 3, y: 32 }, scale };
      for (const { screen, world } of directions) {
        const [result] = layoutTargetMarkers({ ...context, raster }, [
          marker("ray", world.x * 1000, world.y * 1000),
        ]);
        bearing(result!.at, screen);
      }
    },
  );
  it("moves an edge inward to the device pixel grid, never a whole CSS px", () => {
    // The reported phone: devicePixelRatio 30 / 11 and 1.0333 CSS px per logical px, turned, so
    // the bottom edge's grid counts from the frame's physical right edge (Game Kit frameGridOrigin).
    const dpr = 30 / 11;
    const scale = (744 / 720) * dpr;
    for (const origin of [
      { x: 0, y: 0 },
      { x: 330, y: -1080 + 11 * scale },
    ]) {
      const raster = { origin, scale };
      const [down] = layoutTargetMarkers({ ...context, raster }, [marker("down", 1336, 1336)]);
      const bottom = down!.at.y + size.height / 2;
      const inward = (360 - EDGE_MARKERS.gap - bottom) * scale;
      expect(inward).toBeGreaterThanOrEqual(0);
      expect(inward).toBeLessThan(1);
      expect(
        Math.abs(origin.y + bottom * scale - Math.round(origin.y + bottom * scale)),
      ).toBeLessThan(1e-6);
    }
  });
  it("keeps an edge already on the device pixel grid in place", () => {
    const raster = { origin: { x: 0, y: 0 }, scale: 2 };
    const [down] = layoutTargetMarkers({ ...context, raster }, [marker("down", 1336, 1336)]);
    expect(down!.at.y + size.height / 2).toBe(360 - EDGE_MARKERS.gap);
  });
  it("keeps bearings through resize rather than moving to another clear edge", () => {
    for (const area of [
      { height: 360, width: 720, x: 0, y: 0 },
      { height: 320, width: 667, x: 0, y: 0 },
    ]) {
      for (const { screen, world } of directions) {
        const [result] = layoutTargetMarkers({ ...context, area }, [
          marker("resize", world.x * 1000, world.y * 1000),
        ]);
        bearing(result!.at, screen);
        contact(area, size, result!.at);
      }
    }
  });
});

describe("tracked objective placement", () => {
  const extent = { height: 48, offset: { x: 0, y: -12 }, width: 120 };
  const trackedContext = { ...context, extent: () => extent };
  const track = (target: TargetMarker, onScreen = false) => ({
    ...target,
    onScreen,
    trackedLabel: "Practice Channel",
  });

  it("sits at the edge intersection, with the measured tag included", () => {
    const target = track(marker("tracked", 2000, 2000));
    const ordinary = marker("ordinary", 2000, 2000);
    const [unchanged, result] = layoutTargetMarkers(
      {
        ...trackedContext,
        extent: (entry) => (entry.id === target.id ? extent : size),
      },
      [target, ordinary],
    );
    expect(unchanged!.at).toEqual({ x: 360, y: 347 });
    expect(result!.at).toEqual({ x: 360, y: 347 });
    bearing(result!.at, { x: 0, y: 1 });
  });

  it("keeps the whole marker directly above the projected target, tracked or not", () => {
    const target = track(marker("tracked", 80, 80), true);
    expect(layoutTargetMarkers(trackedContext, [target])[0]!.at).toEqual({ x: 360, y: 244 });
    const ordinary = { ...marker("ordinary", 80, 80), onScreen: true };
    expect(layoutTargetMarkers(context, [ordinary])[0]!.at).toEqual({ x: 360, y: 244 });
  });

  it("keeps all the tracked ink inside the inset near the top corner", () => {
    const target = track(marker("near-corner", -310, 40), true);
    const [result] = layoutTargetMarkers(trackedContext, [target]);
    expect(result!.at).toEqual({ x: 61, y: 37 });
    const [hidden] = layoutTargetMarkers(trackedContext, [{ ...target, identified: false }]);
    expect(hidden!.at).toEqual(
      layoutTargetMarkers(trackedContext, [marker("plain", -310, 40)])[0]!.at,
    );
  });
});

it("clears the visible POI art with the marker's full ink extent and keeps the same edge ray", () => {
  const target = { ...marker("seed-cloud", -20, 40), onScreen: true, symbol: "seedCloud" } as const;
  const style = {
    ...context,
    artTops: new Map([[target.id, 164]]),
    extent: () => ({ height: 32, offset: { x: 0, y: 3 }, width: 24 }),
  };
  const [world] = layoutTargetMarkers(style, [target]);
  expect(world?.at).toEqual({ x: 300, y: 141 });
  expect(world?.edge).toBeUndefined();
  const noRoom = { ...style, artTops: new Map([[target.id, 15]]) };
  expect(layoutTargetMarkers(noRoom, [target])).toEqual([]);
  const edge = { ...target, onScreen: false };
  expect(layoutTargetMarkers(noRoom, [edge])).toEqual(
    layoutTargetMarkers({ ...style, artTops: undefined }, [edge]),
  );
});

it("shifts only actual Use overlap and clears the nearest side without moving the pin down", () => {
  const use = {
    area: context.area,
    callout: { height: 30, width: 26, x: 100, y: 100 },
    extent: size,
  };
  const touching = { x: 88, y: 112 };
  expect(clearWorldMarkerUse(use, touching)).toBe(touching);
  expect(clearWorldMarkerUse(use, { x: 90, y: 112 })).toEqual({ x: 88, y: 112 });
  expect(clearWorldMarkerUse(use, { x: 111, y: 90 })).toEqual({ x: 111, y: 88 });
});

it("clears a distinct callout intersecting the label alone and moves its pin with it", () => {
  const use = {
    area: context.area,
    callout: { height: 20, width: 26, x: 140, y: 100 },
    extent: size,
  };
  const at = { x: 100, y: 142 };
  const label = { height: 20, width: 88, x: 56, y: 100 };
  expect(clearWorldMarkerUse({ ...use, label }, at)).toEqual({ x: 96, y: 142 });
  expect(clearWorldMarkerUse(use, at)).toBe(at);
});
