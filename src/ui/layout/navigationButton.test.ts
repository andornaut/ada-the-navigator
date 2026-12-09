import { expect, it } from "vitest";

import { HUD_BUTTON } from "../../data/layout.ts";
import { MODAL_STYLE } from "../modal.ts";
import { units } from "./core/css.ts";
import { PAUSE_BUTTON } from "./core/playView.ts";
import { NAVIGATION_BUTTON_STYLE } from "./navigationButton.ts";

const nav = ":is(.ada-pause,.ada-exit-open)";

it("centres each disc's 35-unit Kit face in its press area and leaves the press to the strip", () => {
  expect(NAVIGATION_BUTTON_STYLE).toContain(`${nav} > .ui-hud-disc-face{
  inset:0;
  width:${units(PAUSE_BUTTON.art.width)};
  height:${units(PAUSE_BUTTON.art.height)};
  margin:auto`);
  // The Kit plays the strip and holds its last frame; reduced motion shows that frame at once.
  expect(NAVIGATION_BUTTON_STYLE).not.toMatch(/animation|data-pose|::before/u);
  expect(MODAL_STYLE).not.toMatch(/\.ada-pause(?:\[[^\]]*\])?::before|\.ada-pause:disabled/u);
});

it("leaves focus to the Kit ring, circling each disc's rest ink edge", () => {
  expect(MODAL_STYLE).not.toContain(".ada-pause:focus-visible");
  expect(NAVIGATION_BUTTON_STYLE).not.toMatch(/focus-visible|outline|box-shadow|drop-shadow/u);
  // The rest pose's ink edge, r16.5 about the face's centre, inside each press area.
  expect(NAVIGATION_BUTTON_STYLE).toContain(
    `.ada-pause{\n  --ui-focus-ring-edge:${units(16.5 - PAUSE_BUTTON.hit.width / 2)}`,
  );
  expect(NAVIGATION_BUTTON_STYLE).toContain(
    `.ada-exit-open{\n  --ui-focus-ring-edge:${units(16.5 - HUD_BUTTON.target / 2)}`,
  );
});

it("keeps Art's faces in forced colours, where the Kit drops face images", () => {
  const forced = NAVIGATION_BUTTON_STYLE.split("@media (forced-colors: active){")[1]!;
  expect(forced).toContain(`${nav} > .ui-hud-disc-face{
    forced-color-adjust:none;
    background-image:var(--ui-hud-disc-image)`);
  expect(forced).toContain("var(--ui-hud-disc-disabled-image,var(--ui-hud-disc-image))");
  expect(forced).toContain("background-image:var(--ui-hud-disc-pressed-strip)");
});
