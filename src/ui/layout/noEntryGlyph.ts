import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { COLOURS, SPACING, units } from "./core/index.ts";

const ACTION_WARNING_COLOUR = COLOURS.needleGateCaution;

/**
 * The no-entry glyph (art/controls.md "Refusal notice"): the guard's no-entry sign as a 14 UI
 * icon, `public/art/ui/icons/ui-no-entry.svg`, drawn in its own colours beside text in its
 * normal colour, `markGap` before it.
 */
export const NO_ENTRY_GLYPH = {
  key: "ui-no-entry",
  markGap: SPACING.markGap,
  size: 14,
} as const;

/** Shared inline footprint and spacing for decorative action notices. */
function noticeGlyphBox(lineHeight: number): string {
  const { markGap, size } = NO_ENTRY_GLYPH;
  const inset = (lineHeight - size) / 2;
  return `  content:"";
  display:inline-block;
  vertical-align:top;
  width:${units(size)};
  height:${units(size)};
  margin:${units(inset)} ${units(markGap)} ${units(inset)} 0;`;
}

/** Draws the refusal sign before the notice text. Forced colors keep the sign's own colors. */
export function noEntryGlyphStyle(lineHeight: number, selector: string): string {
  return `${selector}::before{
${noticeGlyphBox(lineHeight)}
  background:url('${uiIconUrl(NO_ENTRY_GLYPH.key)}') center / 100% 100% no-repeat;
  forced-color-adjust:none
}`;
}

/** Draws the exclamation with CSS geometry so the decorative mark adds no accessible text. */
export function actionWarningGlyphStyle(lineHeight: number, selector: string): string {
  return `${selector}::before{
${noticeGlyphBox(lineHeight)}
  box-sizing:border-box;
  border:${units(1)} solid currentColor;
  border-radius:50%;
  color:${COLOURS.ink};
  background-color:${ACTION_WARNING_COLOUR};
  background-image:linear-gradient(currentColor,currentColor),linear-gradient(currentColor,currentColor);
  background-size:${units(2)} ${units(5)},${units(2)} ${units(2)};
  background-position:center top ${units(2)},center top ${units(8)};
  background-repeat:no-repeat;
  forced-color-adjust:none
}
@media (forced-colors:active){
  ${selector}{
    color:CanvasText
  }
  ${selector}::before{
    color:CanvasText;
    background-color:Canvas
  }
}`;
}
