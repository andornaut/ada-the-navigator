import { describe, expect, it } from "vitest";

import { FlightFrameClock } from "./flightFrameClock.ts";

describe("flight frame clock", () => {
  it("advances the same elapsed time through smooth and dropped frames", () => {
    const advance = (frames: readonly number[]) => {
      const clock = new FlightFrameClock();
      let elapsed = 0;
      for (const frame of frames) {
        expect(
          clock.advance(frame, (step) => {
            expect(step).toBeLessThanOrEqual(50);
            elapsed += step;
            return true;
          }),
        ).toBe(false);
      }
      return elapsed;
    };
    expect(advance(Array<number>(60).fill(1000 / 60))).toBeCloseTo(1000);
    expect(advance([120, 80, 140, 120, 160, 85, 110, 185])).toBe(1000);
  });

  it("carries excess time into the next frame and clears it when flight stops", () => {
    const clock = new FlightFrameClock();
    const steps: number[] = [];
    const step = (milliseconds: number) => {
      steps.push(milliseconds);
      return true;
    };
    expect(clock.advance(250, step)).toBe(true);
    expect(steps).toEqual([50, 50, 50, 50]);
    expect(clock.advance(16, step)).toBe(false);
    expect(steps.slice(4)).toEqual([50, 16]);
    expect(clock.advance(250, () => false)).toBe(false);
    expect(clock.advance(250, step)).toBe(true);
    clock.reset();
    expect(clock.advance(16, step)).toBe(false);
    expect(steps.slice(-1)).toEqual([16]);
  });
});
