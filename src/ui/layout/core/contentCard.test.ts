import { HIT_RULE, hitAround } from "@andornaut/game-kit/runtime/ui/hitAreas";
import { describe, expect, it } from "vitest";

import {
  CARD_CLOSE,
  CARD_CONTENT,
  cardHeaderLayout,
  cardTitleReserve,
  UI_FONT_FACE,
} from "./cardFrame.ts";
import {
  actionsWidth,
  CARD_WIDTH_CAPS,
  cardWidth,
  MODAL_SCREEN_MARGIN,
  rowWidth,
} from "./contentCard.ts";
import { CONTROL_ROW, TEXT_BUTTON } from "./controls.ts";
import { BUTTON_GAP, SPACING, TYPE } from "./tokens.ts";

describe("fixed modal width", () => {
  it("uses the shared width families and screen margin", () => {
    expect(CARD_WIDTH_CAPS).toEqual({ large: 688, medium: 500, small: 400 });
    expect(MODAL_SCREEN_MARGIN).toBe(16);
  });

  // Content width is not an input: a card takes its family's width, capped at the modal rect.
  it.each(["small", "medium", "large"] as const)(
    "keeps %s at its family width at 720 and 779 logical wide",
    (size) => {
      for (const view of [720, 779.08]) {
        const availableWidth = view - 2 * MODAL_SCREEN_MARGIN;
        expect(cardWidth({ availableWidth, size })).toBe(
          Math.min(CARD_WIDTH_CAPS[size], availableWidth),
        );
      }
      expect(cardWidth({ availableWidth: 688, size })).toBe(CARD_WIDTH_CAPS[size]);
    },
  );

  it("clamps the large card to a narrow game-area rect", () => {
    const size = "large";
    expect(cardWidth({ availableWidth: 380, size })).toBe(380);
    expect(cardWidth({ availableWidth: 0, size })).toBe(0);
  });

  it("does not allocate space when safe-area constraints exhaust the rect", () => {
    expect(cardWidth({ availableWidth: -10, size: "large" })).toBe(0);
  });
});

describe("card groups", () => {
  it("compose control rows from icon, gaps, label and the right-end action", () => {
    expect(rowWidth(150, CONTROL_ROW.switch.width)).toBe(16 + 8 + 150 + 8 + 32);
    expect(CONTROL_ROW.height).toBe(48);
    expect(CARD_CONTENT.rowGap).toBe(4);
  });

  it("sum intrinsic widths in rows and share the widest width in stacks", () => {
    expect(actionsWidth("row", [60, 90])).toBe(60 + 90 + 4 * TEXT_BUTTON.inset + BUTTON_GAP);
    expect(actionsWidth("row", [60, 90])).toBe(230);
    expect(actionsWidth("stack", [60, 90])).toBe(90 + 32);
    expect(actionsWidth("row", [])).toBe(0);
  });
});

describe("card header", () => {
  it("reserves the close hit target and mirrored title clearance", () => {
    expect(CARD_CLOSE.hit).toEqual(hitAround(HIT_RULE, CARD_CLOSE.art));
    expect(CARD_CLOSE.hit).toEqual({ height: 48, width: 48, x: -6, y: -6 });
    expect(cardTitleReserve(true)).toBe(CARD_CLOSE.hit.x + CARD_CLOSE.hit.width + SPACING.gap);
    expect(cardTitleReserve(true)).toBe(50);
    expect(cardTitleReserve(false)).toBe(CARD_CONTENT.padding);
  });

  it("balances the gaps above and below the title", () => {
    const { bodyTop, titleTop } = cardHeaderLayout(false, 0, 28);
    const above = titleTop - CARD_CONTENT.frameBorder;
    const below = bodyTop - (titleTop + 28);
    expect(above).toBeCloseTo(below, 9);
  });

  it("keeps the balance when the first group's content starts lower", () => {
    const { bodyTop, titleTop } = cardHeaderLayout(true, 14, 28);
    expect(bodyTop).toBe(50);
    expect(titleTop - CARD_CONTENT.frameBorder).toBeCloseTo(bodyTop + 14 - (titleTop + 28), 9);
  });

  it("balances a wrapped title's cap and descender edges", () => {
    const { lineHeight, size } = TYPE.heading;
    const { ascent, capHeight, descent } = UI_FONT_FACE;
    const leading = (lineHeight - (ascent + descent) * size) / 2;
    const firstInkTop = 4;
    const titleHeight = 2 * lineHeight;
    const { bodyTop, titleTop } = cardHeaderLayout(true, firstInkTop, titleHeight);
    const above = titleTop + leading + (ascent - capHeight) * size - CARD_CONTENT.frameBorder;
    const below = bodyTop + firstInkTop - (titleTop + titleHeight - leading);
    expect(above).toBeCloseTo(below, 9);
  });
});
