import { cssHex, hexColour, mixRgb } from "@andornaut/game-kit/runtime/colour";
import { isNonnegativeSafeInteger } from "@andornaut/game-kit/runtime/json";
import {
  compactCount,
  type CompactCountOptions,
  groupedCount,
  signedText,
} from "@andornaut/game-kit/runtime/lines";
import { clamp, clamp01, clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";
import { frameGridOrigin } from "@andornaut/game-kit/runtime/view/pagePoint";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import { writeAttribute, writeHidden } from "@andornaut/game-kit/runtime/web/ui/dom/domWrite";
import { readFrameTurn } from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

import { LIGHT_FIELD } from "../art/index.ts";
import type { StatusAboardKind } from "../data/hudIconBearings.ts";
import { COMPACT_LEVEL_PIPS } from "../data/layout.ts";
import { HUD_GAIN_TICK_TIMING, HUD_SPEND_TICK_TIMING } from "../data/noticeTiming.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { adaActions } from "./actions/index.ts";
import {
  COLOURS,
  countSlot,
  font,
  fromHudEdge,
  hudCentreX,
  PANEL_ALPHA,
  pixels,
  SHIELD_PILL,
  shieldBarWidth,
  shieldFillWidth,
  shieldPillWidth,
  shieldRasterGeometry,
  STATUS_PILL,
  statusEndPadding,
  translucentInk,
  TYPE,
  units,
} from "./layout/index.ts";
import { readViewUnit, VIEW_SCALE_EVENT } from "./layoutDom/index.ts";
import { createLevelPips, setLevelPips } from "./levelPips.ts";
import { shownShield } from "./shieldDetails.ts";
import { createShieldDrawing } from "./shieldDrawing.ts";

// The HUD status pill (art/layout.md "Status pill", art/controls.md "Status pill"): one ink pill
// beside pause holding the Stardust and ore counts, then any carried job or story item or
// towed craft (gameplay/rules.md), each after its own divider; Stardust and ore
// gains tick "+N" under their counts. The shield sits apart in its own pill at the bottom centre
// (SHIELD_PILL). The decorative drawing snaps to physical pixels; the shield's states
// are a pure function of what the model shows each frame, so they are tested without a browser.
// On a light field the shield icon and bar each draw inside an ink outline (art/galaxies.md
// "Light fields").

export const STATUS_COLOURS = {
  count: COLOURS.cream,
  divider: COLOURS.divider,
  flash: COLOURS.white,
  low: COLOURS.refusalRed,
  lowPanel: COLOURS.shieldLowPanel,
  lowPeak: COLOURS.shieldLowPeak,
  // The ore +N tick: ore's light rust (art/controls.md "Status pill").
  oreTick: COLOURS.oreTick,
  panel: translucentInk(PANEL_ALPHA),
  // The separate recharge timer fill and its ink track (art/controls.md "Status pill").
  recharge: COLOURS.cream,
  rechargeEdge: COLOURS.ink,
  rim: COLOURS.disabledLabel,
  shield: COLOURS.adaBlue,
  shieldDelay: COLOURS.shieldDelay,
  tick: COLOURS.stardustTick,
  // Its own ink layer at the panel alpha over the panel, not a hole in it.
  track: translucentInk(PANEL_ALPHA),
} as const;

// The light-field outline around the shield icon and bar (`lightField.hudOutline`), in ink.
const LIGHT_OUTLINE = {
  ink: cssHex(LIGHT_FIELD.ink),
  width: LIGHT_FIELD.hudOutline,
} as const;

export const STATUS_TIMING = {
  // The Stardust count's bump, at most once per bumpMs.
  bumpMs: 200,
  bumpScale: 1.12,
  // One hit flash, at most one start per flashEveryMs.
  flashEveryMs: 334,
  flashMs: 100,
  // The low pulse's cycle.
  pulseMs: 1000,
} as const;

interface ShieldInput {
  readonly capacity: number;
  /** Shield level, 1 through 4, which sets the bar's length. */
  readonly level: number;
  // Whether the shield is regenerating: the recharge delay has passed and it is below capacity.
  readonly recharging: boolean;
  // Seconds from the last damage until recharge starts.
  readonly rechargeDelay: number;
  readonly shield: number;
  // Seconds since Ada was last damaged.
  readonly sinceDamage: number;
}

type ShieldTone = "empty" | "low" | "normal";

// The bar as drawn: each part's start and end in the level's fill area, the tone and the pulse
// (0 at the low colour, 1 at the peak).
export interface ShieldBarView {
  readonly delay: { readonly from: number; readonly to: number } | null;
  readonly edge: boolean;
  readonly fill: number;
  readonly flash: { readonly from: number; readonly to: number } | null;
  readonly pulse: number;
  // The recharge-delay strip's fill from 0 to 1 while the delay runs; null while the shield is
  // full or the delay has elapsed, when it is hidden.
  readonly recharge: number | null;
  readonly tone: ShieldTone;
}

// Follows the shield from frame to frame: a drop flashes its lost part once (at most once per
// flashEveryMs) and keeps the delay part from the fill end to the shield value just before the
// first hit since the delay part was last clear; regeneration clears the delay part at once; a
// rise without regeneration (the depletion refill) draws full at once with no flash.
export class ShieldBar {
  private delayMark: number | null = null;
  private flash: { from: number; to: number; until: number } | null = null;
  private lastFlash = -Infinity;
  private previous: number | undefined;

  update(input: ShieldInput, nowMs: number, reducedMotion: boolean): ShieldBarView {
    const capacity = input.capacity > 0 && Number.isFinite(input.capacity) ? input.capacity : 1;
    const shield = Number.isFinite(input.shield) ? clampFromMinimum(0, capacity, input.shield) : 0;
    const previous = this.previous;
    if (previous !== undefined && shield < previous) {
      this.delayMark ??= previous;
      if (!reducedMotion && nowMs - this.lastFlash >= STATUS_TIMING.flashEveryMs) {
        this.flash = { from: shield, to: previous, until: nowMs + STATUS_TIMING.flashMs };
        this.lastFlash = nowMs;
      }
    } else if (previous !== undefined && shield > previous && !input.recharging) {
      this.delayMark = null;
      this.flash = null;
    }
    if (input.recharging || shield <= 0) {
      this.delayMark = null;
      this.flash = null;
    }
    if (this.flash && nowMs >= this.flash.until) {
      this.flash = null;
    }
    this.previous = shield;
    const area = shieldFillWidth(input.level);
    const at = (value: number) => (area * value) / capacity;
    const tone: ShieldTone =
      shield <= 0 ? "empty" : shield < SHIELD_PILL.low * capacity ? "low" : "normal";
    const delay =
      this.delayMark !== null && this.delayMark > shield
        ? { from: at(shield), to: at(this.delayMark) }
        : null;
    const flash = this.flash ? { from: at(this.flash.from), to: at(this.flash.to) } : null;
    const coolingDown = input.rechargeDelay > 0 && input.sinceDamage < input.rechargeDelay;
    const recharge =
      shield >= capacity || input.recharging || !coolingDown
        ? null
        : clamp01(input.sinceDamage / input.rechargeDelay);
    return {
      delay,
      edge: input.recharging && shield > 0 && shield < capacity,
      fill: at(shield),
      flash,
      pulse:
        tone === "low" && !reducedMotion
          ? (1 - Math.cos((2 * Math.PI * nowMs) / STATUS_TIMING.pulseMs)) / 2
          : 0,
      recharge,
      tone,
    };
  }
}

// The icon and rim colour for a tone and pulse.
export function shieldMarkColour(tone: ShieldTone, pulse: number): string {
  if (tone === "normal") {
    return STATUS_COLOURS.shield;
  }
  return tone === "low"
    ? cssHex(mixRgb(hexColour(STATUS_COLOURS.low), hexColour(STATUS_COLOURS.lowPeak), pulse))
    : STATUS_COLOURS.low;
}

/** Paid ore since the loaded baseline, batched during recharge and flushed when it stops. */
export class ShieldOreSpendCounter {
  private previous: number | undefined;
  private pending = 0;

  reset(total?: number): void {
    this.previous = isNonnegativeSafeInteger(total) ? total : undefined;
    this.pending = 0;
  }

  update(total: number | undefined, recharging: boolean): number {
    const previous = this.previous;
    if (!isNonnegativeSafeInteger(total) || previous === undefined || total < previous) {
      this.reset(total);
      return 0;
    }
    this.previous = total;
    this.pending += total - previous;
    const batch = STATUS_PILL.ore.oreSpendBatch;
    const paid = recharging ? Math.floor(this.pending / batch) * batch : this.pending;
    this.pending -= paid;
    return paid;
  }
}

// An amount's whole part, with a negative or non-finite amount as 0.
const wholeCount = (amount: number) =>
  Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;

// An exact count, en-US grouped: the counts' accessible labels and the Ship card
// (gameplay/economy.md). The pill draws its counts and +N ticks with pillCount.
export function stardustCount(amount: number): string {
  return groupedCount(wholeCount(amount));
}

/**
 * The pill count preset (gameplay/economy.md "Player strings"), at most five characters: the
 * integer below 10,000; thousands to the nearest tenth to 99,999 ("44.4k"), a value that rounds to
 * 100.0k showing "100k"; whole thousands, rounded, to "9999k"; then whole millions, rounded, at
 * most "9999m".
 */
const PILL_COUNT: CompactCountOptions = {
  from: 10_000,
  rounding: "round",
  trailingZero: "keep",
  units: [
    { decimalsBelow: 100, most: 9999, size: 1000, suffix: "k" },
    { most: 9999, size: 1_000_000, suffix: "m" },
  ],
};

/** A pill count of an amount's whole part, a negative or non-finite amount as 0. */
export function pillCount(amount: number): string {
  return compactCount(PILL_COUNT, wholeCount(amount));
}

const { bar } = SHIELD_PILL;
// The tick's ink outline: its text offset by the outline width each way.
const OUTLINE = units(STATUS_PILL.tick.outline);
const OUTLINE_SHADOW = [
  `calc(-1 * ${OUTLINE}) 0`,
  `${OUTLINE} 0`,
  `0 calc(-1 * ${OUTLINE})`,
  `0 ${OUTLINE}`,
]
  .map((offset) => `${offset} 0 ${LIGHT_OUTLINE.ink}`)
  .join(",");
// The icon mask grown by the outline in all eight directions: chained shadows compound into a
// square kernel.
export const STATUS_ICON_OUTLINE = [
  `${units(LIGHT_OUTLINE.width)} 0`,
  `${units(-LIGHT_OUTLINE.width)} 0`,
  `0 ${units(LIGHT_OUTLINE.width)}`,
  `0 ${units(-LIGHT_OUTLINE.width)}`,
]
  .map((offset) => `drop-shadow(${offset} 0 ${LIGHT_OUTLINE.ink})`)
  .join(" ");

/** The pill's cargo segment icons (art/controls.md "Cargo icons"), 20 px sprites. */
export const CARGO_ICONS = {
  carrying: uiIconUrl("icon-cargo-20"),
  ore: uiIconUrl("icon-ore-20"),
  towing: uiIconUrl("icon-tow-20"),
} as const;

const cargoIcon = (url: string) => `background:url('${url}') 0 0 / 100% 100% no-repeat;
  image-rendering:pixelated`;

/** The pill's segments after the Stardust count, in order: ore, then what Ada carries or tows. */
function statusSegments(view: Pick<StatusView, "aboard" | "ore">): ("aboard" | "ore")[] {
  return ["ore", ...(view.aboard ? (["aboard"] as const) : [])];
}

const HUD_ENABLED = ':where(:not(:disabled,[aria-disabled="true"]))';
const RESOURCE_ACTION = `.ada-controls .ada-status button.ada-resource${HUD_ENABLED}`;
const SHIELD_ACTION = `.ada-controls button.ada-shield${HUD_ENABLED}`;

export const STATUS_PILL_STYLE = `
.ada-controls .ada-status{
  position:absolute;
  left:${fromHudEdge("left", STATUS_PILL.x)};
  top:${fromHudEdge("top", STATUS_PILL.y)};
  box-sizing:border-box;
  height:${units(STATUS_PILL.pill.height)};
  padding:0 ${units(STATUS_PILL.padding)};
  display:flex;
  align-items:center;
  border-radius:${units(STATUS_PILL.pill.radius)};
  background:${STATUS_COLOURS.panel};
  font:${font(TYPE.label)};
  color:${STATUS_COLOURS.count};
  white-space:nowrap;
  pointer-events:none
}
.ada-controls .ada-status:has(.ada-status-aboard[data-kind=carrying]:not([hidden])){
  padding-right:${units(statusEndPadding("carrying"))}
}
.ada-controls .ada-status:has(.ada-status-aboard[data-kind=towing]:not([hidden])){
  padding-right:${units(statusEndPadding("towing"))}
}
/* A resource button lays out its icon and count as the pill's own items. */
.ada-controls .ada-status button.ada-resource{
  appearance:none;
  flex:none;
  display:flex;
  align-items:center;
  min-width:0;
  min-height:0;
  margin:0;
  padding:0;
  border:0;
  border-radius:0;
  background:none;
  font:inherit;
  color:inherit;
  pointer-events:auto;
  cursor:pointer
}
.ada-controls .ada-status button.ada-resource[hidden]{display:none}
.ada-controls .ada-status .ada-resource-content{display:contents}
/* With the pause button hidden the pill is the leftmost art, on the HUD rect's left edge. */
.ada-controls .ada-pause[hidden] ~ .ada-status{
  left:${fromHudEdge("left", STATUS_PILL.xAlone)}
}
/* The shield pill's drawn bottom on the HUD rect's bottom edge (shieldPillRect). */
.ada-controls .ada-shield{
  position:absolute;
  left:${hudCentreX()};
  bottom:${fromHudEdge("bottom")};
  margin-left:calc(var(--shield-pill) / -2);
  box-sizing:border-box;
  width:var(--shield-pill);
  height:${units(SHIELD_PILL.pill.height)};
  padding:0 ${units(SHIELD_PILL.padding.right)} 0 ${units(SHIELD_PILL.padding.left)};
  display:flex;
  align-items:center;
  border-radius:${units(SHIELD_PILL.pill.radius)};
  background:transparent;
  pointer-events:none;
  --shield-mark:${STATUS_COLOURS.shield};
  --shield-rim:${STATUS_COLOURS.rim};
  --shield-pill:${units(shieldPillWidth(1))};
  --shield-bar:${units(shieldBarWidth(1))}
}
/* As a button the pill keeps its own 28 by its level's width, with no minimum size. */
.ada-controls button.ada-shield{
  appearance:none;
  min-width:0;
  min-height:0;
  border:0;
  font:inherit;
  color:inherit;
  pointer-events:auto;
  cursor:pointer
}
${SHIELD_PILL.bars
  .map(
    (_, index) => `.ada-controls .ada-shield[data-level="${index + 1}"]{
  --shield-pill:${units(shieldPillWidth(index + 1))};
  --shield-bar:${units(shieldBarWidth(index + 1))}
}`,
  )
  .join("\n")}
.ada-controls .ada-shield-drawing{position:absolute;overflow:visible;pointer-events:none}
.ada-controls .ada-shield > .ada-status-bar,
.ada-controls .ada-shield > .ada-status-recharge-track{opacity:0}
.ada-controls .ada-status-mark{
  position:absolute;
  left:${units(SHIELD_PILL.padding.left)};
  z-index:1;
  flex:none;
  display:flex;
  margin-right:${units(SHIELD_PILL.iconGap)}
}
.ada-controls .ada-shield[data-field=light] .ada-status-mark{
  filter:${STATUS_ICON_OUTLINE}
}
.ada-controls .ada-status-shield{
  width:${units(SHIELD_PILL.icon)};
  height:${units(SHIELD_PILL.icon)};
  background:var(--shield-mark);
  -webkit-mask:url('${uiIconUrl("shield")}') center / 100% 100% no-repeat;
  mask:url('${uiIconUrl("shield")}') center / 100% 100% no-repeat
}
.ada-controls .ada-shield > .ada-level-pips{
  left:${units(SHIELD_PILL.padding.left + SHIELD_PILL.icon / 2)};
  bottom:${units((SHIELD_PILL.pill.height - SHIELD_PILL.icon) / 2 + COMPACT_LEVEL_PIPS.outline)};
  z-index:1
}
.ada-controls .ada-shield:has(> .ada-level-pips:not([hidden])) .ada-status-mark{
  align-items:start;
  justify-content:center;
  width:${units(SHIELD_PILL.icon)};
  height:${units(SHIELD_PILL.icon)}
}
.ada-controls .ada-shield:has(> .ada-level-pips:not([hidden])) .ada-status-shield{
  width:${units(COMPACT_LEVEL_PIPS.glyph)};
  height:${units(COMPACT_LEVEL_PIPS.glyph)}
}
.ada-controls .ada-status-bar{
  position:relative;
  flex:none;
  box-sizing:border-box;
  width:var(--shield-bar);
  height:${units(bar.height)};
  border:0;
  box-shadow:inset 0 0 0 ${units(bar.rim)} var(--shield-rim);
  background:${STATUS_COLOURS.track}
}
.ada-controls .ada-shield[data-field=light] .ada-status-bar{
  box-shadow:inset 0 0 0 ${units(bar.rim)} var(--shield-rim),
    0 0 0 ${units(LIGHT_OUTLINE.width)} ${LIGHT_OUTLINE.ink}
}
.ada-controls .ada-status-bar > span{
  position:absolute;
  top:${units(bar.inset)};
  height:${units(bar.height - 2 * bar.inset)};
  left:${units(bar.inset)};
  width:0
}
.ada-controls .ada-status-fill{
  background:${STATUS_COLOURS.shield}
}
.ada-controls .ada-shield[data-tone=low] .ada-status-fill{
  background:${STATUS_COLOURS.low}
}
.ada-controls .ada-status-delay{
  background:${STATUS_COLOURS.shieldDelay}
}
.ada-controls .ada-status-flash,
.ada-controls .ada-status-edge{
  background:${STATUS_COLOURS.flash}
}
/* A separate timer track below the main shield, with its own contained fill. */
.ada-controls .ada-shield > .ada-status-recharge-track{
  position:absolute;
  box-sizing:border-box;
  border:0;
  box-shadow:inset 0 0 0 ${units(SHIELD_PILL.delayStrip.edge)} ${STATUS_COLOURS.rechargeEdge};
  background:${STATUS_COLOURS.track}
}
.ada-controls .ada-status-recharge-track > .ada-status-recharge{
  position:absolute;
  left:${units(SHIELD_PILL.delayStrip.edge)};
  top:${units(SHIELD_PILL.delayStrip.edge)};
  height:${units(SHIELD_PILL.delayStrip.height)};
  background:${STATUS_COLOURS.recharge}
}
.ada-controls .ada-status-divider{
  flex:none;
  width:${units(STATUS_PILL.divider.width)};
  height:${units(STATUS_PILL.divider.height)};
  margin:0 ${units(STATUS_PILL.dividerGap)};
  background:${STATUS_COLOURS.divider}
}
.ada-controls .ada-status-stardust{
  flex:none;
  width:${units(STATUS_PILL.stardustIcon)};
  height:${units(STATUS_PILL.stardustIcon)};
  margin-right:${units(STATUS_PILL.iconGap)};
  background:url('${uiIconUrl("icon-stardust-20")}') 0 0 / 100% 100% no-repeat;
  image-rendering:pixelated
}
.ada-controls .ada-status-cargo{
  flex:none;
  width:${units(STATUS_PILL.cargoIcon)};
  height:${units(STATUS_PILL.cargoIcon)}
}
.ada-controls .ada-status-ore{
  margin-right:${units(STATUS_PILL.iconGap)};
  ${cargoIcon(CARGO_ICONS.ore)}
}
.ada-controls .ada-status-charts{
  margin-right:${units(STATUS_PILL.iconGap)};
  ${cargoIcon(uiIconUrl("icon-chart-20"))}
}
.ada-controls .ada-status-cargo[data-kind=carrying]{
  ${cargoIcon(CARGO_ICONS.carrying)}
}
.ada-controls .ada-status-cargo[data-kind=towing]{
  ${cargoIcon(CARGO_ICONS.towing)}
}
/* A count's slot, as wide as the count (countSlot, set with the count): the tick hangs from its
   centre, and the pill's right edge follows it in the same frame, with no transition. */
.ada-controls .ada-status-slot{
  position:relative;
  flex:none;
  display:inline-block;
  width:${units(STATUS_PILL.minCount)}
}
.ada-controls .ada-status-slot[hidden]{
  display:none
}
.ada-controls .ada-status-count{
  display:inline-block;
  line-height:${units(TYPE.label.lineHeight)};
  font-variant-numeric:tabular-nums;
  transform-origin:left center
}
/* The +N tick under its count, centred across on it, its line box on the item notice's row. */
.ada-controls .ada-status-tick{
  position:absolute;
  left:50%;
  transform:translateX(-50%);
  top:${units(STATUS_PILL.tick.top)};
  line-height:${units(TYPE.label.lineHeight)};
  color:${STATUS_COLOURS.tick};
  text-shadow:${OUTLINE_SHADOW}
}
.ada-controls .ada-status-tick[data-kind=ore]{
  color:${STATUS_COLOURS.oreTick}
}
/* The action root's shared press flashes the icon and the count's slot. */
${RESOURCE_ACTION}[data-ui-pressed] :is(.ada-status-stardust,.ada-status-cargo,.ada-status-slot){
  background-color:${STATUS_COLOURS.flash};
  color:${STATUS_COLOURS.rechargeEdge}
}
/* Recolour only the shield icon. The bars, borders and recharge keep their own state. */
${SHIELD_ACTION}[data-ui-pressed] .ada-status-shield{
  background-color:${STATUS_COLOURS.flash}
}
@media (forced-colors:active){
  ${RESOURCE_ACTION}[data-ui-pressed] :is(.ada-status-stardust,.ada-status-cargo,.ada-status-slot){
    forced-color-adjust:none;
    background-color:Highlight;
    color:HighlightText
  }
  ${SHIELD_ACTION}[data-ui-pressed] .ada-status-shield{
    forced-color-adjust:none;
    background-color:HighlightText
  }
  ${SHIELD_ACTION}[data-ui-pressed] .ada-shield-drawing [data-part=pill]{
    forced-color-adjust:none;
    fill:Highlight
  }
}
`;

export interface StatusView {
  readonly charts?: { readonly count: number; readonly questId: string; readonly label: string };
  /** What Ada carries or tows and its spoken label, such as "Carrying: a crate", or null. */
  readonly aboard: { readonly kind: StatusAboardKind; readonly label: string } | null;
  readonly capacity: number;
  /** Shield level, 1 through 4, which sets the shield bar's length. */
  readonly level: number;
  // Whether the field under the HUD is light, which outlines the shield icon and bar.
  readonly lightField: boolean;
  /** Ore carried this flight, and its icon's spoken label, "Ore". */
  readonly ore: number;
  readonly oreLabel: string;
  /** Cumulative ore explicitly paid for shield recharge, never inferred from cargo changes. */
  readonly shieldOreSpent?: number;
  readonly recharging: boolean;
  // Seconds from the last damage until recharge starts.
  readonly rechargeDelay: number;
  readonly shield: number;
  // Seconds since Ada was last damaged.
  readonly sinceDamage: number;
  readonly stardust: number;
  /** What Ada gave in her last visit away from flight (gameplay/quests.md "Leaving lines"). */
  readonly visitCost?: {
    readonly id: number;
    readonly ore: number;
    readonly settled: boolean;
    readonly stardust: number;
  };
  // The count's spoken label, such as "260 Stardust".
  readonly stardustLabel: string;
}

/** What Ada gave of a count in a visit, which the count still holds until flight resumes. */
interface CountCost {
  readonly amount: number;
  readonly id: number;
  readonly settled: boolean;
}

// A count that ticks "+N" just below itself on a gain, merging gains while a tick shows; bump
// scales the count, at most once per STATUS_TIMING.bumpMs. A settled visit cost ticks "−N" while
// the count runs down to its value.
function createCounter(
  kind: "ore" | "stardust",
  reducedMotion: () => boolean,
): {
  readonly count: HTMLSpanElement;
  readonly clearSpend: () => void;
  readonly spending: () => boolean;
  readonly spend: (amount: number, nowMs: number) => void;
  readonly slot: HTMLSpanElement;
  // The count, its exact accessible label (null: the exact count alone) and the time.
  readonly set: (value: number, label: string | null, nowMs: number, cost?: CountCost) => void;
} {
  const slot = document.createElement("span");
  slot.className = `ada-status-slot ada-status-${kind}-slot`;
  const count = document.createElement("span");
  count.className = `ada-status-count ada-status-${kind}-count`;
  const text = document.createTextNode("");
  count.append(text);
  slot.append(count);
  let shown: number | undefined;
  let tick: { amount: number; node: HTMLSpanElement; animation: Animation } | null = null;
  let lastBump = -Infinity;
  let paidVisit = 0;
  let countdown: { readonly amount: number; readonly from: number } | null = null;
  /** The part of a visit's cost the count has yet to drop. */
  const owed = (nowMs: number, { amount, id, settled }: CountCost): number => {
    if (!settled) {
      return amount;
    }
    if (id !== paidVisit) {
      paidVisit = id;
      if (shown !== undefined && amount > 0) {
        countdown = { amount, from: nowMs };
        gain(-amount, nowMs);
      }
    }
    const left = countdown ? 1 - (nowMs - countdown.from) / HUD_SPEND_TICK_TIMING.normal.holdMs : 0;
    if (!countdown || left <= 0 || reducedMotion()) {
      countdown = null;
      return 0;
    }
    return Math.ceil(countdown.amount * left);
  };
  const spendQueue: { amount: number; nowMs: number }[] = [];
  const nextSpend = (): void => {
    const next = spendQueue[0];
    if (next) {
      const amount = Math.min(STATUS_PILL.ore.oreSpendBatch, next.amount);
      next.amount -= amount;
      if (next.amount === 0) {
        spendQueue.shift();
      }
      gain(-amount, next.nowMs);
    }
  };
  const gain = (amount: number, now: number) => {
    const reduced = reducedMotion();
    if (amount > 0 && !reduced && now - lastBump >= STATUS_TIMING.bumpMs) {
      lastBump = now;
      count.animate(
        [
          { transform: "scale(1)" },
          { transform: `scale(${STATUS_TIMING.bumpScale})` },
          { transform: "scale(1)" },
        ],
        { duration: STATUS_TIMING.bumpMs, easing: "ease-out" },
      );
    }
    const total = (tick && Math.sign(tick.amount) === Math.sign(amount) ? tick.amount : 0) + amount;
    tick?.animation.cancel();
    tick?.node.remove();
    const node = document.createElement("span");
    node.className = "ada-status-tick";
    node.dataset.kind = kind;
    node.setAttribute("aria-hidden", "true");
    node.textContent = signedText(total, pillCount(Math.abs(total)));
    slot.append(node);
    const timing = amount > 0 ? HUD_GAIN_TICK_TIMING : HUD_SPEND_TICK_TIMING;
    const { fadeMs, holdMs } = timing[reduced ? "reduced" : "normal"];
    const duration = holdMs + fadeMs;
    const hold = holdMs / duration;
    const rise = reduced ? "0px" : units(-STATUS_PILL.tick.rise);
    const animation = node.animate(
      [
        { offset: 0, opacity: 1, translate: "0 0" },
        { offset: hold, opacity: 1, translate: "0 0" },
        { easing: "ease-out", offset: hold, opacity: 1, translate: "0 0" },
        { offset: 1, opacity: 0, translate: `0 ${rise}` },
      ],
      { duration, fill: "forwards" },
    );
    const current = { amount: total, animation, node };
    tick = current;
    void animation.finished
      .then(() => {
        if (tick === current) {
          node.remove();
          tick = null;
          nextSpend();
        }
      })
      .catch(() => undefined);
  };
  return {
    clearSpend() {
      spendQueue.length = 0;
      if (tick && tick.amount < 0) {
        tick.animation.cancel();
        tick.node.remove();
        tick = null;
      }
    },
    count,
    set(value, label, nowMs, cost) {
      const next = pillCount(value + (cost ? owed(nowMs, cost) : 0));
      if (text.data !== next) {
        text.data = next;
        slot.style.width = units(countSlot(next));
      }
      const spoken = label ?? stardustCount(value);
      if (count.getAttribute("aria-label") !== spoken) {
        count.setAttribute("aria-label", spoken);
      }
      if (shown !== undefined && value > shown) {
        gain(value - shown, nowMs);
      }
      shown = value;
    },
    slot,
    spend: (amount, nowMs) => {
      if (amount > 0) {
        spendQueue.push({ amount, nowMs });
        if (!tick || tick.amount > 0) {
          nextSpend();
        }
      }
    },
    spending: () => (tick?.amount ?? 0) < 0,
  };
}

/** An item notice's landing bump: the art scales 1 to bumpScale to 1. */
function bump(element: HTMLElement): void {
  element.animate(
    [
      { transform: "scale(1)" },
      { transform: `scale(${STATUS_TIMING.bumpScale})` },
      { transform: "scale(1)" },
    ],
    { duration: STATUS_TIMING.bumpMs, easing: "ease-out" },
  );
}

export function createStatusPill(
  parent: HTMLElement,
  options: {
    readonly onResource?: (
      kind: "ore" | "stardust" | "aboard" | "charts",
      origin: HTMLElement,
    ) => void;
    readonly onShield?: (origin: HTMLElement) => void;
    readonly reducedMotion: () => boolean;
    readonly shieldLabel: string;
    readonly shieldLevelLabel?: string | undefined;
  },
) {
  let disposed = false;
  const disposeResources: (() => void)[] = [];
  const leaveInputs: (() => void)[] = [];
  const root = document.createElement("div");
  root.className = "ada-status";
  root.hidden = true;
  const createShieldControl = () => {
    const kit = adaActions(parent).button({
      appearance: { layout: "caller" },
      content: { kind: "icon", name: options.shieldLabel },
      getAction: (button) => (disposed ? null : { activate: () => options.onShield?.(button) }),
      getState: (button) => ({
        availability: button.hidden
          ? { kind: "omitted" }
          : button.disabled
            ? { kind: "disabled" }
            : { kind: "available" },
      }),
    });
    const button = kit.element;
    button.dataset.action = "shield-details";
    button.setAttribute("aria-haspopup", "dialog");
    const pointerdown = (event: Event) => event.stopPropagation();
    // Kit activates in capture and stops a click it refuses. Keep accepted clicks out of flight
    // input during bubbling.
    const click = (event: Event) => event.stopPropagation();
    button.addEventListener("pointerdown", pointerdown);
    button.addEventListener("click", click);
    return {
      button,
      dispose() {
        kit.dispose();
        button.removeEventListener("pointerdown", pointerdown);
        button.removeEventListener("click", click);
      },
    };
  };
  const shieldControl = options.onShield ? createShieldControl() : undefined;
  const shieldRoot = shieldControl?.button ?? document.createElement("div");
  // The HUD paints its own face; a Kit control keeps the Kit's classes for its focus ring.
  shieldRoot.classList.add("ada-shield");
  shieldRoot.hidden = true;
  // The icon's outline is a filter on a wrapper: the icon's own mask would clip it.
  const shieldMark = document.createElement("span");
  shieldMark.className = "ada-status-mark";
  shieldMark.setAttribute("aria-hidden", "true");
  const icon = document.createElement("span");
  icon.className = "ada-status-shield";
  shieldMark.append(icon);
  const meter = document.createElement("span");
  meter.className = "ada-status-bar";
  meter.setAttribute("role", "meter");
  meter.setAttribute("aria-label", options.shieldLabel);
  meter.setAttribute("aria-valuemin", "0");
  const [fill, delay, flash, edge] = ["fill", "delay", "flash", "edge"].map((part) => {
    const node = document.createElement("span");
    node.className = `ada-status-${part}`;
    node.setAttribute("aria-hidden", "true");
    meter.append(node);
    return node;
  }) as [HTMLSpanElement, HTMLSpanElement, HTMLSpanElement, HTMLSpanElement];
  const rechargeTrack = document.createElement("span");
  rechargeTrack.className = "ada-status-recharge-track";
  rechargeTrack.setAttribute("aria-hidden", "true");
  const recharge = document.createElement("span");
  recharge.className = "ada-status-recharge";
  rechargeTrack.append(recharge);
  const drawing = createShieldDrawing(STATUS_COLOURS);
  const shieldPips = createLevelPips(document, "compact");
  shieldRoot.replaceChildren(shieldMark, meter, rechargeTrack, shieldPips, drawing.node);
  const sparkle = document.createElement("span");
  sparkle.className = "ada-status-stardust";
  sparkle.setAttribute("aria-hidden", "true");
  const stardust = createCounter("stardust", options.reducedMotion);
  stardust.count.setAttribute("role", "status");
  const part = (className: string) => {
    const node = document.createElement("span");
    node.className = className;
    node.setAttribute("aria-hidden", "true");
    node.hidden = true;
    return node;
  };
  const oreDivider = part("ada-status-divider");
  const oreIcon = part("ada-status-cargo ada-status-ore");
  oreIcon.removeAttribute("aria-hidden");
  oreIcon.setAttribute("role", "img");
  const ore = createCounter("ore", options.reducedMotion);
  ore.slot.hidden = true;
  const chartsDivider = part("ada-status-divider");
  const chartsIcon = part("ada-status-cargo ada-status-charts");
  const chartsSlot = part("ada-status-slot ada-status-charts-slot");
  const chartsCount = part("ada-status-count");
  chartsCount.hidden = false;
  const chartsText = document.createTextNode("");
  chartsCount.append(chartsText);
  chartsSlot.append(chartsCount);
  const aboardDivider = part("ada-status-divider");
  const aboardIcon = part("ada-status-cargo ada-status-aboard");
  aboardIcon.removeAttribute("aria-hidden");
  aboardIcon.setAttribute("role", "img");
  // A resource opens its details: a Kit button holding its icon and count, its face the pill's.
  const resourceButton = (
    kind: "ore" | "stardust" | "aboard" | "charts",
    parts: readonly HTMLElement[],
  ) => {
    const kit = adaActions(parent).button({
      appearance: { contentClassName: "ada-resource-content", layout: "caller" },
      content: { children: [...parts], kind: "compound" },
      getAction: (button) =>
        disposed ? null : { activate: () => options.onResource?.(kind, button) },
      getState: (button) => ({
        availability: button.hidden ? { kind: "omitted" } : { kind: "available" },
      }),
    });
    const button = kit.element;
    // The pill paints the button's face; the Kit's classes stay for its focus ring.
    button.classList.add("ada-resource");
    button.dataset.action = `resource-${kind}`;
    button.setAttribute("aria-haspopup", "dialog");
    const pointerdown = (event: Event) => event.stopPropagation();
    // Kit activates in capture and stops a click it refuses. Keep accepted clicks out of flight
    // input during bubbling.
    const click = (event: Event) => event.stopPropagation();
    button.addEventListener("pointerdown", pointerdown);
    button.addEventListener("click", click);
    disposeResources.push(() => {
      kit.dispose();
      button.removeEventListener("pointerdown", pointerdown);
      button.removeEventListener("click", click);
    });
    return button;
  };
  const resources = options.onResource
    ? {
        aboard: resourceButton("aboard", [aboardIcon]),
        charts: resourceButton("charts", [chartsIcon, chartsSlot]),
        ore: resourceButton("ore", [oreIcon, ore.slot]),
        stardust: resourceButton("stardust", [sparkle, stardust.slot]),
      }
    : undefined;
  root.append(
    ...(resources
      ? [
          resources.stardust,
          oreDivider,
          resources.ore,
          chartsDivider,
          resources.charts,
          aboardDivider,
          resources.aboard,
        ]
      : [
          sparkle,
          stardust.slot,
          oreDivider,
          oreIcon,
          ore.slot,
          chartsDivider,
          chartsIcon,
          chartsSlot,
          aboardDivider,
          aboardIcon,
        ]),
  );

  const disposeInputs = () => {
    disposed = true;
    shieldControl?.dispose();
    for (const dispose of disposeResources) {
      dispose();
    }
    for (const leave of leaveInputs) {
      leave();
    }
  };
  try {
    parent.append(root, shieldRoot);
    if (options.onResource || options.onShield) {
      const actions = adaActions(parent);
      actions.assertBound(root);
      actions.assertBound(shieldRoot);
    }
  } catch (error) {
    disposeInputs();
    root.remove();
    shieldRoot.remove();
    throw error;
  }

  const shieldBar = new ShieldBar();
  const shieldOre = new ShieldOreSpendCounter();

  let raster: ReturnType<typeof shieldRasterGeometry> | undefined;
  // The raster whose boxes the mark, meter and timer track last took.
  let placedRaster: typeof raster;
  let rasterLevel = "";
  let rasterDensity = 0;
  const invalidateRaster = () => {
    raster = undefined;
  };
  globalThis.addEventListener?.(VIEW_SCALE_EVENT, invalidateRaster);
  globalThis.addEventListener?.("resize", invalidateRaster);

  const placed = new Map<HTMLElement, string>();
  const place = (node: HTMLElement, from: number, to: number) => {
    const span = `${from},${to}`;
    if (placed.get(node) === span) {
      return;
    }
    placed.set(node, span);
    const offset = SHIELD_PILL.bar.inset;
    writeHidden(to <= from, node);
    node.style.left = units(offset + from);
    node.style.width = units(Math.max(0, to - from));
  };

  // Transient overlays never colour the unfilled track.
  const paintInsideFill = (fillWidth: number, range: ShieldBarView["delay"], node: HTMLElement) =>
    place(node, Math.min(fillWidth, range?.from ?? 0), Math.min(fillWidth, range?.to ?? 0));

  return {
    /** An item notice landed on the cargo segment: its icon bumps, as the count does. */
    bumpCargo(): void {
      bump(aboardIcon);
    },
    /** An item notice landed on the shield bar: the shield icon bumps. */
    bumpShield(): void {
      bump(icon);
    },
    dispose: () => {
      disposeInputs();
      globalThis.removeEventListener?.(VIEW_SCALE_EVENT, invalidateRaster);
      globalThis.removeEventListener?.("resize", invalidateRaster);
      ore.clearSpend();
      root.remove();
      shieldRoot.remove();
    },
    /** Set the loaded/new flight total before its first status update. */
    resetShieldOreSpent(total?: number): void {
      shieldOre.reset(total);
      ore.clearSpend();
    },
    setShown(shown: boolean): void {
      if (shieldRoot.hidden === shown) {
        invalidateRaster();
      }
      writeHidden(!shown, root);
      writeHidden(!shown, shieldRoot);
    },
    setStatus(view: StatusView, nowMs: number): void {
      const bar = shieldBar.update(view, nowMs, options.reducedMotion());
      const level = String(clamp(1, SHIELD_PILL.bars.length, Math.round(view.level)));
      if (shieldRoot.dataset.level !== level) {
        shieldRoot.dataset.level = level;
        setLevelPips(document, Number(level), shieldPips);
        if (options.shieldLevelLabel) {
          shieldRoot.setAttribute(
            "aria-description",
            options.shieldLevelLabel.replace("{level}", level),
          );
        }
      }
      if (shieldRoot.dataset.tone !== bar.tone) {
        shieldRoot.dataset.tone = bar.tone;
      }
      const field = view.lightField ? "light" : "dark";
      if (shieldRoot.dataset.field !== field) {
        shieldRoot.dataset.field = field;
      }
      const mark = shieldMarkColour(bar.tone, bar.pulse);
      shieldRoot.style.setProperty("--shield-mark", mark);
      shieldRoot.style.setProperty(
        "--shield-rim",
        bar.tone === "normal" ? STATUS_COLOURS.rim : mark,
      );
      place(fill, 0, bar.fill);
      paintInsideFill(bar.fill, bar.delay, delay);
      paintInsideFill(bar.fill, bar.flash, flash);
      place(edge, Math.max(0, bar.fill - SHIELD_PILL.edge), bar.edge ? bar.fill : 0);
      writeHidden(bar.recharge === null, rechargeTrack);
      const density = renderScale(Infinity, globalThis.devicePixelRatio);
      if (!raster || rasterLevel !== level || rasterDensity !== density) {
        raster = shieldRasterGeometry(
          readViewUnit(shieldRoot),
          density,
          frameGridOrigin(
            readFrameTurn(shieldRoot.ownerDocument.documentElement),
            shieldRoot.getBoundingClientRect(),
          ),
          Number(level),
        );
        rasterLevel = level;
        rasterDensity = density;
      }
      if (raster !== placedRaster) {
        placedRaster = raster;
        shieldMark.style.top = pixels(raster.y + raster.iconY / density);
        meter.style.position = "absolute";
        meter.style.left = pixels(raster.main.x / density);
        meter.style.top = pixels(raster.main.y / density);
        meter.style.width = pixels(raster.main.width / density);
        meter.style.height = pixels(raster.main.height / density);
        rechargeTrack.style.left = pixels((raster.timer.x - raster.edge) / density);
        rechargeTrack.style.top = pixels((raster.timer.y - raster.edge) / density);
        rechargeTrack.style.width = pixels((raster.timer.width + 2 * raster.edge) / density);
        rechargeTrack.style.height = pixels((raster.timer.height + 2 * raster.edge) / density);
      }
      recharge.style.width = pixels((raster.timer.width * (bar.recharge ?? 0)) / density);
      drawing.update(raster, bar.fill / shieldFillWidth(Number(level)), bar);
      writeAttribute("aria-valuemax", String(view.capacity), meter);
      writeAttribute("aria-valuenow", String(shownShield(view.shield)), meter);
      const cost = view.visitCost;
      const costOf = (kind: "ore" | "stardust") =>
        cost && { amount: cost[kind], id: cost.id, settled: cost.settled };
      stardust.set(view.stardust, view.stardustLabel, nowMs, costOf("stardust"));
      ore.set(view.ore, null, nowMs, costOf("ore"));
      ore.spend(shieldOre.update(view.shieldOreSpent, view.recharging), nowMs);
      const segments = statusSegments(view);
      const hasOre =
        segments.includes("ore") || ore.spending() || Boolean(cost && !cost.settled && cost.ore);
      writeHidden(!hasOre, oreDivider);
      writeHidden(!hasOre, oreIcon);
      writeHidden(!hasOre, ore.slot);
      if (resources) {
        writeHidden(!hasOre, resources.ore);
      }
      if (oreIcon.getAttribute("aria-label") !== view.oreLabel) {
        oreIcon.setAttribute("aria-label", view.oreLabel);
      }
      const charts = view.charts;
      writeHidden(!charts, chartsDivider);
      writeHidden(!charts, chartsIcon);
      writeHidden(!charts, chartsSlot);
      if (resources) {
        writeHidden(!charts, resources.charts);
        if (charts) {
          writeAttribute("aria-label", charts.label, resources.charts);
        }
      }
      if (charts) {
        const text = `×${charts.count}`;
        if (chartsText.data !== text) {
          chartsText.data = text;
          chartsSlot.style.width = units(countSlot(text));
        }
      }
      const aboard = view.aboard;
      writeHidden(!aboard, aboardDivider);
      writeHidden(!aboard, aboardIcon);
      if (resources) {
        writeHidden(!aboard, resources.aboard);
      }
      if (aboard) {
        if (aboardIcon.dataset.kind !== aboard.kind) {
          aboardIcon.dataset.kind = aboard.kind;
        }
        if (aboardIcon.getAttribute("aria-label") !== aboard.label) {
          aboardIcon.setAttribute("aria-label", aboard.label);
        }
      }
    },
    /**
     * The shield pill at the HUD's bottom centre, after the status pill in its parent; a caller
     * moves it to keep the parent's focus order in screen order.
     */
    shield: shieldRoot,
    /** The pill's drawn width in logical px, 0 while hidden. */
    width(): number {
      if (root.hidden) {
        return 0;
      }
      return parseFloat(getComputedStyle(root).width) / readViewUnit(root);
    },
  };
}
