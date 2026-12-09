import { UI_COLOUR_ROLES } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { UI_THEME_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";
import { expect, it } from "vitest";

import { COLOURS, UNLISTED_COLOURS } from "./layout/core/colours.ts";
import { TYPE } from "./layout/core/tokens.ts";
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

it("fills every Kit colour slot with Art's mapping (art/ui-theme.md)", () => {
  expect(Object.keys(ADA_UI_COLOURS).sort()).toEqual([...UI_COLOUR_ROLES].sort());
  // Focus is Ada's ring: the focus face is clear, never a fill, and the accent is never teal.
  expect(ADA_UI_COLOURS.buttonFocusFace).toBe(UNLISTED_COLOURS.focusFace);
  expect(UNLISTED_COLOURS.focusFace).toBe("#00000000");
  expect(ADA_UI_COLOURS.accent).toBe(COLOURS.cream);
  expect(ADA_UI_COLOURS.buttonPressedFace).toBe(COLOURS.pressedFace);
  expect(ADA_UI_COLOURS.buttonPressedText).toBe(COLOURS.white);
});

it("makes a UI root a theme root with Ada's slots and text roles", () => {
  const ui = root();
  applyAdaUiTheme(ui as unknown as HTMLElement);
  expect(ui.attributes.has(UI_THEME_ATTRIBUTE)).toBe(true);
  expect(ui.properties.get("--ui-colour-card-face")).toBe(COLOURS.cardFace);
  expect(ui.properties.get("--ui-colour-button-focus-face")).toBe("#00000000");
  expect(ui.properties.get("--ui-text-heading-size")).toBe(String(TYPE.heading.size));
  expect(ui.properties.get("--ui-text-supporting-line-height")).toBe(String(TYPE.body.lineHeight));
  expect(ui.properties.get("--ui-text-count-size")).toBe(String(TYPE.count.size));
  expect(ui.properties.get("--ui-text-story-line-height")).toBe(String(TYPE.story.lineHeight));
});
