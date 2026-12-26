import { describe, expect, it } from "vitest";

import { type FrameView, idleFrame } from "./frameDemand.ts";

const STILL: FrameView = {
  covered: false,
  docked: false,
  flightLive: false,
  motion: false,
  paused: false,
  screen: "start",
};

describe("idle frames", () => {
  it("lets still screens sleep", () => {
    expect(idleFrame(STILL)).toBe(true);
    expect(idleFrame({ ...STILL, screen: "selector" })).toBe(true);
    expect(idleFrame({ ...STILL, covered: true, screen: "story" })).toBe(true);
    expect(idleFrame({ ...STILL, paused: true, screen: "space" })).toBe(true);
    expect(idleFrame({ ...STILL, docked: true, screen: "space" })).toBe(true);
  });

  it("keeps flight, motion and uncovered pages awake", () => {
    expect(idleFrame({ ...STILL, flightLive: true, screen: "space" })).toBe(false);
    expect(idleFrame({ ...STILL, screen: "space" })).toBe(false);
    expect(idleFrame({ ...STILL, screen: "story" })).toBe(false);
    expect(idleFrame({ ...STILL, motion: true })).toBe(false);
    expect(idleFrame({ ...STILL, motion: true, paused: true, screen: "space" })).toBe(false);
  });
});
