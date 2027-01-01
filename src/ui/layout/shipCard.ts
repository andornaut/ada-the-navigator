import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import { FORM_ROW_SPACING, type FormRowLayout } from "@andornaut/game-kit/runtime/ui/formRow";

import {
  BUTTON_FACE,
  font,
  SPACING,
  TEXT_TOKENS,
  TYPE,
  UI_FONT_FACE,
  UI_SCOPE,
  units,
} from "./core/index.ts";
import { SHOP_ROW } from "./shopCard.ts";

/** Ship geometry uses the shared card and text roles, in logical px. */
export const SHIP_CARD = {
  icon: TYPE.body.lineHeight,
  row: TYPE.body.lineHeight,
} as const;

/**
 * The Kit form rows for each inventory list, as on Settings: rows FORM_ROW_SPACING apart until a
 * placement fits the gap (src/ui/formRowPlacement.ts). Each row is the icon slot, a mark gap, the
 * label, then the shared value column for counts, end-aligned. Rows start-align so
 * a wrapped label keeps its icon and value on the first line.
 */
export const SHIP_FORM_ROWS: FormRowLayout = {
  align: "start",
  columnGap: 0,
  height: SHIP_CARD.row,
  icon: { size: SHIP_CARD.icon, slot: SHIP_CARD.icon },
  iconTextGap: SPACING.markGap,
  spacing: FORM_ROW_SPACING,
  // Counts end on the list's right edge.
  value: { state: "end" },
};

/** A placed inventory list's layout: its value column `track` wide. */
export function shipFormLayout(track: number): FormRowLayout {
  return { ...SHIP_FORM_ROWS, value: { ...SHIP_FORM_ROWS.value, track } };
}

/** The baseline of `type` on a Ship row's line, from the line's top. */
const rowBaseline = (type: { readonly size: number }): number =>
  capTop(UI_FONT_FACE, { lineHeight: SHIP_CARD.row, size: type.size }) +
  UI_FONT_FACE.capHeight * type.size;

// The heading-48 paint has six clear rows in the Ship card's 20 px swatch.
const PAINT_SWATCH_INK_TOP = 6;

export const SHIP_CARD_STYLE = `
${UI_SCOPE} .ada-ship-sections{
  width:100%;
  max-width:100%;
  flex:none;
  align-items:stretch
}
${UI_SCOPE} .ada-ship-section{
  display:flex;
  flex-direction:column;
  gap:${units(SPACING.gap)};
  min-width:0;
  margin:0
}
${UI_SCOPE} .ada-ship-section h3{
  margin:0;
  overflow-wrap:anywhere;
  font:${font(TYPE.label)};
  line-height:${units(SHIP_CARD.row)};
  color:${TEXT_TOKENS.supporting}
}
${UI_SCOPE} .ada-ship-grid{
  min-width:0
}
/* Ada's type and colours on the Kit's form row; the row itself keeps the card face. */
${UI_SCOPE} .ada-ship-row{
  min-height:${units(SHIP_CARD.row)};
  background:transparent;
  font:${font(TYPE.body)};
  line-height:${units(SHIP_CARD.row)};
  color:${TEXT_TOKENS.label}
}
${UI_SCOPE} .ada-ship-row .ui-form-row-label{
  font:${font(TYPE.body)};
  line-height:${units(SHIP_CARD.row)};
  color:inherit
}
${UI_SCOPE} .ada-ship-row .ui-form-row-state{
  font:${font(TYPE.label)};
  line-height:${units(SHIP_CARD.row)};
  white-space:normal;
  overflow-wrap:normal;
  /* The smaller value stands on its label's baseline. The Kit's inset fits a word under a switch,
     which these rows do not have. */
  margin-block-start:0;
  position:relative;
  top:${units(rowBaseline(TYPE.body) - rowBaseline(TYPE.label))}
}
/* The value keeps a mark gap from the label inside its own cell, so the press fill runs
   unbroken from the label to the row's end. */
${UI_SCOPE} .ada-ship-row > .ui-form-row-value{
  padding-inline-start:${units(SPACING.markGap)}
}
/* A disabled row keeps the card face; its text takes the Disabled label colour. */
${UI_SCOPE} .ada-ship-row:disabled{
  color:${TEXT_TOKENS.disabledLabel}
}
@media (forced-colors: active){
  ${UI_SCOPE} .ada-ship-row:disabled{
    color:GrayText
  }
}
/* Paint the text and value cells in place so the icon stays on its authored background. */
${UI_SCOPE} .ada-ship-row:not(:disabled)[data-ui-pressed] > :is(.ui-form-row-text,.ui-form-row-value){
  background-color:${TEXT_TOKENS.label};
  color:${TEXT_TOKENS.buttonLabel}
}
${UI_SCOPE} .ada-ship-row:not(:disabled)[data-ui-pressed] > :is(.ui-form-row-text,.ui-form-row-value){
  background-color:${BUTTON_FACE.primary}
}
@media (forced-colors: active){
  ${UI_SCOPE} .ada-ship-row:not(:disabled)[data-ui-pressed] > :is(.ui-form-row-text,.ui-form-row-value){
    forced-color-adjust:none;
    background-color:Highlight;
    color:HighlightText
  }
}
${UI_SCOPE} .ada-ship-icon{
  flex:none;
  width:${units(SHIP_CARD.icon)};
  height:${units(SHIP_CARD.icon)};
  image-rendering:pixelated
}
/* The card's face keeps its dark colour in forced colors, so the glyph stays cream on it. */
${UI_SCOPE} .ada-ship-icon-ink{
  forced-color-adjust:none;
  background:${TEXT_TOKENS.label};
  -webkit-mask:var(--icon) center / 100% 100% no-repeat;
  mask:var(--icon) center / 100% 100% no-repeat
}
${UI_SCOPE} .ada-ship-row[data-item="equipment:paint"] .ada-ship-icon{
  --ada-ship-swatch-offset:${units(Math.floor(capTop(UI_FONT_FACE, TYPE.body)) - PAINT_SWATCH_INK_TOP)}
}
${UI_SCOPE} .ada-ship-paint-grid{
  width:100%
}
${UI_SCOPE} .ada-ship-paint-grid > .ui-layout-stack{
  grid-template-columns:minmax(0,1fr)
}
${UI_SCOPE} .ada-ship-paint-grid > .ui-layout-stack > .ui-layout-columns{
  align-items:stretch
}
${UI_SCOPE} .ada-ship-paint-tile{
  display:flex;
  flex-direction:column;
  align-items:center;
  gap:${units(SPACING.markGap)};
  min-width:0
}
${UI_SCOPE} .ada-ship-paint-name{
  display:flex;
  align-items:center;
  justify-content:center;
  gap:${units(SPACING.markGap)};
  min-width:0;
  overflow-wrap:anywhere;
  font:${font(TYPE.label)}
}
${UI_SCOPE} .ada-ship-paint-swatch{
  flex:none;
  width:${units(SHOP_ROW.glyph.swatch)};
  height:${units(SHOP_ROW.glyph.swatch)};
  object-fit:contain
}
`;
