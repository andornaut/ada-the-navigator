import { expect, it } from "vitest";

import { BURST_PEAK_MS, cinematicFrame, cinematicHeading, COVER_MS } from "./cinematicWarp.ts";

it("holds a moving hull until the draw, turns along the short arc and settles before one burst", () => {
  const ready = 2400;
  expect(cinematicFrame(COVER_MS).enter).toBe(1);
  expect(cinematicFrame(ready).turn).not.toBe(0);
  expect(cinematicFrame(ready, ready).turn).toBe(cinematicFrame(ready).turn);
  expect(cinematicHeading(8, 48, 0.5, 0)).toBe(60);
  expect(cinematicHeading(8, 48, 1, 0)).toBe(48);
  expect(cinematicFrame(ready + 900, ready)).toMatchObject({ bias: 1, pulse: 0 });
  expect(cinematicFrame(ready + BURST_PEAK_MS, ready)).toMatchObject({
    arrival: true,
    pulse: 1,
    reveal: 0,
  });
  expect(cinematicFrame(ready + BURST_PEAK_MS + 50 + COVER_MS, ready).reveal).toBe(1);
});
