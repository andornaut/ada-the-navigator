import { expect, it } from "vitest";

import { BURST_PEAK_MS, cinematicFrame, cinematicHeading, COVER_MS } from "./cinematicWarp.ts";

it("holds a moving hull until the draw, turns along the short arc and reaches the target heading at the burst", () => {
  const ready = 2400;
  expect(cinematicFrame(COVER_MS).enter).toBe(1);
  expect(cinematicFrame(ready).turn).not.toBe(0);
  expect(cinematicFrame(ready, ready).turn).toBe(cinematicFrame(ready).turn);
  expect(cinematicHeading(8, 48, 0.5, 0)).toBe(60);
  expect(cinematicHeading(8, 48, 1, 0)).toBe(48);
  expect(cinematicFrame(ready + 260, ready).bias).toBe(0.5);
  expect(cinematicFrame(ready + BURST_PEAK_MS - 1, ready).bias).toBeLessThan(1);
  expect(cinematicFrame(ready + BURST_PEAK_MS, ready).bias).toBe(1);
  const duringReveal = cinematicFrame(ready + BURST_PEAK_MS + 200, ready);
  expect(Math.hypot(duringReveal.offset.x, duringReveal.offset.y)).toBeGreaterThan(0);
  expect(cinematicFrame(ready + BURST_PEAK_MS, ready)).toMatchObject({
    arrival: true,
    pulse: 1,
    reveal: 0,
  });
  const end = cinematicFrame(ready + BURST_PEAK_MS + 50 + COVER_MS, ready);
  expect(end.reveal).toBe(1);
  expect(Math.hypot(end.offset.x, end.offset.y)).toBe(0);
});

it("eases the ignition up and down over 300 ms", () => {
  expect(cinematicFrame(0).glow).toBe(0);
  expect(cinematicFrame(75).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(150).glow).toBe(1);
  expect(cinematicFrame(225).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(300).glow).toBe(0);
});
