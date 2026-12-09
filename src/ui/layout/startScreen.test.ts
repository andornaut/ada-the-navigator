import type { Rect } from "@andornaut/game-kit/runtime/rect";
import {
  hudRect,
  logicalView,
  NO_INSETS,
  playView,
  safeRect,
} from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../../data/screen.ts";
import { NOTCH, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { HUD_AREA, hudButtonTarget, PLAY_AREA, SAFE_MARGIN } from "./core/playView.ts";
import { startScreenRects } from "./startScreen.ts";

// Art's table (art/layout.md "Start screen"), as left to right and top to bottom.
const span = ({ height, width, x, y }: Rect) =>
  [x, x + width, y, y + height].map((value) => Math.round(value * 100) / 100);

describe("start screen layout", () => {
  it("places every part relative to the centred play view on a wide phone", () => {
    const css = { height: 390, width: 844 };
    const x0 = 29;
    const view = logicalView(SCREEN, css);
    expect(playView(PLAY_AREA, NO_INSETS, view).x).toBe(x0);
    const rects = startScreenRects(view);
    expect(span(rects.ship)).toEqual([220 + x0, 500 + x0, 40, 320]);
    expect(span(rects.wordmark)).toEqual([225 + x0, 495 + x0, 16, 118]);
    expect(span(rects.actions.start)).toEqual([264 + x0, 456 + x0, 264, 312]);
    expect(span(rects.actions.restart)).toEqual([160 + x0, 352 + x0, 264, 312]);
    expect(span(rects.actions.continue)).toEqual([368 + x0, 560 + x0, 264, 312]);
    expect([rects.note.centre, rects.note.y, rects.note.y + rects.note.height]).toEqual([
      360 + x0,
      320,
      340,
    ]);
  });

  // The notched phone's HUD rect ends at 726, 25 inside the play edge at 751.
  it.each([
    [NOTCH_VIEW.name, NOTCH_VIEW.viewport, NOTCH.insets, [628.5, 676.5], [685.5, 733.5]],
  ] as const)(
    "at %s keeps Achievements and Settings on the HUD row, clear of the wordmark and the note",
    (_, css, insets, achievements, settings) => {
      const view = logicalView(SCREEN, css);
      const hud = hudRect(HUD_AREA, insets, view);
      const disc = (index: number) => {
        const target = hudButtonTarget(index);
        return [hud.x + hud.width + target.x, hud.x + hud.width + target.x + target.width].map(
          (value) => Math.round(value * 100) / 100,
        );
      };
      expect(disc(1)).toEqual(achievements);
      expect(disc(0)).toEqual(settings);
      const rects = startScreenRects(view);
      // Insets never move the start screen's parts: the wordmark stays left of Achievements.
      expect(rects.wordmark.x + rects.wordmark.width).toBeLessThan(achievements[0]);
      // The note's line box ends inside the available rect, a bottom inset included.
      const available = safeRect(insets, SAFE_MARGIN.page, view);
      expect(rects.note.y + rects.note.height).toBeLessThanOrEqual(available.y + available.height);
      // Restart, the leftmost action, keeps clear of a left inset.
      expect(rects.actions.restart.x).toBeGreaterThan(Math.max(insets.left, SAFE_MARGIN.page));
    },
  );

  it("keeps the wordmark, ship frame and action row inside the game area", () => {
    for (const css of [
      { height: 360, width: 720 },
      { height: 390, width: 844 },
      { height: 720, width: 1280 },
    ]) {
      const view = logicalView(SCREEN, css);
      const area = playView(PLAY_AREA, NO_INSETS, view);
      const rects = startScreenRects(view);
      for (const rect of [rects.wordmark, rects.ship, ...Object.values(rects.actions)]) {
        expect(rect.x).toBeGreaterThanOrEqual(area.x);
        expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.width);
        expect(rect.y).toBeGreaterThanOrEqual(area.y);
        expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.height);
      }
    }
  });
});
