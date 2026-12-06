import {
  BUTTON_FACE,
  capTop,
  font,
  SPACING,
  TEXT_TOKENS,
  TYPE,
  UI_SCOPE,
  units,
} from "./core/index.ts";
import { SHOP_ROW } from "./shopCard.ts";

/** Ship geometry uses the shared card and text roles, in logical px. */
export const SHIP_CARD = {
  icon: TYPE.body.lineHeight,
  row: TYPE.body.lineHeight,
  rowGap: (SPACING.rowGap + SPACING.gap) / 2,
} as const;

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
  display:grid;
  row-gap:${units(SHIP_CARD.rowGap)};
  min-width:0;
  align-content:start
}
${UI_SCOPE} .ada-ship-row{
  display:flex;
  align-items:flex-start;
  gap:${units(SPACING.markGap)};
  min-width:0;
  min-height:${units(SHIP_CARD.row)};
  padding:0;
  border:0;
  background:transparent;
  margin:0;
  text-align:left;
  font:${font(TYPE.body)};
  line-height:${units(SHIP_CARD.row)};
  color:${TEXT_TOKENS.label};
  cursor:pointer;
  pointer-events:auto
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
${UI_SCOPE} .ada-ship-row:focus-visible{
  outline:none;
  box-shadow:none
}
/* Paint the text area in place so the icon stays on its authored background. */
${UI_SCOPE} .ada-ship-row:not(:disabled):is(:focus-visible,:active) .ada-ship-text{
  background-color:${TEXT_TOKENS.label};
  color:${TEXT_TOKENS.buttonLabel}
}
${UI_SCOPE} .ada-ship-row:not(:disabled):active .ada-ship-text{
  background-color:${BUTTON_FACE.primary}
}
@media (forced-colors: active){
  ${UI_SCOPE} .ada-ship-row:not(:disabled):is(:focus-visible,:active) .ada-ship-text{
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
${UI_SCOPE} .ada-ship-row[data-item="equipment:paint"] > .ada-ship-icon{
  --ada-ship-swatch-offset:${units(Math.floor(capTop(TYPE.body)) - PAINT_SWATCH_INK_TOP)}
}
${UI_SCOPE} .ada-ship-text{
  display:flex;
  flex:1;
  flex-wrap:wrap;
  gap:0 ${units(SPACING.markGap)};
  min-width:0
}
${UI_SCOPE} .ada-ship-label{
  flex:1 1 auto;
  min-width:0;
  overflow-wrap:anywhere
}
${UI_SCOPE} .ada-ship-action-label{
  display:block;
  font:${font(TYPE.body)}
}
${UI_SCOPE} .ada-ship-count{
  margin-inline-start:auto;
  text-align:end
}
${UI_SCOPE} .ada-ship-count,
${UI_SCOPE} .ada-ship-ammo{
  min-width:0;
  max-width:100%;
  overflow-wrap:anywhere;
  font:${font(TYPE.label)};
  line-height:${units(SHIP_CARD.row)}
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
