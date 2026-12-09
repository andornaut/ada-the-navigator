import type { GameTextRoles, TextRoles, UiColours } from "@andornaut/game-kit/runtime/ui/uiTheme";
import {
  setGameTextRoles,
  setTextRoles,
  setUiColours,
} from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";

import { COLOURS, TYPE, UNLISTED_COLOURS } from "./layout/core/index.ts";

/**
 * Ada's Game Kit colour slots (art/ui-theme.md "Colour roles"). Focus is Ada's ring, not a fill:
 * the clear focus face keeps each state's drawn face, and focused faces keep their state's text
 * colour in Ada's own rules.
 */
export const ADA_UI_COLOURS = {
  accent: COLOURS.cream,
  buttonDisabledFace: COLOURS.disabledFace,
  buttonDisabledText: COLOURS.disabledLabel,
  buttonFace: COLOURS.secondaryFace,
  buttonFocusFace: UNLISTED_COLOURS.focusFace,
  buttonFocusText: COLOURS.ink,
  buttonPressedFace: COLOURS.pressedFace,
  buttonPressedText: COLOURS.white,
  buttonPrimaryFace: COLOURS.primaryFace,
  buttonPrimaryText: COLOURS.ink,
  buttonSelectedFace: COLOURS.cardFace,
  buttonSelectedText: COLOURS.cream,
  buttonText: COLOURS.ink,
  cardFace: COLOURS.cardFace,
  focusRing: COLOURS.cream,
  frame: COLOURS.cardRim,
  textPrimary: COLOURS.cream,
  textSecondary: COLOURS.supporting,
} as const satisfies UiColours;

/** The Kit text roles from Ada's type scale; supporting text is body type. */
export const ADA_TEXT_ROLES = {
  body: TYPE.body,
  heading: TYPE.heading,
  label: TYPE.label,
  supporting: TYPE.body,
} as const satisfies TextRoles;

/** Ada's own text roles beside the Kit's. */
export const ADA_GAME_TEXT_ROLES = {
  count: TYPE.count,
  story: TYPE.story,
} as const satisfies GameTextRoles;

/**
 * Makes root a Game Kit theme root with Ada's colour slots and text roles. Ada's UI roots
 * (.ada-controls, .ada-start) take it; the crash screen outside them keeps its own colours.
 */
export function applyAdaUiTheme(root: HTMLElement): void {
  setUiColours(ADA_UI_COLOURS, root);
  setTextRoles(ADA_TEXT_ROLES, root);
  setGameTextRoles(ADA_GAME_TEXT_ROLES, root);
}
