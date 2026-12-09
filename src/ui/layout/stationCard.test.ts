import type { EdgeBox, Size } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS, safeRect } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { KEEPERS } from "../../data/keepers.ts";
import { CARD_CONTENT, SHOP_ROW, SPACING, TEXT_BUTTON } from "../../data/layout.ts";
import { NOTCH, NOTCH_VIEW } from "../../testing/deviceViews.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";
import { CONVERSATION_BOX } from "./conversationBox.ts";
import { SAFE_MARGIN } from "./core/playView.ts";
import { TYPE } from "./core/tokens.ts";
import {
  fitStationFooterGap,
  KEEPER_BLOCK,
  keeperPips,
  STATION_FOOTER,
  stationCardRect,
} from "./stationCard.ts";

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

// Every line a keeper shows: each galaxy's greetings and Cartwheel's hub's.
const GREETINGS = Object.values(KEEPERS).flatMap(({ greetings, hub }) =>
  hub ? [greetings, hub] : [greetings],
);
const fits = (line: string, width: number) =>
  lineCount(line, TYPE.body.size, "regular", () => width) <= CONVERSATION_BOX.lines;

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

describe("keeper block", () => {
  it("is the conversation box's panel, its text column 408, or 374 beside the pips", () => {
    expect([KEEPER_BLOCK.width, KEEPER_BLOCK.height]).toEqual([480, 60]);
    expect(KEEPER_BLOCK.text).toMatchObject({ width: 408, x: 8, y: 4 });
    expect(KEEPER_BLOCK.textWithPips).toBe(374);
    expect(KEEPER_BLOCK.pips).toMatchObject({ count: 3, disc: 6, gap: 4, offset: 8, width: 26 });
  });

  it("sets the pips a gap after the text column, centred on its last line", () => {
    // One line sits centred on the panel, two from 10.
    expect(keeperPips(1)).toEqual({ x: 390, y: 27 });
    expect(keeperPips(2)).toEqual({ x: 390, y: 37 });
    expect(keeperPips(1).x + KEEPER_BLOCK.pips.width).toBe(
      KEEPER_BLOCK.text.x + KEEPER_BLOCK.text.width,
    );
  });

  it("fits all eighteen first-docking lines in two lines at 374, later ones at 408", () => {
    const first = GREETINGS.flatMap(({ first }) => first);
    expect(first).toHaveLength(18);
    for (const line of first) {
      expect(fits(line, KEEPER_BLOCK.textWithPips), line).toBe(true);
    }
    for (const line of GREETINGS.flatMap(({ later }) => later)) {
      expect(fits(line, KEEPER_BLOCK.text.width), line).toBe(true);
    }
    // Art's widest, which wraps to two.
    const widest = "We Avi stand still a long time before we move. It is how we see clearly.";
    expect(measure(widest, TYPE.body.size, "regular")).toBeGreaterThan(KEEPER_BLOCK.textWithPips);
    expect(lineCount(widest, TYPE.body.size, "regular", () => KEEPER_BLOCK.textWithPips)).toBe(2);
    // Phantom's generic welcome, a gap inside each side.
    const generic = KEEPER_BLOCK.width - 2 * KEEPER_BLOCK.genericInset;
    expect(fits(CONTENT.labels.stationWelcome ?? "", generic)).toBe(true);
  });
});
