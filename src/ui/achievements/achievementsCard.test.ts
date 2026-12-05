import { describe, expect, it } from "vitest";

import { ACHIEVEMENTS } from "../../data/achievements.ts";
import { CONTENT } from "../../data/content.ts";
import { SCREEN } from "../../data/screen.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";
import { SPACING, TYPE } from "../layout/core/tokens.ts";
import {
  achievementColumnWidth,
  achievementPage,
  achievementPages,
  ACHIEVEMENTS_CARD,
  ACHIEVEMENTS_PER_PAGE,
  fillCount,
} from "./achievementsCard.ts";

describe("Achievements card", () => {
  it("pages the 26 entries four to a page, in Gameplay's order", () => {
    expect(ACHIEVEMENTS_PER_PAGE).toBe(4);
    expect(ACHIEVEMENTS).toHaveLength(26);
    expect(achievementPages(ACHIEVEMENTS.length)).toBe(7);
    const pages = [0, 1, 2, 3, 4, 5, 6].map((page) => achievementPage(ACHIEVEMENTS, page));
    expect(pages.map((entries) => entries.length)).toEqual([4, 4, 4, 4, 4, 4, 2]);
    expect(pages.flat()).toEqual(ACHIEVEMENTS);
    expect(achievementPages(0)).toBe(1);
  });

  // The modal rect's width: the view less max(16, inset) on each side.
  const available = (view: number, inset = 0) => view - 2 * Math.max(SPACING.pageInset, inset);

  it("fits each name and count on one line and each condition in two at the narrowest view", () => {
    const column = achievementColumnWidth(available(SCREEN.width, 43));
    const text = column - ACHIEVEMENTS_CARD.badge - ACHIEVEMENTS_CARD.badgeGap;
    // The widest count a locked entry can show.
    const widest = fillCount(CONTENT.labels.achievementProgress ?? "", 99, 99);
    const count = measure(widest, TYPE.body.size, "regular");
    for (const entry of ACHIEVEMENTS) {
      const name = measure(entry.name, TYPE.label.size, "bold");
      const line = name + (entry.counted ? ACHIEVEMENTS_CARD.badgeGap + count : 0);
      expect(line, entry.name).toBeLessThanOrEqual(text);
      expect(
        lineCount(entry.condition, TYPE.body.size, "regular", () => text),
        entry.condition,
      ).toBeLessThanOrEqual(ACHIEVEMENTS_CARD.conditionLines);
    }
  });
});
