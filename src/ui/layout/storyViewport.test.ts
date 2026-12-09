import { logicalView, NO_INSETS, playView } from "@andornaut/game-kit/runtime/view/playView";
import { expect, it } from "vitest";

import { SCREEN } from "../../data/screen.ts";
import { PLAY_AREA } from "./core/playView.ts";
import { storyBackdropRect } from "./storyPage.ts";

it.each([
  { height: 575, width: 1280 },
  { height: 844, width: 390 },
  { height: 396, width: 744 },
])("covers the whole view, art window included, with the existing galaxy backdrop at%o", (css) => {
  const view = logicalView(SCREEN, css),
    area = playView(PLAY_AREA, NO_INSETS, view),
    rect = storyBackdropRect(view, { height: 540, width: 960 });
  expect(rect.width / rect.height).toBeCloseTo(960 / 540, 9);
  expect(rect.x + area.x).toBeLessThanOrEqual(0);
  expect(rect.x + area.x + rect.width).toBeGreaterThanOrEqual(view.width);
  // In game-area px, so the full view runs from -area.y to view.height - area.y.
  expect(rect.y + area.y).toBeLessThanOrEqual(0);
  expect(rect.y + area.y + rect.height).toBeGreaterThanOrEqual(view.height);
  expect(rect.x + rect.width / 2).toBe(360);
  expect(rect.y + rect.height / 2).toBe(180);
});

it("covers the whole view in world px with a zoomed camera", () => {
  const zoom = 0.35;
  for (const css of [
    { height: 390, width: 844 },
    { height: 1080, width: 1920 },
  ]) {
    const view = logicalView(SCREEN, css);
    const area = playView(PLAY_AREA, NO_INSETS, view);
    const image = { height: 360, width: 720 };
    const rect = storyBackdropRect(view, image, zoom);
    // Back on screen, about the game area's centre, the rect covers the view.
    const screen = (x: number, centre: number) => centre + (x - centre) * zoom;
    expect(screen(rect.x, 360) + area.x).toBeLessThanOrEqual(1e-9);
    expect(screen(rect.x + rect.width, 360) + area.x).toBeGreaterThanOrEqual(view.width - 1e-9);
    expect(screen(rect.y, 180) + area.y).toBeLessThanOrEqual(1e-9);
    expect(screen(rect.y + rect.height, 180) + area.y).toBeGreaterThanOrEqual(view.height - 1e-9);
    // Never smaller than its own size on screen.
    expect(rect.width * zoom).toBeGreaterThanOrEqual(image.width);
    expect(rect.x + rect.width / 2).toBeCloseTo(360, 9);
  }
});
