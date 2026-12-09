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

afterEach(() => vi.unstubAllGlobals());
describe("actual marker avoidance footprints", () => {
  it("converts only occupied CSS rectangles into logical game-area coordinates", () => {
    const f = fixture();
    // Less the game area's 10 CSS px left band and 4 CSS px top band, at 2 CSS px per logical px.
    expect(markerFootprints(f.doc, f.host)).toEqual([{ height: 10, width: 20, x: 20, y: 8 }]);
    expect(markerFootprints(f.doc, null)).toEqual([]);
  });
  it("measures in the turned frame's axes, which the page's boxes swap", () => {
    const f = fixture();
    f.node.getBoundingClientRect = () => ({
      height: 40,
      left: 300,
      top: 200,
      width: 20,
      x: 300,
      y: 200,
    });
    // <body> drawn turned by 90 (game-kit readFrameTurn).
    const body = {};
    const host = {
      getBoundingClientRect: () => ({ height: 744, left: 0, top: 121, width: 396, x: 0, y: 121 }),
      ownerDocument: {
        body,
        defaultView: {
          getComputedStyle: (element: unknown) =>
            element === body
              ? { transform: "matrix(6.12323e-17, 1, -1, 6.12323e-17, 396, 0)" }
              : getComputedStyle(element as Element),
        },
      },
    } as unknown as HTMLElement;
    // Frame x runs down the page from the host's top, frame y leftward from its right edge.
    expect(markerFootprints(f.doc, host)).toEqual([{ height: 10, width: 20, x: 34.5, y: 36 }]);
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
