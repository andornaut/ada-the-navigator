import { SPACING, TEXT_TOKENS, units } from "./core/index.ts";
import { SHIP_CARD } from "./shipCard.ts";

/**
 * Shared detail heading and quantity geometry: a title's leading glyph and tracked badge sit
 * SPACING.markGap from its text, as one centred group (art/layout.md "Modals").
 */
export const DETAIL_CARD_STYLE = `
.ada-controls .ada-detail-body > .ui-layout-stack{
  align-self:stretch;grid-template-columns:minmax(0,1fr)
}
.ada-controls .ada-detail-body .ada-detail-quantity{justify-self:center}
.ada-controls .ada-card .ada-detail-level{color:${TEXT_TOKENS.label}}
.ada-controls .ada-detail-header,.ada-controls .ada-detail-quantity{
  display:flex;align-items:center;justify-content:center
}
.ada-controls .ada-detail-header>:first-child+span,
.ada-controls .ada-detail-header>.ada-tracked-badge,
.ada-controls .ada-tracked-title-end>.ada-tracked-badge{
  margin-inline-start:${units(SPACING.markGap)}
}
.ada-controls .ada-tracked-title-end{display:inline-block;white-space:nowrap}
.ada-controls .ada-detail-quantity{
  gap:${units(SPACING.gap)}
}
.ada-controls .ada-detail-header>.ada-status-stardust,
.ada-controls .ada-detail-header>.ada-status-ore,
.ada-controls .ada-detail-quantity>.ada-status-stardust,
.ada-controls .ada-detail-quantity>.ada-status-ore{margin:0}
.ada-controls .ada-detail-ammo-icon,.ada-controls .ada-detail-unlimited-icon{
  flex:none;width:${units(SHIP_CARD.icon)};height:${units(SHIP_CARD.icon)};
  background:currentColor;mask:var(--glyph) center/contain no-repeat
}
@media (forced-colors:active){
  .ada-controls .ada-detail-ammo-icon{
    background:CanvasText;forced-color-adjust:none
  }
}
`;
