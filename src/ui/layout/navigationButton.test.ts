import { expect, it } from "vitest";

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

it("uses a face cue for every navigation disc, only at rest", () => {
  expect(MODAL_STYLE).not.toContain(".ada-pause:focus-visible");
  expect(NAVIGATION_BUTTON_STYLE).toContain(`${nav}:focus-visible{
  outline:none;
  box-shadow:none`);
  expect(NAVIGATION_BUTTON_STYLE).not.toMatch(/outline-offset|drop-shadow|box-shadow:0/u);
  expect(NAVIGATION_BUTTON_STYLE).toContain(
    `${nav}:focus-visible:not([data-ui-pressed]) > .ui-hud-disc-face{`,
  );
  expect(NAVIGATION_BUTTON_STYLE).toContain(`transparent ${units(13.5)}),var(--ui-hud-disc-image)`);
  expect(NAVIGATION_BUTTON_STYLE).toContain("--ada-nav-focus-blend:difference");
});

it("keeps Art's faces in forced colours, where the Kit drops face images", () => {
  const forced = NAVIGATION_BUTTON_STYLE.split("@media (forced-colors: active){")[1]!;
  expect(forced).toContain(`${nav} > .ui-hud-disc-face{
    forced-color-adjust:none;
    background-image:var(--ui-hud-disc-image)`);
  expect(forced).toContain("var(--ui-hud-disc-disabled-image,var(--ui-hud-disc-image))");
  expect(forced).toContain("background-image:var(--ui-hud-disc-pressed-strip)");
});
