import { describe, expect, it } from "vitest";

import { touchControlsActive, useDiscShown } from "./coarsePointer.ts";

function host(matches: boolean, maxTouchPoints = 0) {
  const list = { matches } as MediaQueryList;
  return { matchMedia: () => list, navigator: { maxTouchPoints } };
}

describe("touch-only joysticks", () => {
  it("shows and accepts joysticks only on a coarse pointer while enabled and unobstructed", () => {
    expect(touchControlsActive(host(true), true, false)).toBe(true);
    expect(touchControlsActive(host(false), true, false)).toBe(false);
    expect(touchControlsActive(host(true), false, false)).toBe(false);
    expect(touchControlsActive(host(true), true, true)).toBe(false);
  });

  it("shows Use in reach on touchscreen and touch input devices", () => {
    expect(useDiscShown(host(true), true, true, false)).toBe(true);
    expect(useDiscShown(host(false, 1), true, true, false)).toBe(true);
    expect(useDiscShown(host(false), true, true, true)).toBe(true);
    expect(useDiscShown(host(false), true, true, false)).toBe(false);
    expect(useDiscShown(host(true), false, true, false)).toBe(false);
    expect(useDiscShown(host(true), true, false, true)).toBe(false);
  });
});
