import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import { DIVIDER_CLEARANCE } from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { BUTTON_GAP, STACK_BUTTON_GAP } from "@andornaut/game-kit/runtime/ui/spacing";

import { BUTTON_SLICE, FRAME_LINE, MAP_SCREEN_LAYOUT, TYPE } from "../../data/layout.ts";
import {
  COLOURS,
  pixels,
  PRESS_CUE,
  slice,
  SPACING,
  TEXT_TOKENS,
  UI_FONT_FACE,
  units,
  UNLISTED_COLOURS,
} from "./core/index.ts";

/** Approved quest card geometry, in logical pixels. */
export const QUEST_ROUTE_ARROW = {
  head: "M10 0L18 6L10 12Z",
  height: 12,
  shaft: "M0 5H10V7H0Z",
  viewBox: "0 0 18 12",
  width: 18,
} as const;

export const QUEST_LIST_PAGE_SIZE = 2;

/** A quest icon's drawn disc. */
export const QUEST_ICON = 24;

/**
 * The ink edge inside every quest symbol chip, as the Map chip's (art/layout.md "Quest detail"):
 * the Quests list row's 24 disc and an objective row's 20 disc.
 */
export const QUEST_CHIP_EDGE = 1;

/**
 * An objective row's icon slot, as tall as the row's 20 line: every icon kind centres in it, so
 * icon centres and text starts line up down the list. A map symbol's chip is a disc filling the
 * slot with its ink glyph inset from the edge; an inventory icon fills the slot bare.
 */
export const QUEST_OBJECTIVE_SLOT = { chipGlyphInset: 2, size: 20 } as const;

// The chip's ink edge, drawn inside its face-colour disc.
const CHIP_EDGE = `box-shadow:inset 0 0 0 ${units(QUEST_CHIP_EDGE)} ${COLOURS.ink}`;

const QUEST_ROUTE_TYPE = { lineHeight: 18, size: 14 } as const;
// An endpoint press area's height: the shared 48 CSS px button minimum, at most 48 logical px.
const QUEST_ENDPOINT_MIN_HEIGHT = 48;
const ENDPOINT_PRESS = `min(${pixels(QUEST_ENDPOINT_MIN_HEIGHT)}, ${units(QUEST_ENDPOINT_MIN_HEIGHT)})`;
// The endpoint's corner radius in CSS px, which rounds its press face and focus ring.
const QUEST_ENDPOINT_RADIUS = 8;

// The quest detail: the objective and reward columns in 3:2 shares of the two-column width,
// split by a rule inset from the top and bottom, and the quest disc's padding (art/layout.md
// "Quest detail").
const QUEST_DETAIL = {
  columns: [3, 2],
  iconPadding: 2,
  ruleInset: 6,
  width: 640,
} as const;
const [LEFT_SHARE, RIGHT_SHARE] = QUEST_DETAIL.columns;
// The column gap: a divider clearance each side of the rule.
const COLUMN_GAP = `calc(${units(2 * DIVIDER_CLEARANCE)} + ${slice(FRAME_LINE)})`;

const { chip, inset, markGap } = MAP_SCREEN_LAYOUT.quests;

// A requirement line's indicator to text gap and its space above.
const REQ = { gap: units(SPACING.markGap), top: units(SPACING.rowGap) } as const;

export const QUESTS_SCREEN_STYLE = `
.ada-controls .ada-quest-content{position:relative;
  flex:1;
  min-height:0;
  display:grid;
  width:${units(QUEST_DETAIL.width)};
  box-sizing:border-box;
  grid-template-columns:minmax(0,${LEFT_SHARE}fr) minmax(0,${RIGHT_SHARE}fr);
  grid-template-rows:auto auto;
  align-content:start;
  gap:${units(SPACING.gap)} ${COLUMN_GAP};
  padding:${units(SPACING.gap)} ${units(SPACING.gap)} ${units(SPACING.gap)};
  background:${UNLISTED_COLOURS.panelFace};
  border:${slice(FRAME_LINE)} solid ${COLOURS.cardRim}}
/* The rule centres in the column gap, after the left column's share of the two-column width. */
.ada-controls .ada-quest-content::before{content:"";
  position:absolute;
  left:calc(${units(SPACING.gap)} + (100% - ${units(2 * SPACING.gap)} - ${COLUMN_GAP}) *
    ${LEFT_SHARE} / ${LEFT_SHARE + RIGHT_SHARE} + ${COLUMN_GAP} / 2 - ${slice(FRAME_LINE)} / 2);
  top:${units(QUEST_DETAIL.ruleInset)};
  bottom:${units(QUEST_DETAIL.ruleInset)};
  width:${slice(FRAME_LINE)};
  background:${COLOURS.cardRim}}
.ada-controls .ada-quest-content section{min-width:0}
.ada-controls .ada-quest-objective{grid-row:1 / span 2}
.ada-controls .ada-quest-reward{grid-column:2}
.ada-controls .ada-quest-content h3,.ada-controls .ada-quest-content p{font:inherit;
  margin:0;
  overflow-wrap:anywhere}
.ada-controls .ada-quest-content h3{color:${COLOURS.supporting};
  font-weight:bold;
  margin-bottom:${units(SPACING.rowGap)}}
.ada-controls .ada-quest-content .ada-quest-objective>p{color:${COLOURS.rowSupporting}}
/* Keep item glyphs with their names' first words, letting a long cargo name wrap with the
   sentence. */
.ada-controls .ada-quest-description .ada-dialogue-inline{
  white-space:normal}
/* The route: From flush left and To flush right with the arrow midway, each gap at least
   BUTTON_GAP. When that row does not fit (data-stacked), From and the arrow stay BUTTON_GAP
   apart and To drops to a second row, flush right, STACK_BUTTON_GAP below. A destination alone
   follows the arrow, flush left (art/layout.md "Quest detail"). */
.ada-controls .ada-quest-route{display:grid;
  font-size:${units(QUEST_ROUTE_TYPE.size)};
  line-height:${units(QUEST_ROUTE_TYPE.lineHeight)};
  grid-template-columns:auto minmax(0,1fr) auto;
  column-gap:${units(BUTTON_GAP)};
  row-gap:${units(STACK_BUTTON_GAP)};
  align-items:center;
  margin-top:${units(SPACING.gap)};
  padding:${units(SPACING.gap)};
  background:${COLOURS.navy};
  border:${slice(FRAME_LINE)} solid ${COLOURS.cardRim}}
.ada-controls .ada-quest-route>.ada-quest-endpoint:first-child{justify-self:start}
.ada-controls .ada-quest-route>.ada-quest-endpoint:last-child{justify-self:end}
.ada-controls .ada-quest-route[data-stacked],
.ada-controls .ada-quest-route:has(>.ada-quest-arrow:first-child){
  grid-template-columns:auto auto minmax(0,1fr)}
.ada-controls .ada-quest-route[data-stacked]>.ada-quest-endpoint:last-child{
  grid-column:1 / -1}
.ada-controls .ada-quest-route>.ada-quest-arrow:first-child+.ada-quest-endpoint{
  justify-self:start}
/* An endpoint's face is its chip and place on one line. Its press area, the ::before, keeps the
   48 CSS px minimum centred on the face, reaching invisibly into the box padding and frame; a
   stacked pair's press areas meet midway between the rows. */
.ada-controls .ada-quest-endpoint{display:flex;
  position:relative;
  align-items:center;
  gap:${units(SPACING.rowGap)};
  min-width:0;
  min-height:0;
  white-space:nowrap;
  color:inherit;
  font:inherit;
  text-align:left;
  background:none;
  border:0;
  border-radius:${pixels(QUEST_ENDPOINT_RADIUS)};
  padding:0;
  cursor:pointer;
  pointer-events:auto}
/* Unavailable: the faceless rule, every line in Disabled label at full opacity
   (art/controls.md "Disabled states"). Keyboard focus is the Kit's focus ring in every state. */
.ada-controls .ada-quest-endpoint:is(:disabled,[aria-disabled=true]){
  color:${TEXT_TOKENS.disabledLabel};
  cursor:default
}
/* The endpoint also carries the text button class: it takes none of that button's padding or
   frame in any state, and refused it is faceless (art/controls.md "Disabled states"). The
   selectors outrank the shared disabled, unavailable and pressed text button rules. */
.ada-controls .ada-quest-content .ada-quest-route>.ada-quest-endpoint:is(*,:active,[aria-disabled=true]){
  padding:0;
  border-image-source:none
}
.ada-controls .ada-quest-content .ada-quest-route>.ada-quest-endpoint:is(:disabled,[aria-disabled=true]){
  background:none
}
@media (forced-colors:active){
  .ada-controls .ada-quest-endpoint:is(:disabled,[aria-disabled=true]){
    color:GrayText
  }
}
.ada-controls .ada-quest-endpoint:not(:disabled,[aria-disabled=true])${PRESS_CUE}{
  --ada-endpoint-cue-ink:${TEXT_TOKENS.buttonLabel};
  --ada-endpoint-cue-face:${TEXT_TOKENS.label};
  color:var(--ada-endpoint-cue-ink);
  background:var(--ada-endpoint-cue-face)
}
@media (forced-colors:active){
  .ada-controls .ada-quest-endpoint:not(:disabled,[aria-disabled=true])${PRESS_CUE}{
    forced-color-adjust:none;
    --ada-endpoint-cue-ink:HighlightText;
    --ada-endpoint-cue-face:Highlight
  }
}
.ada-controls .ada-quest-endpoint::before{content:"";
  position:absolute;
  inset-inline:0;
  --ada-endpoint-reach:calc((${ENDPOINT_PRESS} - 100%) / 2);
  top:calc(-1 * var(--ada-endpoint-reach));
  bottom:calc(-1 * var(--ada-endpoint-reach))}
.ada-controls .ada-quest-route[data-stacked]>.ada-quest-endpoint:first-child::before{
  bottom:${units(-STACK_BUTTON_GAP / 2)}}
.ada-controls .ada-quest-route[data-stacked]>.ada-quest-endpoint:last-child::before{
  top:${units(-STACK_BUTTON_GAP / 2)}}
.ada-controls .ada-quest-icon{display:block;
  flex-shrink:0;
  width:${units(QUEST_ICON)};
  height:${units(QUEST_ICON)};
  padding:${units(QUEST_DETAIL.iconPadding)};
  border-radius:50%;
  object-fit:contain;
  image-rendering:pixelated}
.ada-controls .ada-quest-arrow{display:block;
  width:${units(QUEST_ROUTE_ARROW.width)};
  height:${units(QUEST_ROUTE_ARROW.height)};
  margin:auto}
.ada-controls .ada-flight-log-entries{
  display:grid;
  gap:${units(SPACING.gap)};
  margin:0;
  padding:0;
  list-style:none;
  overflow-wrap:anywhere;
  white-space:pre-wrap
}
.ada-controls .ada-quest-list{align-self:stretch;
  flex:1;
  min-height:0;
  display:flex;
  flex-direction:column;
  gap:${units(SPACING.gap)};
  overflow:visible}
.ada-controls .ada-quest-list .ada-button{display:flex;
  align-items:center;
  justify-content:flex-start;
  gap:${units(markGap)};
  white-space:normal;
  text-align:left;
  flex:none}
/* The Kit's label inherits the row layout, including when the text wraps. */
.ada-controls .ada-quest-list [data-quest-id]>.ui-control-label{
  min-width:auto;
  text-align:inherit;
  overflow-wrap:inherit
}
/* An activity's row: the Repeatable mark on its own line, SPACING.rowGap under the title, in the
   row's label colour (art/map.md "Shared Quests"). */
.ada-controls .ada-quest-list [data-quest-id][data-repeatable]>.ui-control-label{
  display:flex;
  flex-direction:column;
  align-items:flex-start;
  row-gap:${units(SPACING.rowGap)}
}
.ada-controls .ada-quests-screen .ada-quest-list .ada-button[data-quest-id]{
  padding-inline:calc(${units(inset)} - ${slice(BUTTON_SLICE.left)})}
.ada-controls .ada-quest-list[data-pause-list] .ada-button[data-quest-id]{width:100%}
/* The disc fits the chip slot and contributes one label line to the row height. */
.ada-controls .ada-quest-list .ada-button>.ada-quest-icon{
  margin:${units((TYPE.label.lineHeight - QUEST_ICON) / 2)} ${units((chip - QUEST_ICON) / 2)}}
.ada-controls .ada-quest-list [data-quest-id][data-repeatable] > .ada-quest-icon{
  align-self:flex-start;
  margin-block-start:calc(${units(capTop(UI_FONT_FACE, TYPE.label) - QUEST_DETAIL.iconPadding)} -
    var(--ada-chip-glyph-ink-top))
}
/* A tracked quest's badge stands at its row's right end (gameplay/quests.md "Tracked quest
   objective"). */
.ada-controls .ada-quest-list .ada-button>.ada-tracked-badge{margin-left:auto}
/* Every quest symbol chip, as the Map chip: its face, the ink edge inside it and the ink glyph. */
.ada-controls .ada-quest-chip{${CHIP_EDGE}}
.ada-controls .ada-quest-requirement{display:flex;align-items:center;gap:${REQ.gap};margin-top:${REQ.top}}
/* One slot for every objective icon kind; a row without an icon keeps it empty beside rows with one. */
.ada-controls .ada-quest-requirement>.ada-quest-slot{
  flex:none;
  box-sizing:border-box;
  width:${units(QUEST_OBJECTIVE_SLOT.size)};
  height:${units(QUEST_OBJECTIVE_SLOT.size)};
  padding:0;
  border-radius:0}
.ada-controls .ada-quest-requirement>.ada-quest-chip{
  padding:${units(QUEST_OBJECTIVE_SLOT.chipGlyphInset)};
  border-radius:50%}
.ada-controls .ada-quest-requirement>span:not(.ada-completion){min-width:0;overflow-wrap:anywhere}
.ada-controls .ada-quest-requirement>strong{margin-left:auto;white-space:nowrap}
.ada-controls .ada-quest-list h3{font:inherit;margin:0;color:${COLOURS.supporting}}
.ada-controls .ada-quests-screen .ada-card header h2{color:${COLOURS.cream}}
.ada-controls .ada-quests-screen .ada-detail-header>span:not(.ada-tracked-badge){
  min-width:0;overflow-wrap:anywhere}
.ada-controls .ada-quest-content p{color:${COLOURS.cream}}
.ada-controls .ada-quest-reward p{font-weight:bold}
/* The Reward heading and its value share a row, SPACING.gap apart, the value under the heading
   only when the row cannot hold both. */
.ada-controls .ada-quest-reward{display:flex;
  flex-wrap:wrap;
  align-items:baseline;
  column-gap:${units(SPACING.gap)};
  row-gap:${units(SPACING.rowGap)}}
.ada-controls .ada-quest-content .ada-quest-reward>h3{margin-bottom:0}
/* Alone in its column, the reward centres between the box's edges. */
.ada-controls .ada-quest-content .ada-quest-objective+.ada-quest-reward{
  grid-row:1 / span 2;
  align-self:center}
`;
