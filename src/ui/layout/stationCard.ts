import type { EdgeBox, Rect, Size } from "@andornaut/game-kit/runtime/rect";
import { ACTION_GAPS, type ActionGapSelection } from "@andornaut/game-kit/runtime/ui/actionGroup";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { safeRect } from "@andornaut/game-kit/runtime/view/playView";

import { CARD_CONTENT, FRAME_LINE, SAFE_MARGIN, TYPE } from "../../data/layout.ts";
import { cardTitleReserve } from "./core/index.ts";

// The station pages' card (art/layout.md "Station pages"), in logical px: its page rect and its
// pinned footer. The keeper's line is the dialogue panel's content in the card body.

/** Keep the pinned footer and its frame inset while reserving space around the rule. */
export const STATION_FOOTER = {
  bodyInset: dividerBandSize(FRAME_LINE) - CARD_CONTENT.gap,
  bottom: CARD_CONTENT.gap - FRAME_LINE + CARD_CONTENT.frameBorder,
  gap: CARD_CONTENT.gap,
  separatorOffset: DIVIDER_CLEARANCE + FRAME_LINE,
} as const;

/**
 * A payout's notice on the page's top edge, from the card's top left corner: its bottom is 2 above
 * the balances, which centre in the header, and its right end stops at the close X's clearance.
 */
export const STATION_NOTICE = {
  closeClearance: cardTitleReserve(true),
  height: TYPE.label.lineHeight + 4,
  outline: FRAME_LINE,
  top: -6,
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

/** The station card in the logical view: the safe page rect. */
export function stationCardRect(insets: EdgeBox, view: Size): Rect {
  return safeRect(insets, SAFE_MARGIN.page, view);
}
