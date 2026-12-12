import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { SPACING, units } from "./core/index.ts";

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

/**
 * The glyph as `selector`'s inline `::before`: before the first word, `markGap` from it and
 * centred on a `lineHeight` line box, so the line box keeps its height and wrapped lines keep
 * the text's own alignment. Forced colors keep the sign's own colours.
 */
export function noEntryGlyphStyle(lineHeight: number, selector: string): string {
  const { markGap, size } = NO_ENTRY_GLYPH;
  const inset = (lineHeight - size) / 2;
  return `${selector}::before{
  content:"";
  display:inline-block;
  vertical-align:top;
  width:${units(size)};
  height:${units(size)};
  margin:${units(inset)} ${units(markGap)} ${units(inset)} 0;
  background:url('${uiIconUrl(NO_ENTRY_GLYPH.key)}') center / 100% 100% no-repeat;
  forced-color-adjust:none
}`;
}
