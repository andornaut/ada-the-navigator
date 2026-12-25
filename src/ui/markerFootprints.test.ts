import { afterEach, describe, expect, it, vi } from "vitest";

import { VIEW_PROPERTIES } from "./layout/core/css.ts";
import { markerFootprints } from "./markerFootprints.ts";

function fixture() {
  const node = {
    closest: () => null,
    getBoundingClientRect: () => ({ height: 20, left: 150, top: 70, width: 40, x: 150, y: 70 }),
    getClientRects: () => [{}],
  };
  const style = {
    display: "block",
    getPropertyValue: (name: string) =>
      name === "--ui-unit" ? "2" : name === VIEW_PROPERTIES.areaTop ? "4px" : "10px",
    opacity: "1",
    visibility: "visible",
  };
  vi.stubGlobal("getComputedStyle", () => style);
  const host = {
    getBoundingClientRect: () => ({ left: 100, top: 50, x: 100, y: 50 }),
    ownerDocument: { defaultView: { getComputedStyle } },
  } as unknown as HTMLElement;
  const doc = { querySelectorAll: () => [node] } as unknown as Document;
  return { doc, host, node, style };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("actual marker avoidance footprints", () => {
  it("converts only occupied CSS rectangles into logical game-area coordinates", () => {
    const f = fixture();
    // Less the game area's 10 CSS px left band and 4 CSS px top band, at 2 CSS px per logical px.
    expect(markerFootprints(f.doc, f.host)).toEqual([{ height: 10, width: 20, x: 20, y: 8 }]);
    expect(markerFootprints(f.doc, null)).toEqual([]);
  });
  it.each([
    { left: 300, top: 200, turn: 90 },
    { left: 76, top: 746, turn: -90 },
  ])("measures in the frame axes at $turn degrees", ({ left, top, turn }) => {
    const f = fixture();
    f.node.getBoundingClientRect = () => ({ height: 40, left, top, width: 20, x: left, y: top });
    const host = {
      getBoundingClientRect: () => ({ height: 744, left: 0, top: 121, width: 396, x: 0, y: 121 }),
      ownerDocument: {
        defaultView: { getComputedStyle },
        documentElement: {
          getAttribute: (name: string) => (name === "data-frame-turn" ? String(turn) : null),
        },
      },
    } as unknown as HTMLElement;
    expect(markerFootprints(f.doc, host)).toEqual([{ height: 10, width: 20, x: 34.5, y: 36 }]);
  });
  it("reads layout once in 100 ms, and gives each caller a list of its own", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    const f = fixture();
    const read = vi.spyOn(f.node, "getBoundingClientRect");
    const first = markerFootprints(f.doc, f.host);
    first.push({ height: 1, width: 1, x: 0, y: 0 });
    vi.advanceTimersByTime(99);
    expect(markerFootprints(f.doc, f.host)).toHaveLength(1);
    expect(read).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(1);
    markerFootprints(f.doc, f.host);
    expect(read).toHaveBeenCalledTimes(2);
  });
  it("avoids the rendered game notice box, #game-status", () => {
    const f = fixture();
    const selectors: string[] = [];
    const doc = {
      querySelectorAll: (selector: string) => {
        selectors.push(selector);
        return [];
      },
    } as unknown as Document;
    markerFootprints(doc, f.host);
    const names = selectors.join(",").split(",");
    expect(names).toContain("#game-status");
    expect(names).not.toContain("#game-notice");
  });
  it.each(["hidden", "transparent", "no-layout", "empty"])("omits %s UI", (kind) => {
    const f = fixture();
    if (kind === "hidden") {
      f.style.visibility = "hidden";
    }
    if (kind === "transparent") {
      f.style.opacity = "0";
    }
    if (kind === "no-layout") {
      f.node.getClientRects = () => [];
    }
    if (kind === "empty") {
      f.node.getBoundingClientRect = () => ({ height: 0, left: 0, top: 0, width: 0, x: 0, y: 0 });
    }
    expect(markerFootprints(f.doc, f.host)).toEqual([]);
  });
});
