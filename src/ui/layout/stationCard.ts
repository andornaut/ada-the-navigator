import type { EdgeBox, Rect } from "@andornaut/game-kit/runtime/rect";
import { ACTION_GAPS, type ActionGapSelection } from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { safeRect } from "@andornaut/game-kit/runtime/view/playView";

import {
  BALANCE,
  CARD_CONTENT,
  CONVERSATION_BOX,
  FRAME_LINE,
  KEEPER_PIP,
  KEEPER_PIPS_WIDTH,
  SAFE_MARGIN,
  SPACING,
  TEXT_BUTTON,
  TYPE,
} from "../../data/layout.ts";
import { conversationSpeakerLayout, conversationTextTop } from "./conversationBox.ts";
import { cardHeaderLayout, type Size } from "./core/index.ts";

// The station card (art/layout.md "Station card"), in logical px: header, the balance, the
// keeper's block and the action row. The block is the conversation box's panel inside the card:
// its width, height, ink, portrait frame on the right and name tab, overhanging its top. On a
// first docking three pips follow the text column, which narrows to make room for them.

// A keeper's text column, beside the portrait frame on the panel's right.
const TEXT = conversationSpeakerLayout(true, "right", CONVERSATION_BOX.maxWidth).text;

export const KEEPER_BLOCK = {
  // Phantom's generic welcome: no portrait or tab, centred a gap inside each side.
  genericInset: CONVERSATION_BOX.noticeInset,
  height: CONVERSATION_BOX.height,
  // Static and decorative: shown lines filled cream, coming lines ringed.
  pips: { ...KEEPER_PIP, offset: SPACING.gap, width: KEEPER_PIPS_WIDTH },
  text: TEXT,
  // The text column while the pips show: the pips and their offset come out of it.
  textWithPips: TEXT.width - SPACING.gap - KEEPER_PIPS_WIDTH,
  width: CONVERSATION_BOX.maxWidth,
} as const;

/** Keep the pinned footer and its frame inset while reserving space around the rule. */
export const STATION_FOOTER = {
  bodyInset: dividerBandSize(FRAME_LINE) - CARD_CONTENT.gap,
  bottom: CARD_CONTENT.gap - FRAME_LINE + CARD_CONTENT.frameBorder,
  gap: CARD_CONTENT.gap,
  separatorOffset: DIVIDER_CLEARANCE + FRAME_LINE,
} as const;

/** Keep native face widths and reduce the common gap only where the Station row needs it. */
export function fitStationFooterGap(
  { width }: { readonly width: number },
  buttons: readonly ButtonSize[],
): ActionGapSelection | undefined {
  const spare = width - buttons.reduce((sum, button) => sum + button.width, 0);
  if (spare < 0) {
    return undefined;
  }
  const standard = ACTION_GAPS.standard;
  if (buttons.length < 2 || spare >= (buttons.length - 1) * standard.row) {
    return "standard";
  }
  return {
    ...standard,
    name: "station",
    row: Math.floor(spare / (buttons.length - 1)),
  };
}

/** The approved CSS hit floor for compact Shop stock, including reduced view scales. */
export const SHOP_STOCK_MIN_TARGET_CSS_PX = 24;

/** Where the pips' first disc starts in the panel, and its top for a text of lineCount lines. */
export function keeperPips(lineCount: number): { readonly x: number; readonly y: number } {
  const lines = Math.min(Math.max(lineCount, 1), CONVERSATION_BOX.lines);
  const { lineHeight } = CONVERSATION_BOX.text;
  const textTop = conversationTextTop(lines);
  return {
    x: TEXT.x + KEEPER_BLOCK.textWithPips + KEEPER_BLOCK.pips.offset,
    y: textTop + (lines - 1) * lineHeight + (lineHeight - KEEPER_PIP.disc) / 2,
  };
}

/**
 * The station card's height: the header, the balance line, a gap, the name tab's overhang and
 * the block, a gap, the action row and the padding below it.
 */
export function stationCardHeight(): number {
  const { bodyTop } = cardHeaderLayout(true, 0, TYPE.heading.lineHeight);
  return (
    bodyTop +
    BALANCE.line +
    CARD_CONTENT.gap +
    CONVERSATION_BOX.tab.overhang +
    KEEPER_BLOCK.height +
    CARD_CONTENT.gap +
    TEXT_BUTTON.height +
    CARD_CONTENT.padding
  );
}

/** The station card in the logical view: the block's width and padding, centred in the page rect. */
export function stationCardRect(insets: EdgeBox, view: Size): Rect {
  return safeRect(insets, SAFE_MARGIN.page, view);
}
