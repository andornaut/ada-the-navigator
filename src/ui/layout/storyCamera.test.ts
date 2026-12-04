import type { Rect } from "@andornaut/game-kit/runtime/rect";
import { describe, expect, it } from "vitest";

import { type Insets, logicalView, type Size } from "./core/playView.ts";
import {
  STORY_BACKGROUND,
  storyBackgroundScale,
  storyCamera,
  storyPanelLayout,
  type SubjectBand,
} from "./storyPage.ts";

const PHONE = { bottom: 19, left: 43, right: 43, top: 0 };
const NONE = { bottom: 0, left: 0, right: 0, top: 0 };

// The browser checks' viewports in CSS px, as logical views.
const VIEWS: readonly { insets: Insets; name: string; view: Size }[] = [
  { insets: PHONE, name: "844x390, insets", view: logicalView({ height: 390, width: 844 }) },
  { insets: PHONE, name: "720x360, insets", view: logicalView({ height: 360, width: 720 }) },
  { insets: NONE, name: "1280x720", view: logicalView({ height: 720, width: 1280 }) },
  { insets: NONE, name: "1920x1200", view: logicalView({ height: 1200, width: 1920 }) },
  { insets: NONE, name: "1024x768", view: logicalView({ height: 768, width: 1024 }) },
  { insets: NONE, name: "2560x1080", view: logicalView({ height: 1080, width: 2560 }) },
  { insets: NONE, name: "768x1024", view: logicalView({ height: 1024, width: 768 }) },
];

// No panel, the shortest panel (half the view over the bottom inset) and a tall first-launch one.
const strips = (insets: Insets, view: Size): readonly (number | null)[] => [
  null,
  storyPanelLayout(insets, view).bottom - view.height / 2,
  113,
];

// Where the subject's centre lands in the view; one without columns counts the canvas centre.
const landed = (rect: Rect, canvas: Size, subject: SubjectBand) => {
  const scale = rect.width / canvas.width;
  const x =
    subject.left === undefined || subject.right === undefined
      ? canvas.width / 2
      : (subject.left + subject.right) / 2;
  const y = (subject.top + subject.bottom) / 2;
  return { x: rect.x + scale * x, y: rect.y + scale * y };
};

function expectCovers(rect: Rect, view: Size): void {
  expect(rect.x).toBeLessThanOrEqual(0);
  expect(rect.y).toBeLessThanOrEqual(0);
  expect(rect.x + rect.width).toBeGreaterThanOrEqual(view.width - 1e-9);
  expect(rect.y + rect.height).toBeGreaterThanOrEqual(view.height - 1e-9);
}

// On each axis the subject centres on its target, or the canvas is pinned to the view edge on the
// side it would have to cross to centre it.
function expectFramed(
  rect: Rect,
  view: Size,
  canvas: Size,
  subject: SubjectBand,
  stripTop: number | null,
): void {
  const at = landed(rect, canvas, subject);
  const target = { x: view.width / 2, y: (stripTop ?? view.height) / 2 };
  for (const [axis, position, length, size] of [
    ["x", rect.x, rect.width, view.width],
    ["y", rect.y, rect.height, view.height],
  ] as const) {
    if (Math.abs(at[axis] - target[axis]) < 1e-9) {
      continue;
    }
    if (at[axis] < target[axis]) {
      expect(position, axis).toBe(0);
    } else {
      expect(position + length, axis).toBeCloseTo(size, 9);
    }
  }
}

describe("story camera", () => {
  it.each(VIEWS)("cover-scales the canvas and never shows past it at $name", ({ insets, view }) => {
    for (const canvas of [STORY_BACKGROUND, { height: 540, width: 1440 }]) {
      const scale = Math.max(1, view.width / canvas.width, view.height / canvas.height);
      expect(storyBackgroundScale(view, canvas)).toBe(scale);
      for (const stripTop of strips(insets, view)) {
        for (const subject of [
          null,
          { bottom: 300, top: 255 },
          { bottom: 60, left: 0, right: 40, top: 0 },
          { bottom: 540, left: canvas.width - 40, right: canvas.width, top: 500 },
        ]) {
          const rect = storyCamera(view, stripTop, { canvas, subject });
          expect(rect.width).toBeCloseTo(canvas.width * scale, 9);
          expect(rect.height).toBeCloseTo(canvas.height * scale, 9);
          expectCovers(rect, view);
          if (subject) {
            expectFramed(rect, view, canvas, subject, stripTop);
          }
        }
      }
    }
  });

  it.each(VIEWS)(
    "centres a subject box in the strip above the panel, or in the view without one, at $name",
    ({ insets, view }) => {
      const canvas = STORY_BACKGROUND;
      const scale = storyBackgroundScale(view);
      const subject = { bottom: 300, left: 440, right: 520, top: 240 };
      for (const stripTop of strips(insets, view)) {
        const rect = storyCamera(view, stripTop, { canvas, subject });
        const at = landed(rect, canvas, subject);
        expect(at.x).toBeCloseTo(view.width / 2, 9);
        // A short strip on a short view asks for more rise than the canvas has below the band.
        const rise = (stripTop ?? view.height) / 2 - scale * 270;
        if (rise >= view.height - 540 * scale) {
          expect(at.y).toBeCloseTo((stripTop ?? view.height) / 2, 9);
        } else {
          expect(rect.y + rect.height).toBeCloseTo(view.height, 9);
        }
      }
    },
  );

  it("pins a subject past the overhang to the canvas edge on the phone", () => {
    const view = logicalView({ height: 390, width: 844 });
    const canvas = STORY_BACKGROUND;
    const camera = (stripTop: number | null, subject: SubjectBand) =>
      storyCamera(view, stripTop, { canvas, subject });
    // The canvas overhangs the 779-wide view by 90.5 a side and the 360-high view by 90.
    expect(camera(null, { bottom: 40, left: 0, right: 40, top: 0 })).toEqual({
      height: 540,
      width: 960,
      x: 0,
      y: 0,
    });
    expect(camera(null, { bottom: 540, left: 920, right: 960, top: 500 })).toMatchObject({
      x: view.width - 960,
      y: -180,
    });
    // Off-centre but within the overhang: the subject centres.
    expect(camera(null, { bottom: 290, left: 500, right: 600, top: 250 }).x).toBeCloseTo(
      view.width / 2 - 550,
      9,
    );
    // A short strip lifts the canvas only until its bottom edge meets the view's.
    expect(camera(113, { bottom: 285, top: 199 }).y).toBe(-180);
  });

  it("centres the canvas across for a subject without columns, and both ways without one", () => {
    const view = logicalView({ height: 390, width: 844 });
    const house = { height: 540, width: 1440 };
    expect(storyCamera(view, 229, { canvas: house, subject: { bottom: 285, top: 220 } })).toEqual({
      height: 540,
      width: 1440,
      x: (view.width - 1440) / 2,
      y: 229 / 2 - 252.5,
    });
    expect(storyCamera(view, 229, { canvas: house, subject: null })).toEqual({
      height: 540,
      width: 1440,
      x: (view.width - 1440) / 2,
      y: -90,
    });
    // One column alone is no box across.
    expect(
      storyCamera(view, null, { canvas: house, subject: { bottom: 285, left: 100, top: 220 } }).x,
    ).toBe((view.width - 1440) / 2);
  });

  describe("the house cutaway on its 1440 canvas", () => {
    const house = { height: 540, width: 1440 };
    // Art's three room boxes (art/storybook.md), each within a 779-wide crop.
    const rooms = {
      adaRoom: { bottom: 165, left: 528, right: 912, top: 75 },
      frontHall: { bottom: 267, left: 111, right: 681, top: 177 },
      kitchen: { bottom: 267, left: 693, right: 1383, top: 177 },
    } as const;

    it.each(VIEWS.filter(({ name }) => name !== "2560x1080"))(
      "centres each room in its crop at $name, with and without a panel",
      ({ insets, view }) => {
        const scale = storyBackgroundScale(view, house);
        for (const [room, subject] of Object.entries(rooms)) {
          for (const stripTop of strips(insets, view)) {
            const rect = storyCamera(view, stripTop, { canvas: house, subject });
            expectCovers(rect, view);
            const at = landed(rect, house, subject);
            expect(at.x, room).toBeCloseTo(view.width / 2, 9);
            // The whole room shows across wherever it fits the view.
            if (scale * (subject.right - subject.left) <= view.width) {
              expect(rect.x + scale * subject.left, room).toBeGreaterThanOrEqual(0);
              expect(rect.x + scale * subject.right, room).toBeLessThanOrEqual(view.width);
            }
            expectFramed(rect, view, house, subject, stripTop);
          }
        }
      },
    );

    it("keeps the three crops distinct on the phone, one room each", () => {
      const view = logicalView({ height: 390, width: 844 });
      const left = (subject: SubjectBand) => storyCamera(view, 221, { canvas: house, subject }).x;
      // About 330 of overhang a side: each room's crop starts about 330 further along the house.
      expect(left(rooms.frontHall)).toBeCloseTo(view.width / 2 - 396, 9);
      expect(left(rooms.adaRoom)).toBeCloseTo(view.width / 2 - 720, 9);
      expect(left(rooms.kitchen)).toBeCloseTo(view.width / 2 - 1038, 9);
      expect(left(rooms.kitchen)).toBeGreaterThanOrEqual(view.width - 1440);
    });

    it("pins the end rooms to the house's edges on a 21:9 desktop", () => {
      const view = logicalView({ height: 1080, width: 2560 });
      expect(storyCamera(view, null, { canvas: house, subject: rooms.frontHall }).x).toBe(0);
      expect(storyCamera(view, null, { canvas: house, subject: rooms.kitchen }).x).toBe(
        view.width - 1440,
      );
      expect(
        landed(
          storyCamera(view, null, { canvas: house, subject: rooms.adaRoom }),
          house,
          rooms.adaRoom,
        ).x,
      ).toBeCloseTo(view.width / 2, 9);
    });
  });
});
