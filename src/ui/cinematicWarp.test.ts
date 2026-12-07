import { expect, it } from "vitest";

import { BURST_PEAK_MS, cinematicFrame, cinematicHeading, COVER_MS } from "./cinematicWarp.ts";

it("holds the source heading until the draw and completes the short turn at the burst", () => {
  const ready = 2400;
  expect(cinematicFrame(COVER_MS).enter).toBe(1);
  const heading = (ms: number, draw?: number) =>
    cinematicHeading(8, 48, cinematicFrame(ms, draw).bias);
  expect(heading(ready)).toBe(8);
  expect(heading(ready, ready)).toBe(8);
  expect(heading(ready + 260, ready)).toBe(60);
  expect(heading(ready + BURST_PEAK_MS, ready)).toBe(48);
  expect(cinematicFrame(ready + 260, ready).bias).toBe(0.5);
  expect(cinematicFrame(ready + BURST_PEAK_MS - 1, ready).bias).toBeLessThan(1);
  expect(cinematicFrame(ready + BURST_PEAK_MS, ready).bias).toBe(1);
  expect(heading(ready + BURST_PEAK_MS + 200, ready)).toBe(48);
  expect(cinematicFrame(ready + BURST_PEAK_MS, ready)).toMatchObject({
    arrival: true,
    pulse: 1,
    reveal: 0,
  });
  const end = cinematicFrame(ready + BURST_PEAK_MS + 50 + COVER_MS, ready);
  expect(end.reveal).toBe(1);
});

it("eases the ignition up and down over 300 ms", () => {
  expect(cinematicFrame(0).glow).toBe(0);
  expect(cinematicFrame(75).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(150).glow).toBe(1);
  expect(cinematicFrame(225).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(300).glow).toBe(0);
});

it("waits for readiness and moves the hull between anchors under overlapping local flashes", () => {
  const ready = 2600;
  const at = (t: number) => cinematicFrame(ready + t, ready, true);
  expect(cinematicFrame(ready, undefined, true)).toMatchObject({
    arrival: false,
    bias: 0,
    enter: 1,
    hullVisible: true,
    pulse: 0,
    reveal: 0,
    sourcePulse: 0,
  });
  expect(at(129)).toMatchObject({ bias: 0, hullVisible: true });
  expect(at(130)).toMatchObject({ bias: 0, hullVisible: false, sourcePulse: 1 });
  expect(at(230).sourcePulse).toBeGreaterThan(0);
  expect(at(230).pulse).toBeGreaterThan(0);
  expect(at(260).sourcePulse).toBe(0);
  expect(at(329)).toMatchObject({ arrival: false, bias: 0, hullVisible: false });
  const arrival = at(330);
  expect(arrival).toMatchObject({ arrival: true, bias: 1, hullVisible: true, pulse: 1, reveal: 0 });
  expect(at(460)).toMatchObject({ pulse: 0, reveal: 0 });
  expect(at(461).reveal).toBeGreaterThan(0);
  expect(at(460 + COVER_MS).reveal).toBe(1);
});
