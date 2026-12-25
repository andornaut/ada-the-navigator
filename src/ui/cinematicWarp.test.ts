import { expect, it } from "vitest";

import { cinematicFrame, COVER_MS, revealAfterMs } from "./cinematicWarp.ts";

const both = { destination: true, source: true };

it("starts the reveal as soon as the last actual hull flash ends", () => {
  const ready = 2400;
  for (const [source, destination, end] of [
    [false, false, 0],
    [false, true, 260],
    [true, false, 260],
    [true, true, 460],
  ] as const) {
    const hulls = { destination, source };
    expect(revealAfterMs(hulls)).toBe(end);
    expect(cinematicFrame(ready, undefined, hulls).reveal).toBe(0);
    expect(cinematicFrame(ready + 130, ready, hulls).sourcePulse).toBe(Number(source));
    expect(cinematicFrame(ready + (source ? 330 : 130), ready, hulls).pulse).toBe(
      Number(destination),
    );
    expect(cinematicFrame(ready + end, ready, hulls).reveal).toBe(0);
    expect(cinematicFrame(ready + end + 1, ready, hulls).reveal).toBeGreaterThan(0);
  }
});

it("eases the ignition up and down over 300 ms", () => {
  expect(cinematicFrame(0, undefined, both).glow).toBe(0);
  expect(cinematicFrame(75, undefined, both).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(150, undefined, both).glow).toBe(1);
  expect(cinematicFrame(225, undefined, both).glow).toBeCloseTo(0.5);
  expect(cinematicFrame(300, undefined, both).glow).toBe(0);
});

it("waits for readiness and moves the hull between anchors under overlapping local flashes", () => {
  const ready = 2600;
  const at = (t: number) => cinematicFrame(ready + t, ready, both);
  expect(cinematicFrame(ready, undefined, both)).toMatchObject({
    arrival: false,
    enter: 1,
    hullVisible: true,
    pulse: 0,
    reveal: 0,
    sourcePulse: 0,
  });
  expect(at(129)).toMatchObject({ hullVisible: true });
  expect(at(130)).toMatchObject({ hullVisible: false, sourcePulse: 1 });
  expect(at(230).sourcePulse).toBeGreaterThan(0);
  expect(at(230).pulse).toBeGreaterThan(0);
  expect(at(260).sourcePulse).toBe(0);
  expect(at(329)).toMatchObject({ arrival: false, hullVisible: false });
  const arrival = at(330);
  expect(arrival).toMatchObject({ arrival: true, hullVisible: true, pulse: 1, reveal: 0 });
  expect(at(460)).toMatchObject({ pulse: 0, reveal: 0 });
  expect(at(461).reveal).toBeGreaterThan(0);
  expect(at(460 + COVER_MS).reveal).toBe(1);
});
