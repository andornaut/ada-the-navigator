import { describe, expect, it } from "vitest";

import {
  columnGroups,
  type FocusBox,
  type FocusTarget,
  keyFocusOrder,
  rowOrder,
  visualFocusOrder,
} from "../../tools/focus-order.ts";

const box = (x: number, y: number, width = 40, height = 20): FocusBox => ({ height, width, x, y });
const target = (label: string, at: FocusBox, extra: Partial<FocusTarget> = {}): FocusTarget => ({
  box: at,
  close: false,
  group: -1,
  key: label,
  label,
  ...extra,
});
const labels = (targets: readonly FocusTarget[]) => targets.map(({ label }) => label);

describe("rowOrder", () => {
  it("reads each row left to right and the rows top to bottom", () => {
    const order = rowOrder([
      target("bottom-right", box(100, 60)),
      target("top-right", box(100, 0)),
      target("bottom-left", box(0, 60)),
      target("top-left", box(0, 0)),
    ]);
    expect(labels(order)).toEqual(["top-left", "top-right", "bottom-left", "bottom-right"]);
  });

  it("keeps a taller or offset face in the row its centre falls in", () => {
    // A centred pager between two pinned footer buttons, 4 px lower and taller.
    const order = rowOrder([
      target("primary", box(300, 100)),
      target("pager", box(150, 96, 60, 28)),
      target("secondary", box(0, 102)),
    ]);
    expect(labels(order)).toEqual(["secondary", "pager", "primary"]);
  });

  it("starts a new row below a face whose centre falls outside the row", () => {
    const order = rowOrder([target("lower-left", box(0, 25)), target("upper-right", box(100, 0))]);
    expect(labels(order)).toEqual(["upper-right", "lower-left"]);
  });
});

describe("visualFocusOrder", () => {
  it("puts the close X last whatever its place", () => {
    const order = visualFocusOrder([
      target("close", box(500, 0, 24, 24), { close: true }),
      target("body", box(100, 50)),
      target("secondary", box(0, 200)),
      target("primary", box(300, 200)),
    ]);
    expect(labels(order)).toEqual(["body", "secondary", "primary", "close"]);
  });

  it("takes the groups in turn, each in its own order, then the rest, then the close X", () => {
    const order = visualFocusOrder(
      [
        target("close", box(500, 0, 24, 24), { close: true }),
        target("footer", box(0, 300)),
        target("place-low-left", box(0, 200), { group: 1 }),
        target("place-high-right", box(300, 100, 20, 20), { group: 1 }),
        // Centre order: this place's centre (y 120) is below the high place's (y 110), above the low one's.
        target("place-tall", box(150, 100, 20, 40), { group: 1 }),
        target("zoom-in", box(60, 0), { group: 0 }),
        target("zoom-out", box(0, 0), { group: 0 }),
      ],
      [{ selector: "tools" }, { order: "centres", selector: "places" }],
    );
    expect(labels(order)).toEqual([
      "zoom-out",
      "zoom-in",
      "place-high-right",
      "place-tall",
      "place-low-left",
      "footer",
      "close",
    ]);
  });

  it("reads route markers left to right whatever their heights", () => {
    const order = visualFocusOrder(
      [
        target("third", box(200, 10), { group: 0 }),
        target("first", box(0, 80), { group: 0 }),
        target("second", box(100, 40), { group: 0 }),
      ],
      [{ order: "across", selector: "markers" }],
    );
    expect(labels(order)).toEqual(["first", "second", "third"]);
  });

  it("reads side-by-side columns down each column, the columns left to right", () => {
    const groups = columnGroups(".columns", 2);
    expect(groups.map(({ selector }) => selector)).toEqual([
      ".columns > :nth-child(1) *",
      ".columns > :nth-child(2) *",
    ]);
    const order = visualFocusOrder(
      [
        target("right-top", box(200, 0), { group: 1 }),
        target("left-bottom", box(0, 60), { group: 0 }),
        target("right-bottom", box(200, 60), { group: 1 }),
        target("left-top", box(0, 0), { group: 0 }),
      ],
      groups,
    );
    expect(labels(order)).toEqual(["left-top", "left-bottom", "right-top", "right-bottom"]);
  });
});

describe("keyFocusOrder", () => {
  it("keeps the order for Tab and the forward arrow keys", () => {
    for (const key of ["Tab", "ArrowDown", "ArrowRight"]) {
      expect(keyFocusOrder(["a", "b", "c"], key)).toEqual(["a", "b", "c"]);
    }
  });

  it("wraps a back key from the first control to the last, then runs back up", () => {
    for (const key of ["ArrowUp", "ArrowLeft", "Shift+Tab"]) {
      expect(keyFocusOrder(["a", "b", "c"], key)).toEqual(["a", "c", "b"]);
    }
    expect(keyFocusOrder([], "ArrowUp")).toEqual([]);
  });
});
