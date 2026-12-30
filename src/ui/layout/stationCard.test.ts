import type { EdgeBox, Size } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS, safeRect } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { EXCHANGE_COPY } from "../../data/exchangeCopy.ts";
import { CARD_CONTENT, SHOP_ROW, SPACING, TEXT_BUTTON } from "../../data/layout.ts";
import { NOTCH, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { measure } from "../../testing/textMetrics.ts";
import { SAFE_MARGIN } from "./core/playView.ts";
import { TYPE } from "./core/tokens.ts";
import { fitStationFooterGap, STATION_FOOTER, stationCardRect } from "./stationCard.ts";
import { STORY_CHOICE_QUEST_ICON_SIZE } from "./storyPage.ts";

const VIEWS: readonly {
  readonly available: string;
  readonly insets: EdgeBox;
  readonly name: string;
  readonly top: number;
  readonly view: Size;
}[] = [
  {
    available: "688x328",
    insets: NO_INSETS,
    name: "720x360",
    top: 66,
    view: { height: 360, width: 720 },
  },
  {
    available: "671.64x325.19",
    insets: NOTCH.insets,
    name: NOTCH_VIEW.name,
    top: 64.6,
    view: NOTCH.view,
  },
  {
    available: "688x373",
    insets: NO_INSETS,
    name: "1280x720 (720x405)",
    top: 88.5,
    view: { height: 405, width: 720 },
  },
];

describe("station card", () => {
  it("fills the safe page rect at every view", () => {
    for (const { insets, name, view } of VIEWS) {
      expect(stationCardRect(insets, view), name).toEqual(safeRect(insets, SAFE_MARGIN.page, view));
    }
  });
});

describe("station footer", () => {
  it("fits the narrow five-action footer without reducing button widths", () => {
    const buttons = [67, 77, 169, 118, 98].map((width) => ({ height: 48, width }));
    expect(fitStationFooterGap({ width: 593 }, buttons)).toBe("standard");
    expect(fitStationFooterGap({ width: 592 }, buttons)).toMatchObject({ row: 15 });
    expect(fitStationFooterGap({ width: 529 }, buttons)).toMatchObject({ row: 0 });
    expect(fitStationFooterGap({ width: 528 }, buttons)).toBeUndefined();
  });

  it("keeps the standard gaps for all six buttons with the heart and the door", () => {
    const { labels } = CONTENT;
    const mark = STORY_CHOICE_QUEST_ICON_SIZE + SPACING.markGap;
    const face = (label: string, marks = 0) => ({
      height: TEXT_BUTTON.height,
      width: measure(label, TEXT_BUTTON.label.size, "bold") + 2 * TEXT_BUTTON.inset + marks,
    });
    const buttons = [
      face(labels.talk),
      face(labels.shop),
      face(labels.jobs),
      face(labels.projects, mark),
      face(EXCHANGE_COPY.title),
      face(labels.undock, mark),
    ];
    for (const { insets, name, view } of VIEWS) {
      const width = stationCardRect(insets, view).width - 2 * CARD_CONTENT.padding;
      expect(fitStationFooterGap({ width }, buttons), name).toBe("standard");
    }
  });

  it("reserves the divider while four full-height Shop rows fit by tightening their spacing", () => {
    const header = TYPE.heading.lineHeight + 2 * CARD_CONTENT.padding;
    const rows = 4 * (SHOP_ROW.height - SPACING.gap);
    // The heading line tightens to the label size, the heading gap and each row gap to 1.
    const least = TYPE.label.size + 1 + rows + 3 * 1;
    const full = TYPE.label.lineHeight + SPACING.gap + rows + 3 * SPACING.rowGap;
    const rooms = VIEWS.map(({ insets, name, view }) => {
      const { height } = stationCardRect(insets, view);
      const body =
        height - header - STATION_FOOTER.gap - TEXT_BUTTON.height - STATION_FOOTER.bottom;
      const room = body - STATION_FOOTER.bodyInset;
      expect(room, name).toBeGreaterThanOrEqual(least);
      return room;
    });
    // The 720x360 and notched phone cards are short of the full spacing; the notched phone's
    // 325.19 card is the shortest.
    expect(rooms[0]).toBe(186);
    expect(rooms[1]).toBeCloseTo(183.19, 2);
    expect(Math.max(rooms[0]!, rooms[1]!)).toBeLessThan(full);
  });
});
