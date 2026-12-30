import { expect, it } from "vitest";

import { burstFrame, burstTimes, glowFrame, MEMORY_GLOW, writeMemoryGlow } from "./memoryGlow.ts";

const view = { aspect: 2, height: 54, width: 108 };
/** The field's least alpha, its corner and centre pixels, and row by row alpha down the middle. */
function drawn(seconds: number, frame: { flash: number; open: number; reach: number }) {
  const data = new Uint8ClampedArray(4 * view.width * view.height);
  writeMemoryGlow(view, data, seconds, frame);
  const pixel = (column: number, row: number) => {
    const at = 4 * (row * view.width + column);
    return [...data.slice(at, at + 4)];
  };
  return {
    centre: pixel(54, 27),
    corner: pixel(0, 0),
    down: Array.from({ length: 27 }, (_, row) => pixel(54, row)[3]!),
    least: Math.min(...data.filter((_, index) => index % 4 === 3)),
  };
}
const times = [0, 1, 2.5, 7];

it("keeps the glow a thin fuzzy band at the edges while Astra speaks", () => {
  for (const seconds of times) {
    const { down } = drawn(seconds, glowFrame(1));
    expect(down[0]).toBeGreaterThan(100);
    // Nothing past a sixth of the half height, clear of the words and buttons.
    expect(down.slice(5).every((alpha) => alpha === 0)).toBe(true);
  }
});

it("rushes in, flashes white over the whole view, then opens a circle from the centre", () => {
  const { covered, end } = burstTimes(false);
  const at = (ms: number) => burstFrame(ms, 1, false);
  expect(at(0)).toEqual(glowFrame(1));
  // The rush speeds up: under a quarter of the way at half its time.
  expect(at(MEMORY_GLOW.rush / 2).reach).toBeLessThan(at(MEMORY_GLOW.rush).reach / 4);
  for (const seconds of times) {
    const full = drawn(seconds, at(covered));
    expect(full.least).toBe(255);
    expect(full.centre).toEqual([255, 255, 255, 255]);
    const opening = drawn(seconds, at((covered + end) / 2));
    expect(opening.centre[3]).toBe(0);
    expect(opening.corner[3]).toBe(255);
    const done = drawn(seconds, at(end));
    expect([done.centre[3], done.corner[3], at(end).sway]).toEqual([0, 0, 0]);
  }
});

it("fades still purple in and out under reduced motion", () => {
  const { covered, end } = burstTimes(true);
  for (const ms of [0, covered / 2, covered, end]) {
    expect(burstFrame(ms, 1, true)).toMatchObject({ flash: 0, open: 0, sway: 0 });
  }
  expect([0, covered, end].map((ms) => burstFrame(ms, 1, true).alpha)).toEqual([0, 1, 0]);
  expect(drawn(0, burstFrame(covered, 1, true)).least).toBe(255);
});
