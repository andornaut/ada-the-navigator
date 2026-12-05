import { describe, expect, it } from "vitest";

import { FOCUS_RING, TEXT_BUTTON } from "./core/controls.ts";
import { BUTTON_GAP, SPACING } from "./core/tokens.ts";
import { glyphOffset, SHOP_ROW, shopColumns, shopListWidth, shopRowHeight } from "./shopCard.ts";

// art/layout.md "Shop item row", value for value.
describe("shop item row", () => {
  it("centres 20 icons at 8, the 24 upgrade composite at 6 and the 32 swatch at 2", () => {
    expect(glyphOffset(SHOP_ROW.glyph.icon)).toBe(8);
    expect(glyphOffset(SHOP_ROW.glyph.upgrade)).toBe(6);
    expect(glyphOffset(SHOP_ROW.glyph.swatch)).toBe(2);
  });

  it("keeps two-line item controls at the standard height and expands wrapped details", () => {
    expect(shopRowHeight(2 * SHOP_ROW.nameLine)).toBe(TEXT_BUTTON.height);
    expect(shopRowHeight(3 * SHOP_ROW.nameLine)).toBe(TEXT_BUTTON.height + SHOP_ROW.nameLine);
  });
});

describe("shop item list", () => {
  it("fits row columns without reserving space for a scrollbar", () => {
    expect(shopListWidth(1, 250)).toBe(250);
    // The item grid's columns are buttons side by side, BUTTON_GAP apart.
    expect(shopListWidth(2, 250)).toBe(2 * 250 + BUTTON_GAP);
  });

  it("uses two columns only when they and the panel padding fit the available width", () => {
    const fits = shopListWidth(2, 250) + 2 * SPACING.panelPadding + 2 * FOCUS_RING.outset;
    expect(shopColumns(fits, 250)).toBe(2);
    expect(shopColumns(fits - 1, 250)).toBe(1);
  });
  it("uses additional complete columns on wide landscapes without shrinking rows", () => {
    const fits = shopListWidth(4, 250) + 2 * SPACING.panelPadding + 2 * FOCUS_RING.outset;
    expect(shopColumns(fits, 250)).toBe(4);
    expect(shopColumns(fits - 1, 250)).toBe(3);
    expect(shopColumns(100, 250)).toBe(1);
  });
});
