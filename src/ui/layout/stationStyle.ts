import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { buttonSkinProperty } from "@andornaut/game-kit/runtime/web/ui/dom/buttonSkin";

import { uiIconUrl } from "../../data/uiIconUrl.ts";
import {
  BUTTON_FACE,
  BUTTON_SLICE,
  CARD_CONTENT,
  COLOURS,
  FOCUS_RING,
  font,
  FRAME_LINE,
  PILL,
  slice,
  SPACING,
  TEXT_BUTTON,
  TEXT_TOKENS,
  TYPE,
  UI_FONT_FACE,
  units,
  UNLISTED_COLOURS,
} from "./core/index.ts";
import { actionWarningGlyphStyle, noEntryGlyphStyle } from "./noEntryGlyph.ts";
import { BALANCE, CONFIRM_ITEM, PROJECT_FRIEND, SHOP_ROW } from "./shopCard.ts";
import { STATION_FOOTER, STATION_NOTICE } from "./stationCard.ts";

const { bottom, left, right, top } = BUTTON_SLICE;
const PANE_HINT_GLYPH_GAP = 2;
const CONFIRM_DISABLED = ".ada-controls [data-station-confirm] .ada-button[aria-disabled=true]";
const EXCHANGE_AMOUNT = ".ada-controls .ada-exchange .ada-button.ada-exchange-amount";
const EXCHANGE_DISABLED = `${EXCHANGE_AMOUNT}[aria-disabled="true"]`;

const TILE_SLICE = `${top} ${right} ${bottom} ${left}`;
const TILE_WIDTHS = `${slice(top)} ${slice(right)} ${slice(bottom)} ${slice(left)}`;
const ROW_SIDE = units(SHOP_ROW.inset);
// A Station page's Kit content box, outranking the shared Kit card content rules (modal/style.ts).
const PAGE_CONTENT =
  ".ada-controls [data-station] .ada-card.ada-station-page > .ui-modal-body > .ui-modal-content";
// Pane tracks round down to whole logical px.
const WHOLE_PX = 1;
// The left pane takes half the width left after the rule and its perpendicular clearance.
const PANE = `round(down,calc((100% - ${units(dividerBandSize(FRAME_LINE))}) / 2),${units(WHOLE_PX)})`;
// The keeper's line and Talk's choices in the Station card's Kit body.
const TALK_PANEL = `${PAGE_CONTENT} > .ada-station-talk`;
// Each Station page's pinned Kit footer slot.
const PAGE_FOOTER = ".ada-controls [data-station] .ada-station-page > .ui-modal-footer";
const STOCK = `${PAGE_CONTENT}[data-shop-stock]`;
// The Jobs and Projects pages' one full-width pane, and the Shop's two.
const BOARD = `${PAGE_CONTENT} > .ada-station-board`;
const PANES = ".ada-controls :is(.ada-station-panes,.ada-station-board)";
// The Shop, Jobs and Projects panes, which fit their fixed-height rows to the page's body room.
const FITTED = `${PAGE_CONTENT} > :is(.ada-station-panes,.ada-station-board)`;
const FITTED_LIST = `${FITTED} :is(.ada-job-list,.ada-station-projects,.ada-stock-rows)`;
const PANE_ROW_HEIGHT = SHOP_ROW.height - SPACING.gap;
const PANE_WELL = SHOP_ROW.well - SPACING.rowGap;
const PANE_LINE = TYPE.body.lineHeight - SPACING.rowGap;
// Match the compact Shop and Jobs gap, snapped like the tile edges.
const STATION_ROW_GAP = slice(WHOLE_PX);
const STATION_ROW_LIST =
  ".ada-controls :is(.ada-job-list,.ada-station-projects,.ada-stock-rows,.ada-exchange-rows)";
const STATION_ROW = ":is(.ada-shop-row,.ada-exchange-row)";
const TILE_ROW = ".ada-controls .ada-shop-row";
const TILE_FACE = `${TILE_ROW}[data-state=inUse]:not([data-ui-pressed])`;
const BOARD_ACTIVE_FACE =
  `${TILE_ROW}:is(.ada-job-row[data-state=inUse],.ada-station-projects [data-state=owned])` +
  ":not([data-ui-pressed])";
const BOARD_ACTIVE_FILL = `color-mix(in srgb,${COLOURS.tileFace} 96%,${COLOURS.white})`;
// The station footer's current page stripe along its bottom edge.
const CURRENT_PAGE_STRIPE = 6;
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
${PAGE_CONTENT} > :is(.ada-station-talk,.ada-station-panes,.ada-station-board){
  flex:1 1 0
}
/* Talk's dialogue panel fills the page's body, its content flush with the body's content edges
   and no task box drawn. Its actions are standard actions whose faces are their press areas. */
${TALK_PANEL}{
  position:static;
  transform:none;
  display:flex;
  box-sizing:border-box;
  width:100%;
  min-height:0;
  max-height:none;
  padding:0;
  flex-direction:column
}
/* The choices' SPACING.gap padding top and bottom. With Previous or Next the paging row ends the
   column, SPACING.gap below that padding: three 48 rows in 176 either way (art/layout.md "Talk
   rows"). */
${TALK_PANEL} .ada-story-choices{
  overflow-x:hidden;
  overscroll-behavior-inline:contain;
  padding-block:${units(SPACING.gap)};
  row-gap:${units(SPACING.gap)}
}
${TALK_PANEL} .ada-story-choices[data-ada-paging]{
  padding-block-end:0
}
${TALK_PANEL} .ada-story-choices[data-ada-paging] > .ui-dialogue-choice-stack{
  margin-block-end:${units(SPACING.gap)}
}
${TALK_PANEL} .ada-story-choices .ui-control-label{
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
/* A payout's notice, on the page's top edge just above the Stardust balance. It draws over the
   page, stops short of the close X's press area and passes every press to the page. */
.ada-controls .ada-station-notice{
  position:absolute;
  z-index:1;
  left:${units(CARD_CONTENT.padding)};
  top:${units(STATION_NOTICE.top)};
  box-sizing:border-box;
  height:${units(STATION_NOTICE.height)};
  max-width:calc(100% - ${units(CARD_CONTENT.padding + STATION_NOTICE.closeClearance)});
  padding:0 ${units(SPACING.gap)};
  border:${units(STATION_NOTICE.outline)} solid ${COLOURS.jobOrange};
  background:${COLOURS.ink};
  color:${COLOURS.cream};
  font:${font(TYPE.label)};
  line-height:${units(STATION_NOTICE.height - 2 * STATION_NOTICE.outline)};
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap;
  pointer-events:none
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
/* The current page has a flat card face and a single stripe along its bottom edge. */
.ada-controls .ada-station-footer .ada-button[aria-current=page]:where(:not(:disabled,[aria-disabled=true])){
  --ada-station-footer-face:${COLOURS.cardFace};
  --ada-station-footer-ink:${TEXT_TOKENS.label};
  --ada-station-footer-underline:${BUTTON_FACE.primary};
  --ada-station-footer-underline-height:${units(CURRENT_PAGE_STRIPE)};
  color:var(--ada-station-footer-ink);
  border-color:transparent;
  border-image-source:none;
  background:linear-gradient(var(--ada-station-footer-underline),var(--ada-station-footer-underline))
    left bottom / 100% var(--ada-station-footer-underline-height) no-repeat var(--ada-station-footer-face);
  background-origin:border-box
}
@media (forced-colors:active){
  .ada-controls .ada-station-footer .ada-button[aria-current=page]:where(:not(:disabled,[aria-disabled=true])){
    forced-color-adjust:none;
    --ada-station-footer-face:ButtonFace;
    --ada-station-footer-ink:ButtonText;
    --ada-station-footer-underline:Highlight
  }
}
${STOCK}{
  overflow:hidden
}
${STOCK} h3{
  color:${TEXT_TOKENS.label}
}
/* The Shop's two panes share the inner width around the divider band. */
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
/* The Jobs and Projects pages each have one pane at the full inner width. */
${BOARD}{
  min-height:0;
  width:100%;
  display:grid;
  grid-template-columns:minmax(0,1fr);
  grid-template-rows:minmax(0,1fr)
}
${PANES} h3{
  margin:0 0 ${units(SPACING.gap)};
  font:${font(TYPE.label)}
}
/* Fit the heading to the room above the list. The Shop uses its longer pane's count so its
   headings align. List rows keep their own spacing and scroll when the room runs out. */
${FITTED}{
  container-type:size
}
${FITTED} > section{
  display:flex;
  flex-direction:column;
  min-height:0;
  --pane-intervals:max(1,var(--ada-station-row-count) - 1);
  --pane-decoration:calc(100cqb - var(--ada-station-row-count) * ${units(PANE_ROW_HEIGHT)});
  --pane-heading-line:clamp(${units(TYPE.label.size)},
    calc(var(--pane-decoration) - ${units(SPACING.rowGap)} - var(--pane-intervals) * ${units(WHOLE_PX)}),
    ${units(TYPE.label.lineHeight)});
  --pane-heading-gap:min(
    clamp(${units(SPACING.rowGap)},
      calc(var(--pane-decoration) - var(--pane-heading-line) - var(--pane-intervals) * ${units(SPACING.rowGap)}),
      ${units(SPACING.gap)}),
    max(${units(WHOLE_PX)},
      calc(var(--pane-decoration) - var(--pane-heading-line) - var(--pane-intervals) * ${units(WHOLE_PX)})))
}
${FITTED} h3{
  flex:none;
  margin-bottom:var(--pane-heading-gap);
  line-height:var(--pane-heading-line)
}
${FITTED_LIST}{
  align-content:start;
  flex:1 1 auto;
  min-height:0;
  overflow-y:auto;
  overscroll-behavior:contain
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
${PANES} .ada-shop-row{
  width:100%;
  height:${units(PANE_ROW_HEIGHT)};
  min-height:0
}
/* Each name line is trimmed to its ink, from the cap top to the alphabetic baseline, and the lines
   keep their pitch, so the row centres the text's ink on its face (art/layout.md "Shop item
   row"). Each line ends in an ellipsis at the text column's edge; its clip box reaches the font's
   ascent above the cap top and its descent below the baseline, so no glyph is cut, and margins of
   the same size keep the lines' places. */
${PANES} .ada-shop-name{
  line-height:${units(PANE_LINE)};
  row-gap:calc(${units(PANE_LINE)} - 1cap);
  overflow-wrap:normal
}
${PANES} .ada-shop-name > span,
${TILE_ROW} .ada-job-detail-type{
  padding-block:${ABOVE_CAP} ${BELOW_BASELINE};
  margin-block:calc(-1 * ${ABOVE_CAP}) calc(-1 * ${BELOW_BASELINE});
  overflow:hidden;
  text-overflow:ellipsis;
  white-space:nowrap
}
${TILE_ROW} :is(.ada-shop-name > span,.ada-job-detail-type,.ada-repeatable > span,.ada-shop-slot > span > span){
  text-box:trim-both cap alphabetic
}
/* Keep the intrinsic height of wrapped project tiles when the pane runs out of room.
   Both boards still use the shared compact tile and its centred face. */
${FITTED_LIST}.ada-station-projects{
  grid-auto-rows:max-content
}
/* A project row grows by one line for each wrap (art/layout.md "Job board row"). */
${BOARD} .ada-station-projects .ada-shop-row{
  height:auto;
  min-height:${units(PANE_ROW_HEIGHT)}
}
${BOARD} .ada-station-projects .ada-shop-name{
  padding-block:max(0px,calc((${units(PANE_ROW_HEIGHT - PANE_LINE)} - 1cap) / 2 - var(--ada-tile-inset)))
}
${BOARD} .ada-station-projects .ada-shop-name > span{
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
${PANES} .ada-well{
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
  column-gap:${units(SHOP_ROW.nameGap)};
  min-height:${units(PANE_ROW_HEIGHT)}
}
.ada-controls .ada-exchange-summary{
  container:ada-exchange-summary / inline-size;
  display:grid;
  grid-template-columns:minmax(0,1fr) max-content;
  align-items:center;
  column-gap:${units(SHOP_ROW.nameGap)};
  font-size:${units(TYPE.body.size)}
}
.ada-controls .ada-exchange-summary > h3{
  grid-column:1/-1;
  margin:0;
  font:${font({ ...TYPE.body, lineHeight: PANE_LINE })};
  text-align:start
}
.ada-controls .ada-exchange-rate{
  grid-column:1/-1;
  display:flex;
  margin:0;
  font:${font({ ...TYPE.body, lineHeight: PANE_LINE })}
}
.ada-controls .ada-exchange-summary :is(h3,.ada-exchange-rate-visual > span){
  text-box:trim-both cap alphabetic
}
.ada-controls .ada-exchange-rate-visual{
  display:inline-flex;
  flex-wrap:wrap;
  align-items:center;
  column-gap:${units(SHOP_ROW.markGap)}
}
/* At 226 logical px both summaries fit their heading, icons, rate and one gap. */
@container ada-exchange-summary (width >= 14.125em){
  .ada-controls .ada-exchange-summary > h3{
    grid-column:1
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
@media (forced-colors:active){
  ${EXCHANGE_DISABLED}{
    color:GrayText;
    background:ButtonFace;
    border-color:ButtonFace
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
.ada-controls .ada-confirm-stardust-amount .ada-dialogue-inline img{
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

.ada-controls .ada-confirm-stardust{
  position:relative
}
.ada-controls .ada-confirm-stardust-spoken{
  inset-block-start:0;
  inset-inline-start:0
}

.ada-controls [data-station-confirm]
.ada-detail-header>span:not(.ada-tracked-badge):is(:last-child,:has(+.ada-tracked-badge)){
  min-width:0;
  text-align:start;
  text-wrap:pretty
}
/* A project's new friend: the speaker's portrait beside its name and line (art/projects.md). */
.ada-controls .ada-friend-face{
  flex:none;
  box-sizing:content-box;
  display:grid;
  place-items:center;
  border:${units(PROJECT_FRIEND.portrait.edge)} solid ${COLOURS.ink};
  background:${PROJECT_FRIEND.portrait.face};
  image-rendering:pixelated
}
.ada-controls .ada-project-friend{
  align-self:stretch;
  display:flex;
  align-items:center;
  gap:${units(PROJECT_FRIEND.textGap)}
}
.ada-controls .ada-project-friend > .ada-friend-face{
  width:${units(PROJECT_FRIEND.portrait.slot)};
  height:${units(PROJECT_FRIEND.portrait.slot)}
}
/* A project row's face, solid grey until the project is funded. */
.ada-controls .ada-shop-row > .ada-friend-face{
  width:${units(PROJECT_FRIEND.row.art)};
  height:${units(PROJECT_FRIEND.row.art)};
  margin-inline-end:${units(PROJECT_FRIEND.row.nameGap - SHOP_ROW.nameGap)};
  filter:grayscale(1) brightness(${PROJECT_FRIEND.row.unfundedBrightness})
}
.ada-controls .ada-shop-row[data-state=owned] > .ada-friend-face{
  filter:none
}
.ada-controls .ada-project-friend > div{
  flex:1;
  min-width:0
}
.ada-controls .ada-card .ada-project-friend p{
  margin:0;
  text-align:start
}
.ada-controls .ada-card .ada-project-friend .ada-friend-line{
  font:${font(TYPE.body)};
  color:${TEXT_TOKENS.supporting}
}
.ada-controls .ada-card .ada-project-friend .ada-friend-name{
  font:${font(TYPE.label)};
  color:${TEXT_TOKENS.label}
}
.ada-controls .ada-card .ada-confirm-emphasis{
  color:${TEXT_TOKENS.label}
}
/* The confirmation notice slot shares its text style and inline glyph footprint. */
.ada-controls .ada-card :is(.ada-confirm-reason,.ada-confirm-warning){
  color:${COLOURS.cream}
}
${noEntryGlyphStyle(TYPE.body.lineHeight, ".ada-controls .ada-card .ada-confirm-reason")}
${actionWarningGlyphStyle(TYPE.body.lineHeight, ".ada-controls .ada-card .ada-confirm-warning")}
/* Keep the label gray between refusal flashes. */
${CONFIRM_DISABLED}:not([data-ui-refusal-red]) .ui-control-label{
  color:${TEXT_TOKENS.disabledLabel}
}
@media (forced-colors:active){
  ${CONFIRM_DISABLED}:not([data-ui-refusal-red]) .ui-control-label{
    color:GrayText;
    forced-color-adjust:none
  }
}

/* Every Station row uses the same tile edges and insets. Trade frames its quantity buttons
   without becoming a button itself. */
.ada-controls ${STATION_ROW}{
  --ada-tile-inset:${slice(top)};
  position:relative;
  box-sizing:border-box;
  min-width:0;
  padding:var(--ada-tile-inset) ${ROW_SIDE};
  color:${TEXT_TOKENS.label};
  background:${COLOURS.tileFace};
  border:0 solid;
  border-radius:0;
  border-image:var(${buttonSkinProperty("ui-button-tile", "normal")}) ${TILE_SLICE} fill / ${TILE_WIDTHS};
  image-rendering:pixelated
}
.ada-controls .ada-shop-row{
  width:max-content;
  height:${units(SHOP_ROW.height)};
  min-height:${units(SHOP_ROW.height)};
  margin:0;
  display:flex;
  align-items:center;
  gap:${units(SHOP_ROW.nameGap)};
  font:${font(TYPE.body)};
  text-align:left;
  cursor:pointer;
  pointer-events:auto;
  scroll-margin:${units(FOCUS_RING.outset)}
}
.ada-controls .ada-shop-row[data-ui-pressed]:not([data-state=unaffordable]){
  border-image-source:var(${buttonSkinProperty("ui-button-tile", "pressed")})
}
.ada-controls .ada-shop-row[data-ui-pressed]:not([data-state=unaffordable]) > *{
  translate:0 ${units(TEXT_BUTTON.pressedSink)}
}
/* The shared flat frame for unaffordable actions and the inactive visit receipt. */
.ada-controls .ada-shop-row:is([data-state=unaffordable],[data-state=dropped]){
  --ada-tile-inset:${slice(bottom)};
  color:${TEXT_TOKENS.rowDisabled};
  background:${COLOURS.disabledFace};
  border-color:${COLOURS.disabledFace};
  border-image-source:var(${buttonSkinProperty("ui-button-tile", "disabled")});
  cursor:default
}
/* Keep the installed paint face inside the tile slices and retain the in-use text cue. */
${TILE_ROW}[data-state=inUse]{
  --ada-tile-state-face:${COLOURS.navy};
  --ada-tile-state-ink:${TEXT_TOKENS.label}
}
${TILE_FACE}{
  background:linear-gradient(var(--ada-tile-state-face),var(--ada-tile-state-face))
    ${slice(left)} ${slice(top)} /
    calc(100% - ${slice(left)} - ${slice(right)}) calc(100% - ${slice(top)} - ${slice(bottom)})
    no-repeat;
  border-image-slice:${TILE_SLICE}
}
${TILE_FACE} :is(.ada-shop-name,.ada-shop-level,.ada-owned){
  color:var(--ada-tile-state-ink)
}
/* Active board rows fill their existing box. Jobs still use the shared tile art on press. */
${BOARD_ACTIVE_FACE}{
  /* Keep the Kit ring visible inside the board's clipped list. */
  --ui-focus-ring-edge:${units(-FOCUS_RING.outset)};
  background:${BOARD_ACTIVE_FILL};
  border-image-source:none
}
${TILE_ROW}[data-ui-refusal-red] :is(.ada-shop-name,.ada-shop-level){
  color:inherit
}
@media (forced-colors:active){
  ${TILE_FACE}{
    forced-color-adjust:none
  }
  ${TILE_ROW}[data-state=inUse]{
    --ada-tile-state-face:ButtonText;
    --ada-tile-state-ink:ButtonFace
  }
  ${BOARD_ACTIVE_FACE}{
    background:ButtonText;
    forced-color-adjust:none
  }
  ${BOARD_ACTIVE_FACE} :is(.ada-shop-name,.ada-shop-level,.ada-owned){
    color:ButtonFace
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
.ada-controls .ada-well:has(> .ada-level-pips){
  position:relative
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
.ada-controls .ada-glyph-mask{
  background:currentColor;
  mask:var(--icon) center / 100% 100% no-repeat
}
@media (forced-colors:active){
  .ada-controls .ada-glyph-mask{
    background:ButtonText;
    forced-color-adjust:none
  }
  .ada-controls [data-state=unaffordable] .ada-glyph-mask{
    background:GrayText;
    forced-color-adjust:none
  }
  /* A one-colour glyph follows the system colours. Project glyphs keep their own. */
  .ada-controls .ada-glyph-ink{
    background:ButtonText;
    mask:var(--state-icon) center / 100% 100% no-repeat;
    forced-color-adjust:none
  }
  .ada-controls [data-state=unaffordable] .ada-glyph-ink{
    background:GrayText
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
${noEntryGlyphStyle(PANE_LINE, `${STOCK} .ada-shop-reason`)}
${actionWarningGlyphStyle(PANE_LINE, ".ada-controls .ada-job-row[data-state=dropped] .ada-shop-level")}
.ada-controls [data-state=unaffordable] .ada-shop-level{
  color:${TEXT_TOKENS.rowDisabled}
}
/* In forced colors an unavailable row's every line takes GrayText, never another system colour.
   It follows the rows' own line colours, which share its specificity. */
@media (forced-colors:active){
  .ada-controls .ada-shop-row[data-state=unaffordable],
  .ada-controls .ada-shop-row[data-state=unaffordable] *{
    color:GrayText
  }
}
/* Repeatable sits beside the activity name, leaving the whole next line for its goal. */
.ada-controls .ada-job-detail{
  display:flex;
  align-items:center;
  box-sizing:content-box;
  block-size:1cap
}
/* Its trailing separator keeps the space before the mark. */
${TILE_ROW} .ada-job-detail-type{
  min-width:0;
  white-space:pre
}
.ada-controls .ada-job-detail>.ada-repeatable{
  flex:none;
  line-height:inherit;
  --ada-repeat-icon:${TEXT_TOKENS.label}
}
.ada-controls [data-state=unaffordable] .ada-job-detail>.ada-repeatable,
${TILE_FACE} .ada-job-detail>.ada-repeatable{
  --ada-repeat-icon:currentColor
}

.ada-controls .ada-shop-slot{
  flex:none;
  display:flex;
  justify-content:flex-end
}
${TILE_ROW}.ada-job-row .ada-shop-slot{
  align-items:center;
  gap:${units(SHOP_ROW.markGap)}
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

${STATION_ROW_LIST}{
  display:grid;
  align-content:start;
  row-gap:${STATION_ROW_GAP}
}
/* Mark only the shared gap so the raised tile lip and flat face keep distinct edges. */
${STATION_ROW_LIST} > ${STATION_ROW} + ${STATION_ROW}{
  box-shadow:0 calc(-1 * ${STATION_ROW_GAP}) ${COLOURS.cardRim}
}

`;
