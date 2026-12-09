import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import {
  hudRect,
  logicalView,
  NO_INSETS,
  safeInsets,
} from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { DISPLAY, FRAME } from "../../../art/tools/ship-model.ts";
import { SCREEN } from "../../data/screen.ts";
import { SHIP_HEADINGS } from "../../model/nose.ts";
import { NOTCH } from "../../testing/deviceViews.ts";
import { SHIPPED_SHIP_SOURCES } from "../../testing/shippedShipSources.ts";
import {
  CONVERSATION_BOX,
  conversationBoxRect,
  conversationShipClearance,
  conversationSpeakerLayout,
  conversationTabTop,
  conversationTextTop,
} from "./conversationBox.ts";
import { PILL } from "./core/controls.ts";
import {
  HUD_AMMO_COUNT,
  HUD_AREA,
  HUD_BUTTON,
  HUD_BUTTON_INSET,
  HUD_ROW,
  hudButtonTarget,
  PAUSE_BUTTON,
  SAFE_MARGIN,
  type Size,
  STATUS_PILL,
} from "./core/playView.ts";
import { TYPE } from "./core/tokens.ts";

// The notched phone and a desktop CSS box, at the logical view each gives.
const BASE = { height: 360, width: 720 };
const DESKTOP = logicalView(SCREEN, { height: 720, width: 1280 });

const VIEWS = [
  ["the notched phone", NOTCH.view, NOTCH.insets],
  ["a desktop", DESKTOP, NO_INSETS],
] as const;

describe("conversation box", () => {
  it.each(VIEWS)(
    "sits centred 5 below the count pills and at most 480 wide on %s",
    (_name, view, insets) => {
      const box = conversationBoxRect(insets, view);
      const hud = hudRect(HUD_AREA, insets, view);
      const pillBottom = hud.y + hudButtonTarget(0).y + HUD_AMMO_COUNT.top + HUD_AMMO_COUNT.height;
      expect(HUD_AMMO_COUNT.clearance).toBe(5);
      expect(box.y).toBe(pillBottom + HUD_AMMO_COUNT.clearance);
      expect(box.y).toBe(hud.y + 54.5);
      expect(box.width).toBeLessThanOrEqual(480);
      expect(box.x + box.width / 2).toBeCloseTo(view.width / 2);
      expect(box.x).toBeGreaterThanOrEqual(Math.max(SAFE_MARGIN.page, insets.left));
    },
  );

  it("spans 120, 66.5 to 600, 126.5 on the base view, its tab from 56.5", () => {
    expect(conversationBoxRect(NO_INSETS, BASE)).toEqual({
      height: 60,
      width: 480,
      x: 120,
      y: 66.5,
    });
    expect(conversationTabTop(NO_INSETS, BASE)).toBe(56.5);
  });

  it("puts the tab top below the pill by 14, the discs by 11.5, targets by 4", () => {
    const hud = hudRect(HUD_AREA, NO_INSETS, BASE);
    const tabTop = conversationTabTop(NO_INSETS, BASE) - hud.y;
    expect(tabTop).toBe(44.5);
    expect(tabTop - (STATUS_PILL.y + STATUS_PILL.pill.height)).toBe(14);
    // The +N labels sit under their counts and draw over the tab and the box.
    expect(STATUS_PILL.y + (PILL.height - TYPE.label.lineHeight) / 2 + STATUS_PILL.tick.top).toBe(
      33.5,
    );
    const target = hudButtonTarget(0);
    expect(tabTop - (target.y + HUD_BUTTON_INSET.disc + HUD_BUTTON.disc)).toBe(11.5);
    expect(tabTop - (target.y + HUD_BUTTON.target)).toBe(4);
    // The tab shares rows with count pills, and clears the pause press area below it.
    expect(target.y + HUD_AMMO_COUNT.top + HUD_AMMO_COUNT.height).toBeGreaterThan(tabTop);
    expect(tabTop - (PAUSE_BUTTON.hit.y + PAUSE_BUTTON.hit.height)).toBe(1.75);
  });

  it("takes the page width when that is narrower than 480", () => {
    const narrow = conversationBoxRect({ bottom: 0, left: 130, right: 130, top: 0 }, BASE);
    expect(narrow.width).toBe(460);
  });

  // The shipped idle heading's rise above the pivot, from its standalone SVG's highest vertex.
  const shippedRise = (heading: number) => {
    const { svg } = SHIPPED_SHIP_SOURCES!.standaloneClassic(heading)!;
    const ys = [...svg.matchAll(/[\d.]+,([\d.]+)/g)].map((match) => Number(match[1]));
    return ((FRAME / 2 - Math.min(...ys)) * DISPLAY) / FRAME;
  };

  it("rises to the highest drawn hull point of Art's 64 idle headings, at the same 45-degree orientation", () => {
    const rises = Array.from({ length: SHIP_HEADINGS }, (_, heading) => shippedRise(heading));
    const highest = Math.max(...rises);
    const peakHeading = rises.indexOf(highest);
    expect(peakHeading).toBe(SHIP_HEADINGS / 8);
    expect((peakHeading * 360) / SHIP_HEADINGS).toBe(45);
    expect(highest).toBeLessThanOrEqual(CONVERSATION_BOX.ship.hullRise);
    expect(CONVERSATION_BOX.ship.hullRise).toBe(Math.ceil(highest * 100) / 100);
  });

  it("keeps at least 24 clear above Ada's ship on a notched phone", () => {
    expect(conversationShipClearance(NOTCH.insets, NOTCH.view)).toBeGreaterThanOrEqual(
      CONVERSATION_BOX.shipClearance,
    );
  });

  it("puts Ada's portrait frame 4 inside the left and everyone else's 4 inside the right", () => {
    const left = conversationSpeakerLayout(true, "left", 480);
    const right = conversationSpeakerLayout(true, "right", 480);
    expect(left.frame).toEqual({ height: 52, width: 52, x: 4, y: 4 });
    expect(left.slot).toEqual({ height: 48, width: 48, x: 6, y: 6 });
    expect(right.frame).toEqual({ height: 52, width: 52, x: 424, y: 4 });
    expect(right.slot).toEqual({ height: 48, width: 48, x: 426, y: 6 });
  });

  it.each([
    ["left", 64],
    ["right", 8],
  ] as const)("gives the %s speaker a 408 left-aligned column at %i", (side, x) => {
    const { text } = conversationSpeakerLayout(true, side, 480);
    expect(text).toEqual({ align: "left", height: 52, width: 408, x, y: 4 });
  });

  it("gives a speaker without a portrait the full text column and a left name tab", () => {
    const side = "left";
    const layout = conversationSpeakerLayout(false, side, 480);
    expect(layout.frame).toBeNull();
    expect(layout.slot).toBeNull();
    expect(layout.text).toEqual({ align: "left", height: 52, width: 464, x: 8, y: 4 });
    expect(layout.text.x + layout.text.width).toBe(480 - CONVERSATION_BOX.textGap);
    // The tab sits at the left end, 8 in.
    expect(layout.nameTab).toEqual({ end: "left", inset: 8, y: -10 });
  });

  it("anchors every name tab 10 above the panel's left end: 8 in, or 64 past Ada's frame", () => {
    // Ada's tab starts SPACING.gap past her left portrait frame, over the text column's left.
    expect(conversationSpeakerLayout(true, "left", 480).nameTab).toEqual({
      end: "left",
      inset: 64,
      y: -10,
    });
    expect(conversationSpeakerLayout(true, "left", 480).text.x).toBe(64);
    expect(conversationSpeakerLayout(true, "right", 480).nameTab).toEqual({
      end: "left",
      inset: 8,
      y: -10,
    });
  });

  it("centres one line's box at 20 and two lines' at 10, below the tab's 10 inside the panel", () => {
    expect(conversationTextTop(1)).toBe(20);
    expect(conversationTextTop(2)).toBe(10);
    expect(conversationTextTop(3)).toBe(10);
    expect(conversationTextTop(2)).toBeGreaterThanOrEqual(
      CONVERSATION_BOX.tab.height - CONVERSATION_BOX.tab.overhang,
    );
  });
});

describe("tab clearance on every view", () => {
  // CSS sizes with odd and even logical widths, bands on either axis and the exact 2:1 base.
  const sizes: Size[] = [{ height: 360, width: 720 }];
  for (let width = 600; width <= 2600; width += 37) {
    for (const height of [300, 346, 390, 405, 720, 768, 1080]) {
      sizes.push({ height, width });
    }
  }
  const insetCases: readonly EdgeBox[] = [
    NO_INSETS,
    { bottom: 21, left: 47, right: 47, top: 0 },
    { bottom: 21, left: 47, right: 0, top: 0 },
    { bottom: 0, left: 0, right: 59, top: 0 },
    { bottom: 0, left: 43.4, right: 12.6, top: 0 },
    { bottom: 34, left: 0, right: 0, top: 47 },
  ];
  // Art's widest tabs (art/layout.md "Tab clearance"): Ada's "Ada" and "Unknown voice", each its
  // label plus a mark gap each side.
  const ADA_TAB = 42.23;
  const WIDEST_TAB = 129.35;
  type Span = {
    readonly bottom: number;
    readonly left: number;
    readonly right: number;
    readonly top: number;
  };
  const overlap = (a: Span, b: Span) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it("keeps every tab off the count pills and pause, and the box below the HUD row", () => {
    for (const css of sizes) {
      const view = logicalView(SCREEN, css);
      for (const cssInsets of insetCases) {
        const insets = safeInsets(1, cssInsets);
        const label = `${css.width}x${css.height} ${JSON.stringify(cssInsets)}`;
        const hud = hudRect(HUD_AREA, insets, view);
        const box = conversationBoxRect(insets, view);
        const tabTop = conversationTabTop(insets, view);
        const tab = (inset: number, width: number): Span => ({
          bottom: tabTop + CONVERSATION_BOX.tab.height,
          left: box.x + inset,
          right: box.x + inset + width,
          top: tabTop,
        });
        const ada = conversationSpeakerLayout(true, "left", box.width).nameTab.inset;
        const other = conversationSpeakerLayout(true, "right", box.width).nameTab.inset;
        const tabs = [tab(ada, ADA_TAB), tab(other, WIDEST_TAB), tab(ada, WIDEST_TAB)];
        // Every weapon column up to six weapons; a count pill is never wider than its target.
        const columns: Span[] = [0, 1, 2, 3, 4, 5].map((index) => {
          const target = hudButtonTarget(index);
          return {
            bottom: hud.y + target.y + HUD_AMMO_COUNT.top + HUD_AMMO_COUNT.height,
            left: hud.x + hud.width + target.x,
            right: hud.x + hud.width + target.x + target.width,
            top: hud.y + target.y,
          };
        });
        const pause: Span = {
          bottom: hud.y + PAUSE_BUTTON.hit.y + PAUSE_BUTTON.hit.height,
          left: hud.x + PAUSE_BUTTON.hit.x,
          right: hud.x + PAUSE_BUTTON.hit.x + PAUSE_BUTTON.hit.width,
          top: hud.y + PAUSE_BUTTON.hit.y,
        };
        for (const nameTab of tabs) {
          for (const column of columns) {
            expect(overlap(nameTab, column), `${label} tab against a weapon column`).toBe(false);
          }
          expect(overlap(nameTab, pause), `${label} tab against pause`).toBe(false);
        }
        // The box starts below the whole HUD row and the count pills.
        expect(box.y, label).toBeGreaterThanOrEqual(hud.y + HUD_ROW.bottom);
        for (const column of columns) {
          expect(box.y - column.bottom, label).toBeCloseTo(HUD_AMMO_COUNT.clearance, 9);
        }
      }
    }
  });
});
