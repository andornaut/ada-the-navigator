import { FOCUS_FILL_ATTRIBUTE, focusRingProperty } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { UI_THEME_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";
import { expect, it } from "vitest";

import { COLOURS } from "./layout/core/colours.ts";
import { FOCUS_RING, TYPE } from "./layout/core/index.ts";
import { ADA_UI_COLOURS, applyAdaUiTheme } from "./uiTheme.ts";

// A theme root: its attributes and inline custom properties.
function root() {
  const attributes = new Map<string, string>();
  const properties = new Map<string, string>();
  return {
    attributes,
    hasAttribute: (name: string) => attributes.has(name),
    properties,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    style: {
      getPropertyValue: (name: string) => properties.get(name) ?? "",
      setProperty: (name: string, value: string) => properties.set(name, value),
    },
  };
}

it("fills the Kit colour slots with Art's mapping (art/ui-theme.md)", () => {
  // Focus is the Kit ring alone: the focus face and text slots stay unset.
  expect(ADA_UI_COLOURS).not.toHaveProperty("buttonFocusFace");
  expect(ADA_UI_COLOURS).not.toHaveProperty("buttonFocusText");
  expect(ADA_UI_COLOURS.accent).toBe(COLOURS.cream);
  expect(ADA_UI_COLOURS.buttonPressedFace).toBe(COLOURS.pressedFace);
  expect(ADA_UI_COLOURS.buttonPressedText).toBe(COLOURS.white);
});

it("makes a UI root a theme root with Ada's slots and text roles", () => {
  const ui = root();
  applyAdaUiTheme(ui as unknown as HTMLElement);
  expect(ui.attributes.has(UI_THEME_ATTRIBUTE)).toBe(true);
  expect(ui.properties.get("--ui-colour-card-face")).toBe(COLOURS.cardFace);
  expect(ui.properties.has("--ui-colour-button-focus-face")).toBe(false);
  expect(ui.attributes.has(FOCUS_FILL_ATTRIBUTE)).toBe(false);
  // Art's ring: an ink fringe, the cream band and ink out to the ring's outset.
  const band = (index: number) => [
    ui.properties.get(focusRingProperty("colour", index)),
    ui.properties.get(focusRingProperty("width", index)),
  ];
  expect([band(1), band(2), band(3)]).toEqual([
    [expect.stringMatching(/./), String(FOCUS_RING.fringe)],
    [expect.stringMatching(/./), String(FOCUS_RING.band)],
    [expect.stringMatching(/./), String(FOCUS_RING.outset - FOCUS_RING.fringe - FOCUS_RING.band)],
  ]);
  expect(band(1)[0]).toBe(band(3)[0]);
  expect(band(2)[0]).not.toBe(band(1)[0]);
  expect(ui.properties.get("--ui-text-heading-size")).toBe(String(TYPE.heading.size));
  expect(ui.properties.get("--ui-text-supporting-line-height")).toBe(String(TYPE.body.lineHeight));
  expect(ui.properties.get("--ui-text-count-size")).toBe(String(TYPE.count.size));
  expect(ui.properties.get("--ui-text-story-line-height")).toBe(String(TYPE.story.lineHeight));
});
