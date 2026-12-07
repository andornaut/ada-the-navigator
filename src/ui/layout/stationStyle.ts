import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";

import { HUD_WEAPON_LEVEL, STORY_PANEL } from "../../data/layout.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import {
  BUTTON_FACE,
  BUTTON_GAP,
  BUTTON_SLICE,
  buttonProperty,
  COLOURS,
  FOCUS_RING,
  font,
  FRAME_LINE,
  PILL,
  pixels,
  slice,
  SPACING,
  STORY_HIT,
  TEXT_BUTTON,
  TEXT_TOKENS,
  TYPE,
  UI_FONT_FACE,
  units,
  UNLISTED_COLOURS,
} from "./core/index.ts";
import { BALANCE, CONFIRM_ITEM, SHOP_ROW } from "./shopCard.ts";
import { SHOP_STOCK_MIN_TARGET_CSS_PX, STATION_FOOTER } from "./stationCard.ts";

const { bottom, left, right, top } = BUTTON_SLICE;
const TIER_PIP = HUD_WEAPON_LEVEL.pip;
const PANE_HINT_GLYPH_GAP = 2;
const CONFIRM_DISABLED = ".ada-controls [data-station-confirm] .ada-button[aria-disabled=true]";
const EXCHANGE_AMOUNT = ".ada-controls .ada-exchange .ada-button.ada-exchange-amount";
const EXCHANGE_DISABLED = `${EXCHANGE_AMOUNT}[aria-disabled="true"]`;
const EXCHANGE_ENABLED_FOCUS = `${EXCHANGE_AMOUNT}:focus-visible:where(
  :not(:disabled,.ada-unavailable,[aria-disabled=true])
)`;

const TILE_SLICE = `${top} ${right} ${bottom} ${left}`;
const TILE_WIDTHS = `${slice(top)} ${slice(right)} ${slice(bottom)} ${slice(left)}`;
const ROW_SIDE = `calc(${units(SHOP_ROW.inset)} - ${slice(left)})`;
// The row's content box centres on its frame's face (art/layout.md "Shop item row"): the rows
// between the top edge and the lip, or the whole tile on the flat frame. The pressed face sinks
// pressedSink and the content moves with it by translation, so the box keeps the well's height.
const NORMAL_BOTTOM = `calc(${units(TEXT_BUTTON.lipHeight - TEXT_BUTTON.topEdge)} + ${slice(
  top,
)} - ${slice(bottom)})`;
const FLAT_TOP = `calc(${slice(bottom)} - ${slice(top)})`;
// A Station page's Kit content box, outranking the shared Kit card content rules (modal/style.ts).
const PAGE_CONTENT =
  ".ada-controls [data-station] .ada-card.ada-station-page > .ui-modal-body > .ui-modal-content";
// Pane tracks round down to whole logical px.
const WHOLE_PX = 1;
// The left pane takes half the width left after the rule and its perpendicular clearance.
const PANE = `round(down,calc((100% - ${units(dividerBandSize(FRAME_LINE))}) / 2),${units(WHOLE_PX)})`;
// An activity needs room for its name and Repeatable mark alongside the well and reward.
const JOB_ACTIVITY_PANE = 352;
const PROJECT_PANE_MIN = 198;
// The keeper's line and Talk's choices in the Station card's Kit body.
const TALK_PANEL = `${PAGE_CONTENT} > .ada-station-talk`;
// Each Station page's pinned Kit footer slot.
const PAGE_FOOTER = ".ada-controls [data-station] .ada-station-page > .ui-modal-footer";
const TALK_ACTIONS = `${TALK_PANEL} > .ada-story-choice-column`;
const TALK_FORK = `${TALK_PANEL}:has(> .ada-story-choice-column > .ada-story-choices:not([hidden]))`;
const STOCK = `${PAGE_CONTENT}[data-shop-stock]`;
const JOB_PANES = `.ada-controls [data-dialog=jobs] .ada-station-panes`;
const JOB_PANE_LIST = `${JOB_PANES} :is(.ada-job-list,.ada-station-projects)`;
const ACTIVITY_BOARD = `${PAGE_CONTENT} > .ada-station-panes[data-panes="2"]:has(.ada-job-title)`;
const STOCK_TILE = `${STOCK} .ada-stock-rows > .ada-shop-row`;
const PANE_ROW_HEIGHT = SHOP_ROW.height - SPACING.gap;
const PANE_WELL = SHOP_ROW.well - SPACING.rowGap;
const TILE_ROW = ".ada-controls .ada-shop-row";
const HELD_JOB_ROW = `${TILE_ROW}.ada-job-row[data-state=inUse]`;
const TILE_FACE = `${TILE_ROW}:is([data-state=inUse],:focus-visible):where(
  :not(:active),[data-state=unaffordable]
)`;
// The station footer's current page stripe along its bottom edge, at rest and with keyboard focus.
const CURRENT_PAGE_STRIPE = { focused: 8, rest: 6 } as const;
// A trimmed text line's ink beyond its cap-to-baseline box: the font's ascent above the cap top
// and its descent below the baseline.
const ABOVE_CAP = `${UI_FONT_FACE.ascent - UI_FONT_FACE.capHeight}em`;
const BELOW_BASELINE = `${UI_FONT_FACE.descent}em`;
// A glyph size at the well's scale.
const scaled = (size: number) => `calc(${units(size)} * var(--glyph-scale,1))`;

export const STATION_STYLE = `
/* A Station page fills the room its Kit card leaves the body, so its own lists scroll in it. */
${PAGE_CONTENT}{
  align-items:stretch;
  box-sizing:border-box;
  height:100%;
  min-height:0;
  padding-block-end:${units(STATION_FOOTER.bodyInset)}
}
/* A Talk action's hit area already reserves part of the space above the stroke. */
${PAGE_CONTENT}:has(> .ada-station-talk){
  padding-block-end:${units(STATION_FOOTER.bodyInset - STORY_HIT)}
}
${PAGE_CONTENT} > :is(.ada-station-talk,.ada-station-panes){
  flex:1 1 0
}
/* The panel keeps STORY_HIT below its bottom-anchored action, so the action's press area stays
   inside the body and the body never scrolls for it. */
${TALK_PANEL}{
  position:static;
  transform:none;
  display:flex;
  width:100%;
  min-height:0;
  max-height:none;
  padding:0 0 ${units(STORY_HIT)};
  flex-direction:column;
  gap:${units(SPACING.gap)}
}
/* Keep linear navigation above the footer. Forks reserve a column for each scroll region. */
${TALK_ACTIONS}{
  flex:none;
  min-width:0
}
${TALK_ACTIONS}:not(:has(> :not([hidden]))){
  display:none
}
${TALK_ACTIONS}:not(:has(> .ada-story-choices:not([hidden])))::before{
  content:none
}
${TALK_FORK}{
  flex-direction:row;
  column-gap:${units(STORY_PANEL.columnGap)}
}
${TALK_FORK} > .ada-story-copy{
  min-inline-size:min-content
}
${TALK_FORK} > .ada-story-choice-column{
  flex:0 1 max-content
}
${TALK_ACTIONS} > .ada-story-choices{
  overflow-x:hidden;
  overscroll-behavior:contain;
  padding-block:${units(SPACING.gap)}
}
/* The vertical stack shares its widest choice's width, independently of the pager. */
${TALK_FORK} .ada-story-choices{
  align-self:flex-start;
  width:max-content;
  max-width:100%
}
/* The absolutely placed pager contributes its measured natural row to the column. */
${TALK_FORK} .ada-dialogue-controls{
  width:auto;
  contain:inline-size;
  contain-intrinsic-inline-size:var(--ada-dialogue-pager-width,0px)
}
${TALK_FORK} .ada-dialogue-controls[data-ui-action-axis=row] > .ada-footer-face[data-dialogue-edge=end]{
  left:auto;
  right:0
}
${TALK_ACTIONS} .ui-control-label{
  overflow-wrap:anywhere;
  white-space:normal
}
/* The shared balances, the start content in each Station page's Kit header. */
.ada-controls .ada-station-balances{
  display:flex;
  gap:${units(SPACING.gap)};
  font:${font(TYPE.label)}
}
.ada-controls .ada-station-balances > span{
  display:flex;
  align-items:center;
  gap:${units(BALANCE.markGap)}
}
.ada-controls .ada-station-balances > span::before{
  content:"";
  width:${units(BALANCE.icon)};
  height:${units(BALANCE.icon)};
  background:url('${uiIconUrl("icon-stardust-20")}') center / 100% 100% no-repeat
}
.ada-controls .ada-station-balances [data-balance=ore]::before{
  background-image:url('${uiIconUrl("icon-ore-20")}')
}
/* The stroke is separate from its clearance and from the footer's card-frame inset. */
${PAGE_FOOTER}::before{
  content:"";
  position:absolute;
  left:0;
  right:0;
  top:${units(-STATION_FOOTER.separatorOffset)};
  border-top:${units(FRAME_LINE)} solid ${COLOURS.cardRim};
  pointer-events:none
}
/* Station text actions already paint focus on the native button face. */
.ada-controls :is(.ada-station-footer,[data-station-confirm])
  :is([data-action=open-talk],[data-action=open-shop],[data-action=open-jobs],[data-action=open-exchange],
    [data-action=undock],[data-action=confirm-cancel],[data-action=confirm-buy],
    [data-action=drop-cancel],[data-action=drop-confirm]):focus-visible
  > .ui-button-face{
  background-color:transparent;
  color:inherit;
  forced-color-adjust:inherit
}
/* Keyboard focus tints the face while keeping the ordinary button slices. */
.ada-controls .ada-station-footer .ada-button:focus-visible{
  outline:none;
  box-shadow:none
}
.ada-controls .ada-station-footer .ada-button:focus-visible:where(:not(:disabled,[aria-disabled=true])){
  --ada-station-footer-face:${TEXT_TOKENS.label};
  --ada-station-footer-ink:${TEXT_TOKENS.buttonLabel};
  color:var(--ada-station-footer-ink);
  background-image:linear-gradient(var(--ada-station-footer-face),var(--ada-station-footer-face));
  background-clip:padding-box;
  border-image-slice:${TILE_SLICE}
}
/* The current page has a flat face and a single stripe along its bottom edge. */
.ada-controls .ada-station-footer .ada-button[aria-current=page]:where(:not(:disabled,[aria-disabled=true])){
  --ada-station-footer-face:${BUTTON_FACE.disabled};
  --ada-station-footer-ink:${TEXT_TOKENS.label};
  --ada-station-footer-underline:${BUTTON_FACE.primary};
  --ada-station-footer-underline-height:${units(CURRENT_PAGE_STRIPE.rest)};
  color:var(--ada-station-footer-ink);
  border-color:transparent;
  border-image-source:none;
  background:linear-gradient(var(--ada-station-footer-underline),var(--ada-station-footer-underline))
    left bottom / 100% var(--ada-station-footer-underline-height) no-repeat var(--ada-station-footer-face);
  background-origin:border-box
}
.ada-controls .ada-station-footer .ada-button[aria-current=page]:focus-visible{
  --ada-station-footer-underline:${TEXT_TOKENS.label};
  --ada-station-footer-underline-height:${units(CURRENT_PAGE_STRIPE.focused)}
}
@media (forced-colors:active){
  .ada-controls .ada-station-footer .ada-button:is(
    [aria-current=page],:focus-visible
  ):where(:not(:disabled,[aria-disabled=true])){
    forced-color-adjust:none
  }
  .ada-controls .ada-station-footer .ada-button:focus-visible{
    --ada-station-footer-face:Highlight;
    --ada-station-footer-ink:HighlightText
  }
  .ada-controls .ada-station-footer .ada-button[aria-current=page]{
    --ada-station-footer-face:ButtonFace;
    --ada-station-footer-ink:ButtonText;
    --ada-station-footer-underline:Highlight
  }
  .ada-controls .ada-station-footer .ada-button[aria-current=page]:focus-visible{
    --ada-station-footer-face:Highlight;
    --ada-station-footer-ink:HighlightText;
    --ada-station-footer-underline:HighlightText
  }
}
${STOCK}{
  overflow:hidden
}
${STOCK} h3{
  flex:none;
  color:${TEXT_TOKENS.label}
}
/* Shop measures the stock space left below its heading in both panes. Use the longest pane's
   count for both, so the rows still align and the shorter pane keeps its spare space. */
${STOCK} .ada-station-panes > section{
  display:flex;
  flex-direction:column;
  min-height:0
}
${STOCK} .ada-stock-rows{
  flex:1 1 0;
  min-height:0;
  align-content:start;
  container-type:size;
  overflow-y:auto;
  overscroll-behavior:contain
}
${STOCK_TILE}{
  --ada-stock-row-height:max(${pixels(SHOP_STOCK_MIN_TARGET_CSS_PX)},min(${units(PANE_ROW_HEIGHT)},calc(
    (100cqb - (var(--ada-shop-stock-count) - 1) * ${units(SPACING.rowGap)}) /
    var(--ada-shop-stock-count)
  )));
  --ada-stock-row-trim:max(0px,calc(${units(PANE_ROW_HEIGHT)} - var(--ada-stock-row-height)));
  --ada-stock-well:max(0px,calc(${units(PANE_WELL)} - var(--ada-stock-row-trim)));
  --ada-stock-name-pitch:min(${units(TYPE.body.lineHeight - SPACING.rowGap)},max(0px,calc(
    (var(--ada-stock-row-height) - ${units(SPACING.rowGap)}) / 2
  )));
  height:var(--ada-stock-row-height);
  min-width:${pixels(SHOP_STOCK_MIN_TARGET_CSS_PX)}
}
${STOCK_TILE} .ada-well,
${STOCK_TILE} .ada-glyph-swatch{
  width:var(--ada-stock-well);
  height:var(--ada-stock-well)
}
${STOCK_TILE} .ada-shop-name{
  font-size:min(${units(TYPE.body.size)},calc(var(--ada-stock-row-height) / 2));
  line-height:var(--ada-stock-name-pitch);
  row-gap:max(0px,calc(var(--ada-stock-name-pitch) - 1cap))
}
${STOCK_TILE} .ada-price{
  height:max(0px,calc(${units(SHOP_ROW.pill.pill.height)} - var(--ada-stock-row-trim)))
}
/* Two panes share the inner width around the divider band. A single Jobs pane fills it. */
${PAGE_CONTENT} > .ada-station-panes{
  min-height:0;
  width:100%;
  display:grid;
  grid-template-columns:repeat(2,minmax(0,1fr));
  grid-template-columns:${PANE} minmax(0,1fr);
  grid-template-rows:minmax(0,1fr);
  align-items:stretch;
  gap:${units(DIVIDER_CLEARANCE)}
}
${ACTIVITY_BOARD}{
  grid-template-columns:clamp(${PANE}, ${units(JOB_ACTIVITY_PANE)},
    calc(100% - ${units(dividerBandSize(FRAME_LINE) + PROJECT_PANE_MIN)})) minmax(0,1fr)
}
${PAGE_CONTENT} > .ada-station-panes[data-panes="1"]{
  grid-template-columns:minmax(0,1fr);
  gap:0
}
.ada-controls .ada-station-panes h3{
  margin:0 0 ${units(SPACING.gap)};
  font:${font(TYPE.label)}
}
/* Keep Jobs and Projects buttons full height. Use remaining space for heading and row gaps. */
${JOB_PANES}{
  container-type:size
}
${JOB_PANES} > section{
  display:flex;
  flex-direction:column;
  min-height:0;
  --jobs-intervals:max(1,var(--ada-station-job-count) - 1);
  --jobs-decoration:calc(100cqb - var(--ada-station-job-count) * ${units(PANE_ROW_HEIGHT)});
  --jobs-heading-line:clamp(${units(TYPE.label.size)},
    calc(var(--jobs-decoration) - ${units(SPACING.rowGap)} - var(--jobs-intervals) * ${units(WHOLE_PX)}),
    ${units(TYPE.label.lineHeight)});
  --jobs-heading-gap:min(
    clamp(${units(SPACING.rowGap)},
      calc(var(--jobs-decoration) - var(--jobs-heading-line) - var(--jobs-intervals) * ${units(SPACING.rowGap)}),
      ${units(SPACING.gap)}),
    max(${units(WHOLE_PX)},
      calc(var(--jobs-decoration) - var(--jobs-heading-line) - var(--jobs-intervals) * ${units(WHOLE_PX)})))
}
${JOB_PANES} h3{
  flex:none;
  margin-bottom:var(--jobs-heading-gap);
  line-height:var(--jobs-heading-line)
}
${JOB_PANE_LIST}{
  align-content:start;
  flex:1 1 auto;
  min-height:0;
  overflow-y:auto;
  overscroll-behavior:contain;
  row-gap:clamp(${units(WHOLE_PX)},
    calc((var(--jobs-decoration) - var(--jobs-heading-line) - var(--jobs-heading-gap)) / var(--jobs-intervals)),
    ${units(SPACING.rowGap)})
}
.ada-controls .ada-station-pane-hint{
  display:inline-flex;
  align-items:center;
  margin-inline-start:${units(BALANCE.markGap)};
  font:${font({ ...TYPE.count, weight: TYPE.body.weight })};
  color:${TEXT_TOKENS.rowSupporting};
  white-space:nowrap
}
.ada-controls .ada-station-pane-hint::before{
  content:"("
}
.ada-controls .ada-station-pane-hint::after{
  content:")";
  padding-inline-start:${units(TYPE.count.size + PANE_HINT_GLYPH_GAP)};
  background:url('${uiIconUrl("icon-stardust-20")}') ${units(PANE_HINT_GLYPH_GAP)} center /
    ${units(TYPE.count.size)} ${units(TYPE.count.size)} no-repeat;
  image-rendering:pixelated
}
.ada-controls .ada-station-panes > section{
  min-width:0
}
.ada-controls .ada-station-panes > section + section{
  border-left:${units(FRAME_LINE)} solid ${COLOURS.cardRim};
  padding-left:${units(DIVIDER_CLEARANCE)}
}
.ada-controls .ada-station-panes .ada-shop-row{
  width:100%;
  height:${units(PANE_ROW_HEIGHT)};
  min-height:0
}
/* Each name line is trimmed to its ink, from the cap top to the alphabetic baseline, and the lines
   keep their pitch, so the row centres the text's ink on its face (art/layout.md "Shop item
   row"). Each line ends in an ellipsis at the text column's edge; its clip box reaches the font's
   ascent above the cap top and its descent below the baseline, so no glyph is cut, and margins of
   the same size keep the lines' places. */
.ada-controls .ada-station-panes .ada-shop-name{
  line-height:${units(TYPE.body.lineHeight - SPACING.rowGap)};
  row-gap:calc(${units(TYPE.body.lineHeight - SPACING.rowGap)} - 1cap);
  overflow-wrap:normal
}
.ada-controls .ada-station-panes .ada-shop-name > span{
  text-box:trim-both cap alphabetic;
  padding-block:${ABOVE_CAP} ${BELOW_BASELINE};
  margin-block:calc(-1 * ${ABOVE_CAP}) calc(-1 * ${BELOW_BASELINE});
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap
}
/* Let Projects use its spare height when the activity's title takes a wider Jobs pane. */
${ACTIVITY_BOARD} .ada-station-projects .ada-shop-row{
  height:auto;
  min-height:${units(PANE_ROW_HEIGHT)}
}
${ACTIVITY_BOARD} .ada-station-projects .ada-shop-name > span{
  overflow:visible;
  overflow-wrap:anywhere;
  text-overflow:clip;
  white-space:normal
}
/* Locked ammo keeps its pack size and requirement together beneath its name. */
.ada-controls [data-shop-stock] .ada-shop-row[data-requires-weapon] .ada-shop-name{
  grid-template-columns:max-content minmax(0,1fr);
  column-gap:${units(SPACING.markGap)}
}
.ada-controls [data-shop-stock] .ada-shop-row[data-requires-weapon] .ada-shop-name > :first-child{
  grid-column:1/-1
}
.ada-controls .ada-job-list .ada-shop-row .ada-well,
.ada-controls .ada-station-projects .ada-shop-row .ada-well{
  border-color:var(--station-task-accent)
}
.ada-controls .ada-station-panes .ada-well{
  width:${units(PANE_WELL)};
  height:${units(PANE_WELL)}
}

.ada-controls .ada-station-talk .ada-story-tab{
  width:fit-content;
  max-width:100%;
  height:auto;
  white-space:normal;
  overflow-wrap:anywhere
}

.ada-controls .ada-exchange{
  display:grid;
  gap:${units(SPACING.gap)};
  max-width:100%;
  text-align:left
}
.ada-controls .ada-exchange-row{
  display:grid;
  grid-template-columns:minmax(0,1fr) auto;
  align-items:center;
  column-gap:${units(BUTTON_GAP)};
  padding-inline:${units(SPACING.gap)} ${units(BUTTON_GAP)};
  background:${UNLISTED_COLOURS.panelFace};
  border:${slice(FRAME_LINE)} solid ${UNLISTED_COLOURS.exchangeRowEdge}
}
.ada-controls .ada-exchange-summary{
  container:ada-exchange-summary / inline-size;
  display:grid;
  grid-template-columns:minmax(0,1fr) max-content;
  align-items:center;
  column-gap:${units(SPACING.gap)};
  font-size:${units(TYPE.body.size)}
}
.ada-controls .ada-exchange-summary > h3{
  grid-column:1/-1;
  margin:0;
  font:${font(TYPE.label)};
  text-align:center
}
.ada-controls .ada-exchange-rate{
  grid-column:1/-1;
  display:flex;
  justify-content:center;
  font:${font(TYPE.body)}
}
.ada-controls .ada-exchange-rate-visual{
  display:inline-flex;
  flex-wrap:wrap;
  align-items:center;
  justify-content:center;
  column-gap:${units(BALANCE.markGap)}
}
/* At 226 logical px both summaries fit their heading, icons, rate and one gap. */
@container ada-exchange-summary (width >= 14.125em){
  .ada-controls .ada-exchange-summary > h3{
    grid-column:1;
    text-align:start
  }
  .ada-controls .ada-exchange-rate{
    grid-column:2;
    justify-content:flex-end
  }
}
.ada-controls .ada-exchange-amount{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:${units(BALANCE.markGap)}
}
${EXCHANGE_DISABLED}{
  color:${TEXT_TOKENS.label};
  background:${UNLISTED_COLOURS.unavailableFace};
  border-color:${UNLISTED_COLOURS.unavailableFace};
  border-image-source:none
}
${EXCHANGE_ENABLED_FOCUS}{
  --ada-exchange-focus-face:${TEXT_TOKENS.label};
  color:${TEXT_TOKENS.buttonLabel};
  background-image:linear-gradient(var(--ada-exchange-focus-face),var(--ada-exchange-focus-face)),none;
  background-clip:padding-box,border-box;
  border-image-slice:${TILE_SLICE};
  outline:none;
  box-shadow:none
}
${EXCHANGE_DISABLED}:focus-visible{
  color:${TEXT_TOKENS.title};
  text-decoration:underline
}
@media (forced-colors:active){
  ${EXCHANGE_DISABLED}{
    color:GrayText;
    background:ButtonFace;
    border-color:ButtonFace
  }
  ${EXCHANGE_ENABLED_FOCUS}{
    forced-color-adjust:none;
    --ada-exchange-focus-face:Highlight;
    color:HighlightText;
    background-color:ButtonFace
  }
  ${EXCHANGE_DISABLED}:focus-visible{
    color:ButtonText
  }
}
.ada-controls .ada-exchange-icon{
  width:${units(BALANCE.icon)};
  height:${units(BALANCE.icon)};
  flex:none;
  image-rendering:pixelated
}
.ada-controls .ada-exchange p{
  overflow-wrap:anywhere
}

.ada-controls .ada-balance,
.ada-controls .ada-confirm-price,
.ada-controls .ada-confirm-stardust-amount{
  font:${font(TYPE.label)};
  color:${TEXT_TOKENS.label}
}
.ada-controls .ada-balance,
.ada-controls .ada-confirm-price{
  display:flex;
  align-items:center;
  justify-content:center;
  gap:${units(BALANCE.markGap)}
}
.ada-controls .ada-confirm-stardust-amount{
  display:block;
  text-align:center
}
.ada-controls .ada-confirm-stardust-amount .ada-dialogue-inline > img{
  width:${units(BALANCE.icon)};
  height:${units(BALANCE.icon)};
  margin-inline-end:${units(BALANCE.markGap)};
  vertical-align:middle;
  image-rendering:pixelated
}
.ada-controls .ada-balance{
  height:${units(BALANCE.line)}
}
.ada-controls .ada-confirm-price{
  font:${font(CONFIRM_ITEM.price.text)}
}
.ada-controls .ada-balance::before,
.ada-controls .ada-confirm-price::before{
  content:"";
  flex:none;
  width:${units(BALANCE.icon)};
  height:${units(BALANCE.icon)};
  background:url('${uiIconUrl("icon-stardust-20")}') 0 0 / 100% 100% no-repeat;
  image-rendering:pixelated
}

.ada-controls .ada-confirm-stardust-spoken,
.ada-controls .ada-exchange-rate-spoken,
.ada-controls .ada-exchange [data-exchange-affordability]{
  position:absolute;
  white-space:nowrap;
  clip-path:inset(50%)
}

.ada-controls [data-station-confirm] .ada-detail-header>span:last-child{
  min-width:0;
  text-align:start;
  text-wrap:pretty
}
.ada-controls .ada-card .ada-confirm-emphasis{
  color:${TEXT_TOKENS.label}
}
.ada-controls .ada-card .ada-confirm-reason{
  color:${COLOURS.unavailableReason}
}
/* Keep the label gray between refusal flashes and mark keyboard focus on the label. */
${CONFIRM_DISABLED}:not([data-ui-refusal-red]) .ui-control-label{
  color:${TEXT_TOKENS.disabledLabel}
}
${CONFIRM_DISABLED}:focus-visible .ui-control-label{
  text-decoration:underline
}
@media (forced-colors:active){
  ${CONFIRM_DISABLED}:not([data-ui-refusal-red]) .ui-control-label{
    color:GrayText;
    forced-color-adjust:none
  }
}

/* An item row: a ui-button-tile at the action height; the whole row is one control. */
.ada-controls .ada-shop-row{
  position:relative;
  box-sizing:border-box;
  width:max-content;
  height:${units(SHOP_ROW.height)};
  min-width:0;
  min-height:${units(SHOP_ROW.height)};
  margin:0;
  padding:0 ${ROW_SIDE} ${NORMAL_BOTTOM};
  display:flex;
  align-items:center;
  gap:${units(SHOP_ROW.nameGap)};
  font:${font(TYPE.body)};
  text-align:left;
  color:${TEXT_TOKENS.label};
  background:${COLOURS.tileFace};
  border-style:solid;
  border-color:${COLOURS.tileFace} ${COLOURS.tileFace} ${COLOURS.disabledFace};
  border-width:${TILE_WIDTHS};
  border-radius:0;
  border-image:var(${buttonProperty("ui-button-tile", "normal")}) ${TILE_SLICE} fill / ${TILE_WIDTHS};
  image-rendering:pixelated;
  cursor:pointer;
  pointer-events:auto;
  scroll-margin:${units(FOCUS_RING.outset)}
}
/* A natively disabled row, an owned project, is a status row on the enabled face at full opacity
   (art/controls.md "Disabled states"). */
.ada-controls .ada-shop-row:disabled{
  cursor:default
}
/* In forced colors an unavailable row's every line takes GrayText at rest, never another system
   colour; focus draws its own face below. */
@media (forced-colors:active){
  .ada-controls .ada-shop-row[data-state=unaffordable]:not(:focus-visible),
  .ada-controls .ada-shop-row[data-state=unaffordable]:not(:focus-visible) *{
    color:GrayText
  }
}
.ada-controls .ada-shop-row:active:not([data-state=unaffordable]){
  border-image-source:var(${buttonProperty("ui-button-tile", "pressed")})
}
.ada-controls .ada-shop-row:active:not([data-state=unaffordable]) > *{
  translate:0 ${units(TEXT_BUTTON.pressedSink)}
}
/* Unaffordable: the flat disabled frame over the full height, still focusable and pressable. */
.ada-controls .ada-shop-row[data-state=unaffordable]{
  padding:${FLAT_TOP} ${ROW_SIDE} 0;
  color:${TEXT_TOKENS.rowDisabled};
  background:${COLOURS.disabledFace};
  border-color:${COLOURS.disabledFace};
  border-image-source:var(${buttonProperty("ui-button-tile", "disabled")});
  cursor:default
}
/* Colour the face for focus, a held job or installed paint. Keep the tile's edges, lip and pressed art. */
${TILE_ROW}[data-state=inUse]{
  --ada-tile-state-face:${COLOURS.navy};
  --ada-tile-state-ink:${TEXT_TOKENS.label}
}
${TILE_ROW}:focus-visible{
  --ada-tile-state-face:${TEXT_TOKENS.label};
  --ada-tile-state-ink:${TEXT_TOKENS.buttonLabel};
  outline:none;
  box-shadow:none
}
${TILE_ROW}[data-state=inUse]:focus-visible{
  --ada-tile-state-face:${TEXT_TOKENS.supporting}
}
${TILE_ROW}[data-state=unaffordable]:focus-visible{
  --ada-tile-state-face:${UNLISTED_COLOURS.unavailableFace};
  --ada-tile-state-ink:${TEXT_TOKENS.title}
}
${TILE_FACE}{
  background-color:var(--ada-tile-state-face);
  background-clip:padding-box;
  border-image-slice:${TILE_SLICE}
}
/* Held jobs match the flat busy rows' visible face and text insets. */
${HELD_JOB_ROW}{
  outline:${units(FRAME_LINE)} solid ${TASK_COLORS.story}
}
${HELD_JOB_ROW}:not(:active){
  padding:${FLAT_TOP} ${ROW_SIDE} 0;
  background-clip:border-box;
  border-color:transparent;
  border-image-source:none
}
${TILE_FACE} :is(.ada-shop-name,.ada-shop-level,.ada-owned){
  color:var(--ada-tile-state-ink)
}
${TILE_ROW}[data-ui-refusal-red] :is(.ada-shop-name,.ada-shop-level){
  color:inherit
}
${TILE_ROW}:focus-visible:active:not([data-state=unaffordable]) .ada-shop-name{
  color:${TEXT_TOKENS.title}
}
@media (forced-colors:active){
  ${TILE_FACE}{
    forced-color-adjust:none
  }
  ${TILE_ROW}[data-state=inUse]{
    --ada-tile-state-face:ButtonText;
    --ada-tile-state-ink:ButtonFace
  }
  ${TILE_ROW}:focus-visible{
    --ada-tile-state-face:Highlight;
    --ada-tile-state-ink:HighlightText
  }
  ${TILE_ROW}[data-state=inUse]:focus-visible{
    --ada-tile-state-face:HighlightText;
    --ada-tile-state-ink:Highlight
  }
  ${TILE_ROW}[data-state=unaffordable]:focus-visible{
    --ada-tile-state-face:color-mix(in srgb,ButtonFace 75%,ButtonText);
    --ada-tile-state-ink:ButtonText
  }
}

/* The item well: an ink edge with clear corner pixels, a navy face; glyphs centre in it. */
.ada-controls .ada-well{
  flex:none;
  box-sizing:border-box;
  width:${units(SHOP_ROW.well)};
  height:${units(SHOP_ROW.well)};
  display:grid;
  place-items:center;
  background:${COLOURS.navy};
  border:${units(SHOP_ROW.wellEdge)} solid ${COLOURS.ink};
  border-radius:${units(SHOP_ROW.wellEdge)};
  color:${TEXT_TOKENS.label}
}
.ada-controls [data-state=unaffordable] .ada-well{
  background:${COLOURS.disabledFace};
  color:${TEXT_TOKENS.disabledLabel}
}
.ada-controls .ada-well:has(> .ada-shop-tier-pips){
  position:relative
}
.ada-controls .ada-shop-tier-pips{
  position:absolute;
  inset-inline:0;
  bottom:${units(TIER_PIP.outline)};
  display:flex;
  justify-content:center;
  gap:${units(TIER_PIP.pitch - TIER_PIP.size)};
  pointer-events:none
}
.ada-controls .ada-shop-tier-pips > span{
  width:${units(TIER_PIP.size)};
  height:${units(TIER_PIP.size)};
  border-radius:50%;
  background:var(--shop-tier-colour);
  box-shadow:0 0 0 ${units(TIER_PIP.outline)} ${COLOURS.ink}
}
.ada-controls [data-state=unaffordable] .ada-shop-tier-pips > span{
  background:currentColor
}
@media (forced-colors:active){
  .ada-controls .ada-shop-tier-pips > span{
    forced-color-adjust:none;
    background:ButtonText;
    box-shadow:0 0 0 ${units(TIER_PIP.outline)} ButtonFace
  }
  .ada-controls [data-state=unaffordable] .ada-shop-tier-pips > span{
    background:GrayText
  }
}

/* Row glyphs share their authored display slot. */
.ada-controls .ada-glyph{
  width:${scaled(SHOP_ROW.glyph.icon)};
  height:${scaled(SHOP_ROW.glyph.icon)}
}
/* Multicolour glyphs use the supplied SVG for each state. */
.ada-controls .ada-glyph-state-vector{
  background:var(--state-icon) 0 0 / 100% 100% no-repeat;
  image-rendering:auto
}
.ada-controls [data-state=unaffordable] .ada-glyph-state-vector{
  background-image:var(--state-icon-disabled)
}
.ada-controls .ada-glyph-vector{
  background:var(--icon) 0 0 / 100% 100% no-repeat;
  image-rendering:auto
}
.ada-controls [data-station-confirm] [data-state=unaffordable] .ada-glyph-vector{
  background:currentColor;
  mask:var(--icon) center / 100% 100% no-repeat
}
.ada-controls .ada-glyph-mask{
  background:currentColor;
  mask:var(--icon) center / 100% 100% no-repeat
}
@media (forced-colors:active){
  .ada-controls .ada-glyph-mask{
    background:ButtonText;
    forced-color-adjust:none
  }
  .ada-controls [data-state=unaffordable] .ada-glyph-mask,
  .ada-controls [data-station-confirm] [data-state=unaffordable] .ada-glyph-vector{
    background:GrayText;
    forced-color-adjust:none
  }
}
.ada-controls .ada-glyph-upgrade{
  position:relative;
  width:${scaled(SHOP_ROW.glyph.upgrade)};
  height:${scaled(SHOP_ROW.glyph.upgrade)}
}
.ada-controls .ada-glyph-upgrade > .ada-glyph{
  position:absolute;
  left:0;
  top:${scaled(SHOP_ROW.upgrade.weaponY)}
}
.ada-controls .ada-glyph-badge{
  position:absolute;
  left:${scaled(SHOP_ROW.upgrade.badgeX)};
  top:0;
  width:${scaled(SHOP_ROW.upgrade.badge)};
  height:${scaled(SHOP_ROW.upgrade.badge)};
  background:url('${uiIconUrl("icon-shop-upgrade-badge")}') 0 0 / 100% 100% no-repeat;
  image-rendering:auto
}
.ada-controls [data-state=unaffordable] .ada-glyph-badge{
  background-image:url('${uiIconUrl("icon-shop-upgrade-badge-disabled")}')
}
.ada-controls .ada-glyph-swatch{
  width:${units(SHOP_ROW.glyph.swatch)};
  height:${units(SHOP_ROW.glyph.swatch)};
  background:var(--icon) 0 0 / 100% 100% no-repeat;
  image-rendering:pixelated;
  forced-color-adjust:none
}
/* An unavailable paint takes the Disabled mark as mask ink, like every other row glyph. */
.ada-controls [data-state=unaffordable] .ada-glyph-swatch{
  background:currentColor;
  mask:var(--icon) 0 0 / 100% 100% no-repeat
}
@media (forced-colors:active){
  .ada-controls [data-state=unaffordable] .ada-glyph-swatch{
    background:GrayText
  }
}

.ada-controls .ada-shop-name{
  flex:1;
  min-width:0;
  display:grid;
  line-height:${units(SHOP_ROW.nameLine)};
  white-space:normal;
  overflow-wrap:anywhere
}
.ada-controls .ada-shop-level{
  color:${TEXT_TOKENS.rowSupporting}
}
.ada-controls [data-state=unaffordable] .ada-shop-level{
  color:${TEXT_TOKENS.rowDisabled}
}
/* Repeatable sits beside the activity name, leaving the whole next line for its goal. */
.ada-controls .ada-job-title{
  display:flex;
  align-items:center;
  gap:${units(SPACING.gap)}
}
.ada-controls .ada-job-title-label{
  min-width:0;
  overflow:hidden;
  text-overflow:ellipsis
}
.ada-controls .ada-job-title>.ada-repeatable{
  flex:none;
  line-height:inherit;
  --ada-repeat-icon:${TEXT_TOKENS.label}
}
.ada-controls [data-state=unaffordable] .ada-job-title>.ada-repeatable,
${TILE_FACE} .ada-job-title>.ada-repeatable{
  --ada-repeat-icon:currentColor
}

.ada-controls .ada-shop-slot{
  flex:none;
  display:flex;
  justify-content:flex-end
}
.ada-controls .ada-price{
  box-sizing:border-box;
  height:${units(SHOP_ROW.pill.pill.height)};
  padding:0 ${units(PILL.padding)};
  display:flex;
  align-items:center;
  justify-content:center;
  gap:${units(SHOP_ROW.markGap)};
  border-radius:${units(PILL.radius)};
  background:${COLOURS.ink};
  font:${font(PILL.text)};
  color:${TEXT_TOKENS.label};
  white-space:nowrap
}
/* The row's disabled text colour, which the refusal cue tints red with the name. */
.ada-controls [data-state=unaffordable] .ada-price{
  color:inherit
}
.ada-controls .ada-price::before{
  content:"";
  flex:none;
  width:${units(SHOP_ROW.pill.icon)};
  height:${units(SHOP_ROW.pill.icon)};
  background:url('${uiIconUrl("icon-stardust-20")}') 0 0 / 100% 100% no-repeat;
  image-rendering:pixelated
}
.ada-controls .ada-owned{
  display:flex;
  align-items:center;
  gap:${units(SHOP_ROW.markGap)};
  font:${font(TYPE.label)};
  color:${TEXT_TOKENS.rowSupporting};
  white-space:nowrap
}
.ada-controls [data-state=inUse] .ada-owned{
  color:${TEXT_TOKENS.label}
}
.ada-controls .ada-owned::before{
  content:"";
  flex:none;
  width:${units(SHOP_ROW.check.width)};
  height:${units(SHOP_ROW.check.height)};
  background:url('${uiIconUrl("icon-shop-check")}') 0 0 / 100% 100% no-repeat;
  image-rendering:auto
}

.ada-controls :is(.ada-job-list,.ada-station-projects,.ada-stock-rows){
  display:grid;
  gap:${units(SPACING.rowGap)}
}

`;
