import { hudRect, NO_INSETS, safeRect } from "@andornaut/game-kit/runtime/view/playView";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createViewScaleBridge, readViewUnit } from "../../layoutDom/viewScaleBridge.ts";
import { VIEW_PROPERTIES, viewStyle } from "./css.ts";
import { HUD_AREA, SAFE_MARGIN } from "./playView.ts";
import { playLayout, VIEW_SCALE_EVENT, viewProperties } from "./viewScale.ts";

afterEach(() => vi.unstubAllGlobals());

// A page whose <html> computes the turned-frame stylesheet's --inset-* to insets, in CSS px.
function insetPage(insets: Record<string, number>) {
  const window = new EventTarget();
  const document = {
    defaultView: Object.assign(window, {
      MutationObserver: class {
        disconnect() {}
        observe() {}
      },
      getComputedStyle: () => ({
        getPropertyValue: (name: string) => {
          const side = /^--inset-(\w+)$/.exec(name)?.[1];
          return side === undefined ? "" : `${insets[side]}px`;
        },
      }),
    }),
    documentElement: {},
  };
  const properties = new Map<string, string>();
  const host = {
    ownerDocument: document,
    style: {
      getPropertyValue: (name: string) => properties.get(name) ?? "",
      setProperty: (name: string, value: string) => properties.set(name, value),
    },
  } as unknown as HTMLElement;
  vi.stubGlobal("window", window);
  return { host, properties, window };
}

describe("frame inset layout", () => {
  it("lays out against the page frame's insets, both sides the larger side inset", () => {
    const insets = { bottom: 21, left: 0, right: 62, top: 0 };
    const { host, properties, window } = insetPage(insets);
    const size = { height: 402, width: 874 };
    const bridge = createViewScaleBridge(host, size);
    const layout = bridge.update();
    expect(layout).toEqual(playLayout(insets, size));
    expect(layout.cssInsets).toEqual({ bottom: 21, left: 62, right: 62, top: 0 });
    expect(layout.insets.left).toBeCloseTo(62 / layout.s, 10);
    for (const [side, value] of Object.entries(layout.cssInsets)) {
      expect(properties.get(VIEW_PROPERTIES.safe(side as keyof typeof insets))).toBe(`${value}px`);
    }
    expect(hudRect(HUD_AREA, layout.insets, layout.view)).toEqual(
      hudRect(HUD_AREA, { ...layout.insets, left: 0 }, layout.view),
    );
    expect(safeRect(layout.insets, SAFE_MARGIN.page, layout.view).x).toBeCloseTo(62 / layout.s, 10);
    // A later inset change applies on the next resize, and dispose stops following.
    insets.bottom = 0;
    window.dispatchEvent(new Event("resize"));
    expect(bridge.update().cssInsets.bottom).toBe(0);
    bridge.dispose();
    insets.bottom = 34;
    window.dispatchEvent(new Event("resize"));
    expect(bridge.update().cssInsets.bottom).toBe(0);
  });

  it("lays out without insets on a page without the frame's inset properties", () => {
    vi.stubGlobal("window", new EventTarget());
    const properties = new Map<string, string>();
    const host = {
      style: {
        getPropertyValue: (name: string) => properties.get(name) ?? "",
        setProperty: (name: string, value: string) => properties.set(name, value),
      },
    } as unknown as HTMLElement;
    const size = { height: 390, width: 844 };
    const bridge = createViewScaleBridge(host, size);
    expect(bridge.update()).toEqual(playLayout(NO_INSETS, size));
    expect(properties.get(VIEW_PROPERTIES.safe("left"))).toBe("0px");
    bridge.dispose();
  });

  it("recalculates scale and orientation once per changed geometry and retains the last valid size", () => {
    const window = new EventTarget();
    vi.stubGlobal("window", window);
    const changed = vi.fn();
    window.addEventListener(VIEW_SCALE_EVENT, changed);
    const properties = new Map<string, string>();
    const setProperty = vi.fn((name: string, value: string) => properties.set(name, value));
    const size = { height: 0, width: 0 };
    const bridge = createViewScaleBridge(
      {
        style: { getPropertyValue: (name: string) => properties.get(name) ?? "", setProperty },
      } as unknown as HTMLElement,
      size,
    );
    expect(setProperty.mock.calls).toEqual([["--ui-unit", "var(--ada-unit, 1)"]]);
    bridge.update();
    expect(changed).not.toHaveBeenCalled();
    Object.assign(size, { height: 390, width: 844 });
    const landscape = bridge.update();
    expect(changed).toHaveBeenCalledTimes(1);
    bridge.update();
    expect(changed).toHaveBeenCalledTimes(1);
    Object.assign(size, { height: 844, width: 390 });
    const portrait = bridge.update();
    expect(portrait.s).not.toBe(landscape.s);
    expect(Object.fromEntries(viewProperties(portrait))[VIEW_PROPERTIES.unit]).toBe(
      String(portrait.s),
    );
    expect(properties.get(VIEW_PROPERTIES.unit)).toBe(String(portrait.s));
    expect(changed).toHaveBeenCalledTimes(2);
    Object.assign(size, { height: 0, width: 0 });
    expect(bridge.update()).toBe(portrait);
    expect(changed).toHaveBeenCalledTimes(2);
    bridge.dispose();
    bridge.dispose();
  });

  it("reads a fractional unit through the owning document and defaults a missing unit to one", () => {
    const properties = new Map<Element, string>();
    const page = {
      defaultView: {
        getComputedStyle: (node: Element) => ({
          getPropertyValue: (name: string) =>
            name === "--ui-unit" ? (properties.get(node) ?? "") : "",
        }),
      },
    };
    const node = { ownerDocument: page } as unknown as Element;
    vi.stubGlobal("getComputedStyle", () => {
      throw new Error("Used outer document");
    });
    expect(readViewUnit(node)).toBe(1);
    properties.set(node, "1.625");
    expect(readViewUnit(node)).toBe(1.625);
    const unmountedDocument = { ownerDocument: { defaultView: null } } as unknown as Element;
    expect(readViewUnit(unmountedDocument)).toBe(1);
  });

  it("leaves the page frame's insets to the turned-frame stylesheet", () => {
    const css = viewStyle([1, 2, 4]);
    expect(css).not.toContain("--inset-");
    expect(css).not.toContain("--ada-safe-");
  });
});
