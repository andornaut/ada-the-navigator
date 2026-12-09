import type { GameTextRoles, TextRoles, UiColours } from "@andornaut/game-kit/runtime/ui/uiTheme";
import {
  setFocusRing,
  setGameTextRoles,
  setTextRoles,
  setUiColours,
} from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";

import { COLOURS, FOCUS_RING, TYPE } from "./layout/core/index.ts";

/**
 * Ada's Game Kit colour slots (art/ui-theme.md "Colour roles"). Focus is the Kit focus ring with
 * no fill, so the focus face and text slots stay unset.
 */
export const ADA_UI_COLOURS = {
  accent: COLOURS.cream,
  buttonDisabledFace: COLOURS.disabledFace,
  buttonDisabledText: COLOURS.disabledLabel,
  buttonFace: COLOURS.secondaryFace,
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
 * Art's focus ring (art/controls.md "Focus ring") as the Kit's focus ring bands, from the control's
 * edge out: an ink fringe, the cream band, then ink out to FOCUS_RING.outset.
 */
export const ADA_FOCUS_RING_BANDS = [
  { colour: COLOURS.ink, width: FOCUS_RING.fringe },
  { colour: COLOURS.cream, width: FOCUS_RING.band },
  { colour: COLOURS.ink, width: FOCUS_RING.outset - FOCUS_RING.fringe - FOCUS_RING.band },
] as const;

/**
 * Makes root a Game Kit theme root with Ada's colour slots, focus ring and text roles. Ada's UI roots
 * (.ada-controls, .ada-start) take it; the crash screen outside them keeps its own colours.
 */
export function applyAdaUiTheme(root: HTMLElement): void {
  setUiColours(ADA_UI_COLOURS, root);
  setFocusRing(ADA_FOCUS_RING_BANDS, root);
  setTextRoles(ADA_TEXT_ROLES, root);
  setGameTextRoles(ADA_GAME_TEXT_ROLES, root);
}
