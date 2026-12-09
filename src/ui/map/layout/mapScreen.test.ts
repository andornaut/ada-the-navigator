import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { HIT_RULE, hitAround, pressedArea } from "@andornaut/game-kit/runtime/ui/hitAreas";
import {
  logicalView,
  NO_INSETS,
  safeInsets,
  safeRect,
  viewScale,
} from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../../../data/screen.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../../../model/world/index.ts";
import { NOTCH, NOTCH_VIEW } from "../../../testing/deviceViews.ts";
import { CARD_CLOSE } from "../../layout/core/cardFrame.ts";
import { SPACING } from "../../layout/core/tokens.ts";
import {
  chipRect,
  clampView,
  fitRegion,
  innerRegion,
  keepClear,
  MAP_SCREEN,
  MAP_SYMBOL,
  MAP_TOOLS,
  mapCloseRect,
  mapGalaxiesRect,
  mapHeaderCap,
  mapHeaderLeft,
  mapHeaderWidth,
  mapHeaderWidthForView,
  mapImage,
  mapQuestsRect,
  mapSurveyEllipse,
  type MapView,
  mapWorldDiamond,
  openingView,
  panelMaxWidth,
  panView,
  type Point,
  readingOrder,
  recentreView,
  scaleLimits,
  toolColumnLeft,
  toScreen,
  zoomView,
} from "./mapScreen.ts";

const BASE = { height: 360, width: 720 };
const SIDE = CURRENT_FLIGHT_TOPOLOGY.side;
const regionsAt = (css: { height: number; width: number }, cssInsets = NO_INSETS) => {
  const view = logicalView(SCREEN, css);
  const insets = safeInsets(viewScale(SCREEN, css), cssInsets);
  const fit = fitRegion(insets, view);
  return { field: { ...view, x: 0, y: 0 }, fit, inner: innerRegion(fit) };
};
const round = (value: number, digits: number) => Number(value.toFixed(digits));

function surveyDistances(field: Rect, inner: Rect, view: MapView) {
  const { rx, ry, x, y } = mapSurveyEllipse(inner, view);
  const right = field.x + field.width;
  const bottom = field.y + field.height;
  const dx = Math.max(field.x - x, 0, x - right);
  const dy = Math.max(field.y - y, 0, y - bottom);
  return {
    farthest: Math.hypot(
      Math.max(x - field.x, right - x) / rx,
      Math.max(y - field.y, bottom - y) / ry,
    ),
    nearest: Math.hypot(dx / rx, dy / ry),
  };
}

function expectSurveyArc(field: Rect, inner: Rect, view: MapView) {
  const { farthest, nearest } = surveyDistances(field, inner, view);
  expect(nearest).toBeLessThan(1);
  expect(farthest).toBeGreaterThan(1);
}

describe("map projection and fit", () => {
  it("fits the map regions and applies the shifted zoom range", () => {
    const base = regionsAt(BASE);
    expect([base.fit.width, base.fit.height]).toEqual([688, 200]);
    expect([base.inner.width, base.inner.height]).toEqual([644, 156]);
    const limits = scaleLimits(base.inner, base.field, SIDE);
    expect(round(limits.max, 5)).toBe(0.02104);
    expect(round(limits.min, 5)).toBe(0.003);
    expect(round(Math.log(limits.max / limits.min) / Math.log(MAP_SCREEN.zoomStep), 2)).toBe(4.8);
    const wide = regionsAt({ height: 720, width: 1280 });
    expect([wide.fit.width, round(wide.fit.height, 2)]).toEqual([688, 245]);
    expect(round(scaleLimits(wide.inner, wide.field, SIDE).max, 5)).toBe(0.02385);
  });

  it("anchors Quests, Galaxies and the sole primary Close at the bottom right", () => {
    expect(mapQuestsRect(NO_INSETS, BASE)).toEqual({ height: 48, width: 98, x: 378, y: 296 });
    expect(mapGalaxiesRect(NO_INSETS, BASE)).toEqual({ height: 48, width: 98, x: 492, y: 296 });
    expect(mapCloseRect(NO_INSETS, BASE)).toEqual({ height: 48, width: 98, x: 606, y: 296 });
    // On the notched phone: the safe page's right edge at 727.16 and its bottom at 341.19.
    expect(mapCloseRect(NOTCH.insets, NOTCH.view)).toEqual({
      height: 48,
      width: 98,
      x: expect.closeTo(629.16, 2),
      y: expect.closeTo(293.19, 2),
    });
    expect(MAP_TOOLS.map(({ id }) => id)).toEqual(["zoomOut", "zoomIn", "recentre"]);
    expect(toolColumnLeft(NO_INSETS, BASE)).toBe(542 - CARD_CLOSE.hit.width);
  });

  it("keeps both divider gutters at the phone header's tool-column limit", () => {
    const { insets, view } = NOTCH;
    const cap = mapHeaderCap(insets, view);
    expect(mapHeaderLeft(insets, view) + cap + SPACING.gap).toBeCloseTo(
      toolColumnLeft(insets, view),
      9,
    );
    // The header is whole px wide: the widest that fits is the cap's whole part.
    const widest = Math.floor(cap);
    const name = widest - (44 + 107 + 2 + 4 * 12 + 2 * 8);
    expect(mapHeaderWidth(name, 44)).toBe(widest);
    expect(mapHeaderWidthForView(insets, view, mapHeaderWidth(name, 44))).toBe(widest);
  });

  it("reserves destination details left of footer actions at every supported inset", () => {
    expect(panelMaxWidth(NO_INSETS, BASE)).toBe(354);
    for (const [css, cssInsets] of [
      [NOTCH_VIEW.viewport, NOTCH_VIEW.cssInsets],
      [{ height: 720, width: 1280 }, NO_INSETS],
    ] as const) {
      const view = logicalView(SCREEN, css);
      const insets = safeInsets(viewScale(SCREEN, css), cssInsets);
      const page = safeRect(insets, SPACING.pageInset, view);
      expect(page.x + panelMaxWidth(insets, view) + SPACING.gap).toBeCloseTo(
        mapQuestsRect(insets, view).x,
        9,
      );
    }
  });

  it("opens on Ada and the places, clamped to the outward zoom range", () => {
    const { field, inner } = regionsAt(BASE);
    const { max, min } = scaleLimits(inner, field, SIDE);
    const close = openingView(inner, field, SIDE, [{ x: 500, y: 0 }], { x: 0, y: 0 });
    expect(close.scale).toBe(max);
    // A spread galaxy fits between the limits.
    const spread = [
      { x: 12000, y: -12000 },
      { x: -12000, y: 12000 },
    ];
    const fitted = openingView(inner, field, SIDE, spread, { x: 0, y: 0 });
    expect(fitted.scale).toBeGreaterThan(min);
    expect(fitted.scale).toBeLessThan(max);
    for (const place of spread) {
      const at = toScreen(inner, fitted, place);
      expect(at.x).toBeGreaterThanOrEqual(inner.x - 1e-6);
      expect(at.x).toBeLessThanOrEqual(inner.x + inner.width + 1e-6);
    }
    // Fitting a far station uses the far limit and keeps Ada in view.
    const far = openingView(inner, field, SIDE, [{ x: 85_000, y: 85_000 }], { x: 0, y: 0 });
    expect(far.scale).toBe(min);
    const ada = toScreen(inner, far, { x: 0, y: 0 });
    expect(ada.x).toBeGreaterThanOrEqual(inner.x - 1e-6);
    expect(ada.x).toBeLessThanOrEqual(inner.x + inner.width + 1e-6);
    expect(ada.y).toBeGreaterThanOrEqual(inner.y - 1e-6);
    expect(ada.y).toBeLessThanOrEqual(inner.y + inner.height + 1e-6);
  });

  it("zooms by one step about an anchor and refuses at each limit", () => {
    const { field, inner } = regionsAt(BASE);
    const { max, min } = scaleLimits(inner, field, SIDE);
    const centre = { x: inner.x + inner.width / 2, y: inner.y + inner.height / 2 };
    const start = { centre: { x: 0, y: 0 }, scale: min, worldSide: SIDE };
    expect(zoomView(inner, field, 1 / MAP_SCREEN.zoomStep, centre, start).refused).toBe(true);
    const step = zoomView(inner, field, MAP_SCREEN.zoomStep, centre, start);
    expect(step.refused).toBe(false);
    expect(step.view.scale).toBeCloseTo(min * 1.5);
    let view = step.view;
    for (let index = 0; index < 10; index++) {
      view = zoomView(inner, field, MAP_SCREEN.zoomStep, centre, view).view;
    }
    expect(view.scale).toBeCloseTo(max);
    expect(zoomView(inner, field, MAP_SCREEN.zoomStep, centre, view).refused).toBe(true);
    // The anchor's world point stays under it.
    const anchor = { x: inner.x + 30, y: inner.y + 40 };
    const before = { centre: { x: 1000, y: 500 }, scale: max / 2, worldSide: SIDE };
    const after = zoomView(inner, field, 1.5, anchor, before).view;
    const world = (view: typeof before) => ({
      x: view.centre.x + (anchor.x - centre.x) / view.scale,
      y: view.centre.y + (anchor.y - centre.y) / view.scale,
    });
    expect(world(after).x).toBeCloseTo(world(before).x);
    expect(world(after).y).toBeCloseTo(world(before).y);
  });
});

describe("close places", () => {
  it("give every chip a 48 press area where the nearest centre wins", () => {
    const art = chipRect({ x: 100, y: 100 });
    expect(hitAround(HIT_RULE, art).width).toBe(MAP_SYMBOL.hit);
    const areas = [
      { art: chipRect({ x: 100, y: 100 }), key: "a" },
      { art: chipRect({ x: 112, y: 100 }), key: "b" },
    ].map(({ art: rect, key }) => ({ art: rect, hit: hitAround(HIT_RULE, rect), key }));
    expect(pressedArea(areas, { x: 101, y: 100 })).toBe("a");
    expect(pressedArea(areas, { x: 111, y: 100 })).toBe("b");
  });

  it("keeps 1020-apart places selectable at the closest zoom", () => {
    const { field, inner } = regionsAt(NOTCH_VIEW.viewport, NOTCH_VIEW.cssInsets);
    const { max } = scaleLimits(inner, field, SIDE);
    const fullPageLimit = Math.min(
      inner.width / MAP_SCREEN.minBox.width,
      inner.zoomHeight! / MAP_SCREEN.minBox.height,
    );
    expect(max).toBeCloseTo(fullPageLimit / MAP_SCREEN.zoomStep ** 2, 9);
    const anchor = { x: inner.x + inner.width / 2, y: inner.y + inner.height / 2 };
    const view = { centre: { x: 0, y: 0 }, scale: max, worldSide: SIDE };
    expect(zoomView(inner, field, MAP_SCREEN.zoomStep, anchor, view).refused).toBe(true);
    for (let degrees = 0; degrees < 360; degrees += 5) {
      const angle = (degrees * Math.PI) / 180;
      const a = toScreen(inner, view, { x: 0, y: 0 });
      const b = toScreen(inner, view, { x: Math.cos(angle) * 1020, y: Math.sin(angle) * 1020 });
      const areas = [a, b].map((point, key) => {
        const art = chipRect(point);
        return { art, hit: hitAround(HIT_RULE, art), key };
      });
      expect(pressedArea(areas, a), String(degrees)).toBe(0);
      expect(pressedArea(areas, b), String(degrees)).toBe(1);
    }
  });

  it("pans a selected chip clear of the panel at once, and orders places for reading", () => {
    const { field, fit, inner } = regionsAt(BASE);
    const { max } = scaleLimits(inner, field, SIDE);
    const view = { centre: { x: 0, y: 0 }, scale: max, worldSide: SIDE };
    const panelTop = 250;
    const low = { x: 4300, y: 4300 };
    const cleared = keepClear(fit, inner, field, panelTop, low, view);
    const at = toScreen(inner, cleared, low);
    expect(at.y + MAP_SYMBOL.ring.reserve).toBeLessThanOrEqual(panelTop - 8 + 1e-6);
    expect(keepClear(fit, inner, field, null, { x: 0, y: 0 }, view)).toEqual(view);
    expect(
      readingOrder([
        { x: 5, y: 2 },
        { x: 1, y: 2 },
        { x: 9, y: 1 },
      ]),
    ).toEqual([
      { x: 9, y: 1 },
      { x: 1, y: 2 },
      { x: 5, y: 2 },
    ]);
  });
});

describe("the square bound", () => {
  const { field, fit, inner } = regionsAt(BASE);
  const wide = regionsAt({ height: 720, width: 1280 });

  it("projects all four unwrapped tips as the map pans, zooms, and refits", () => {
    const worldSide = 240_000;
    const region = { height: 240, width: 640, x: 78, y: 65 };
    const view = { centre: { x: 60_000, y: -30_000 }, scale: 0.002, worldSide };
    expect(mapWorldDiamond(region, view)).toEqual([
      { x: 278, y: 5 },
      { x: 758, y: 245 },
      { x: 278, y: 485 },
      { x: -202, y: 245 },
    ]);
    expect(
      mapWorldDiamond(
        { height: 300, width: 800, x: 78, y: 65 },
        { ...view, centre: { x: 0, y: 30_000 }, scale: 0.004 },
      ),
    ).toEqual([
      { x: 478, y: -385 },
      { x: 1438, y: 95 },
      { x: 478, y: 575 },
      { x: -482, y: 95 },
    ]);
  });

  const tolerance = 1e-3;
  /** The view's projected extent across the whole field. */
  const extent = (frame: { field: Rect; inner: Rect }, view: MapView) => {
    const mid = {
      x: frame.inner.x + frame.inner.width / 2,
      y: frame.inner.y + frame.inner.height / 2,
    };
    return {
      bottom: view.centre.y + (frame.field.y + frame.field.height - mid.y) / view.scale,
      left: view.centre.x + (frame.field.x - mid.x) / view.scale,
      right: view.centre.x + (frame.field.x + frame.field.width - mid.x) / view.scale,
      top: view.centre.y + (frame.field.y - mid.y) / view.scale,
    };
  };
  /** The view's edge inside the square's projected extent, and its centre inside the diamond. */
  const expectInside = (frame: { field: Rect; inner: Rect }, view: MapView) => {
    const side = view.worldSide;
    const at = extent(frame, view);
    for (const [low, high, half] of [
      [at.left, at.right, side],
      [at.top, at.bottom, side / 2],
    ] as const) {
      if (high - low > 2 * half) {
        expect((low + high) / 2).toBeCloseTo(0, 3);
      } else {
        expect(low).toBeGreaterThanOrEqual(-half - tolerance);
        expect(high).toBeLessThanOrEqual(half + tolerance);
      }
    }
    expect(Math.abs(view.centre.x) / 2 + Math.abs(view.centre.y)).toBeLessThanOrEqual(
      side / 2 + tolerance,
    );
  };
  /** Every zoom step from minScale to maxScale, and maxScale. */
  const zoomLevels = (frame: { field: Rect; inner: Rect }, side = SIDE) => {
    const { max, min } = scaleLimits(frame.inner, frame.field, side);
    const levels: number[] = [];
    for (let scale = min; scale < max; scale *= MAP_SCREEN.zoomStep) {
      levels.push(scale);
    }
    return [...levels, max];
  };
  // A view movement: the map follows the pointer, so the drag runs the other way.
  const directions = {
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    up: { x: 0, y: -1 },
    upLeft: { x: -2, y: -1 },
  } as const;
  const hard = (direction: Point) => ({ x: -direction.x * 1e7, y: -direction.y * 1e7 });

  it("draws every position at its canonical point in the square", () => {
    const view = { centre: { x: 0, y: 0 }, scale: 0.01, worldSide: SIDE };
    const across = { x: SIDE / 2 + 100, y: -SIDE / 2 - 40 };
    expect(mapImage(view, across)).toEqual({ x: -SIDE / 2 + 100, y: SIDE / 2 - 40 });
    expect(toScreen(inner, view, across)).toEqual(
      toScreen(inner, view, { x: -SIDE / 2 + 100, y: SIDE / 2 - 40 }),
    );
  });

  it.each(Object.entries(directions))(
    "stops a hard pan %s at the survey oval or the square",
    (name, direction) => {
      for (const frame of [{ field, inner }, wide]) {
        const { min } = scaleLimits(frame.inner, frame.field, SIDE);
        for (const scale of zoomLevels(frame)) {
          const start = { centre: { x: 0, y: 0 }, scale, worldSide: SIDE };
          const panned = panView(frame.inner, frame.field, hard(direction), start);
          expectInside(frame, panned);
          expect(panned.scale).toBe(scale);
          // Panning on in the same direction moves it no further.
          const further = panView(frame.inner, frame.field, hard(direction), panned);
          if (scale === min) {
            expectInside(frame, further);
            expectSurveyArc(frame.field, frame.inner, panned);
            expectSurveyArc(frame.field, frame.inner, further);
            expect(clampView(frame.inner, frame.field, panned)).toEqual(panned);
            continue;
          }
          expect(further.centre.x).toBeCloseTo(panned.centre.x, 3);
          expect(further.centre.y).toBeCloseTo(panned.centre.y, 3);
          const at = extent(frame, panned);
          // Straight pans stop with the view's edge on the diamond's tip.
          if (name === "right") {
            expect(at.right).toBeCloseTo(Math.max(SIDE, (at.right - at.left) / 2), 3);
          }
          if (name === "left") {
            expect(at.left).toBeCloseTo(-Math.max(SIDE, (at.right - at.left) / 2), 3);
          }
          if (name === "up") {
            expect(at.top).toBeCloseTo(-Math.max(SIDE / 2, (at.bottom - at.top) / 2), 3);
          }
          if (name === "down") {
            expect(at.bottom).toBeCloseTo(Math.max(SIDE / 2, (at.bottom - at.top) / 2), 3);
          }
          // Diagonal pans stop with the centre on the seam or the edge on the extent.
          if (direction.x !== 0 && direction.y !== 0) {
            const onSeam =
              Math.abs(Math.abs(panned.centre.x) / 2 + Math.abs(panned.centre.y) - SIDE / 2) < 1;
            const onExtent =
              Math.abs(
                Math.abs(direction.x > 0 ? at.right : at.left) -
                  Math.max(SIDE, (at.right - at.left) / 2),
              ) < 1 ||
              Math.abs(
                Math.abs(direction.y > 0 ? at.bottom : at.top) -
                  Math.max(SIDE / 2, (at.bottom - at.top) / 2),
              ) < 1;
            expect(onSeam || onExtent, `${name} at ${scale}`).toBe(true);
          }
        }
      }
    },
  );

  it("pulls back a diagonal view whose ellipse box overlaps but whose actual oval misses", () => {
    // This extent leaves the survey oval as the tighter bound for the diagonal request.
    const worldSide = 2_000_000;
    const { min } = scaleLimits(inner, field, worldSide);
    const start = { centre: { x: 0, y: 0 }, scale: min, worldSide };
    const { rx, ry, x, y } = mapSurveyEllipse(inner, start);
    const requested = {
      ...start,
      centre: { x: (x + rx * 0.8) / min, y: (y + ry * 0.8) / min },
    };
    expect(surveyDistances(field, inner, requested).nearest).toBeCloseTo(Math.hypot(0.8, 0.8));
    const view = clampView(inner, field, requested);
    expectInside({ field, inner }, view);
    expectSurveyArc(field, inner, view);
    const inset = {
      height: field.height - 2,
      width: field.width - 2,
      x: field.x + 1,
      y: field.y + 1,
    };
    expect(surveyDistances(inset, inner, view).nearest).toBeCloseTo(1, 6);
    expect(clampView(inner, field, start)).toEqual(start);
  });

  it("clamps recentre, keep clear and a direct clamp to the square", () => {
    const view = { centre: { x: 0, y: 0 }, scale: 0.02, worldSide: SIDE };
    const corner = { x: SIDE / 2 - 1, y: SIDE / 2 - 1 };
    expectInside({ field, inner }, recentreView(inner, field, corner, view));
    expectInside({ field, inner }, keepClear(fit, inner, field, 250, corner, view));
    expectInside(
      { field, inner },
      clampView(inner, field, { ...view, centre: { x: 1e9, y: -1e9 } }),
    );
    const { min } = scaleLimits(inner, field, SIDE);
    const atMin = { ...view, scale: min };
    for (const clamped of [
      recentreView(inner, field, corner, atMin),
      keepClear(fit, inner, field, 250, corner, atMin),
      clampView(inner, field, { ...view, centre: { x: 1e9, y: -1e9 }, scale: 0 }),
    ]) {
      expect(clamped.scale).toBe(min);
      expectInside({ field, inner }, clamped);
      expectSurveyArc(field, inner, clamped);
    }
  });

  it("keeps Ada and every place reachable at closer scales, the square's corners included", () => {
    const half = SIDE / 2 - 1;
    const points = [
      { x: 0, y: 0 },
      { x: half, y: half },
      { x: -half, y: -half },
      { x: half, y: -half },
      { x: -half, y: half },
      { x: half, y: 0 },
      { x: 0, y: -half },
      { x: 60_000, y: -110_000 },
    ];
    for (const frame of [{ field, inner }, wide]) {
      for (const scale of zoomLevels(frame).slice(1)) {
        for (const point of points) {
          const view = { centre: { x: 0, y: 0 }, scale, worldSide: SIDE };
          const centred = recentreView(frame.inner, frame.field, point, view);
          expectInside(frame, centred);
          const at = toScreen(frame.inner, centred, point);
          const label = `${point.x},${point.y} at ${scale}`;
          expect(at.x, label).toBeGreaterThanOrEqual(frame.field.x - tolerance);
          expect(at.x, label).toBeLessThanOrEqual(frame.field.x + frame.field.width + tolerance);
          expect(at.y, label).toBeGreaterThanOrEqual(frame.field.y - tolerance);
          expect(at.y, label).toBeLessThanOrEqual(frame.field.y + frame.field.height + tolerance);
        }
      }
    }
  });

  it("keeps the closest scale when the world is too small for a wider view", () => {
    const side = 20_000;
    for (const frame of [{ field, inner }, wide]) {
      const { max, min } = scaleLimits(frame.inner, frame.field, side);
      expect(min).toBe(max);
      const clamped = clampView(frame.inner, frame.field, {
        centre: { x: 0, y: 0 },
        scale: 0,
        worldSide: side,
      });
      expect(clamped.scale).toBe(max);
    }
  });

  it("keeps Ada on screen when the opening fits places across the seam", () => {
    const half = SIDE / 2;
    const steps = 24;
    const wrap = (point: Point) => mapImage({ worldSide: SIDE }, point);
    const failures: string[] = [];
    let outsideInner = 0;
    // Ada at each depth inside each of the square's four edges, swept along it; the ends of each
    // sweep are the corner, which projects to the diamond's tips.
    const positions: { readonly ada: Point; readonly depth: number; readonly out: Point }[] = [];
    for (const depth of [1, 300, 3000]) {
      for (let step = 0; step <= steps; step++) {
        const along = -half + depth + ((SIDE - 2 * depth) * step) / steps;
        positions.push(
          { ada: { x: half - depth, y: along }, depth, out: { x: 1, y: 0 } },
          { ada: { x: -half + depth, y: along }, depth, out: { x: -1, y: 0 } },
          { ada: { x: along, y: half - depth }, depth, out: { x: 0, y: 1 } },
          { ada: { x: along, y: -half + depth }, depth, out: { x: 0, y: -1 } },
        );
      }
    }
    for (const frame of [{ field, fit, inner }, wide]) {
      const { min } = scaleLimits(frame.inner, frame.field, SIDE);
      for (const { ada, depth, out } of positions) {
        // Places 1500 past the nearest seam and past both nearest seams, which draw at the
        // square's far edges, and one beside Ada.
        const jump = depth + 1500;
        const across = wrap({ x: ada.x + out.x * jump, y: ada.y + out.y * jump });
        const past = (value: number) => Math.sign(value) * (half - Math.abs(value) + 1500);
        const corner = wrap({ x: ada.x + past(ada.x), y: ada.y + past(ada.y) });
        const beside = { x: ada.x - out.x * 400, y: ada.y - out.y * 400 };
        for (const [kind, places] of [
          ["across", [across, corner]],
          ["beside", [beside]],
          ["alone", []],
        ] as const) {
          const view = openingView(frame.inner, frame.field, SIDE, places, ada);
          expectInside(frame, view);
          const at = toScreen(frame.inner, view, ada);
          const shown =
            at.x >= frame.field.x - tolerance &&
            at.x <= frame.field.x + frame.field.width + tolerance &&
            at.y >= frame.field.y - tolerance &&
            at.y <= frame.field.y + frame.field.height + tolerance;
          if (view.scale === min) {
            expectSurveyArc(frame.field, frame.inner, view);
          } else if (!shown) {
            failures.push(`${frame.field.width}x${frame.field.height} ${kind} ${ada.x},${ada.y}`);
          }
          const inInner =
            at.x >= frame.inner.x - tolerance &&
            at.x <= frame.inner.x + frame.inner.width + tolerance &&
            at.y >= frame.inner.y - tolerance &&
            at.y <= frame.inner.y + frame.inner.height + tolerance;
          outsideInner += inInner ? 0 : 1;
          if (kind === "across") {
            expect(view.scale).toBeGreaterThanOrEqual(min);
            expect(shown).toBe(true);
          }
        }
      }
    }
    expect(failures).toEqual([]);
    // Near a tip the clamp can move Ada out of the inner region.
    expect(outsideInner).toBeGreaterThan(0);
  });
});
