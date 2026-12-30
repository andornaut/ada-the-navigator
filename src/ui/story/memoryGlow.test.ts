import { expect, it } from "vitest";

import { burstFrame, burstTimes, glowFrame, writeMemoryGlow } from "./memoryGlow.ts";

const view = { height: 27, width: 48 };
/** The least and greatest alpha over the field, and its centre pixel. */
function drawn(seconds: number, frame: { reach: number; white: number }) {
  const data = new Uint8ClampedArray(4 * view.width * view.height);
  writeMemoryGlow(view, data, seconds, frame);
  const alphas = data.filter((_, index) => index % 4 === 3);
  const middle = 4 * (13 * view.width + 24);
  return {
    centre: [...data.slice(middle, middle + 4)],
    corner: data[3],
    least: Math.min(...alphas),
  };
}

it("glows from the edges and leaves the centre clear while Astra speaks", () => {
  for (const seconds of [0, 1, 2.5, 7]) {
    const glow = drawn(seconds, glowFrame(1));
    expect(glow.corner).toBe(255);
    expect(glow.centre[3]).toBe(0);
  }
  expect(drawn(0, glowFrame(0)).centre[3]).toBe(0);
});

it("covers the whole view in white before the page changes, then clears", () => {
  const { covered, end } = burstTimes(false);
  for (const seconds of [0, 1, 2.5, 7]) {
    const full = drawn(seconds, burstFrame(covered, 1, false));
    expect(full.least).toBe(255);
    expect(full.centre).toEqual([255, 255, 255, 255]);
  }
  expect(burstFrame(0, 1, false)).toMatchObject({ alpha: 1, reach: glowFrame(1).reach, white: 0 });
  expect(burstFrame(covered, 1, false).alpha).toBe(1);
  expect(burstFrame(end, 1, false)).toMatchObject({ alpha: 0, sway: 0 });
});

it("covers in still purple with no white or shake under reduced motion", () => {
  const { covered, end } = burstTimes(true);
  for (const ms of [0, covered / 2, covered, end]) {
    expect(burstFrame(ms, 1, true)).toMatchObject({ sway: 0, white: 0 });
  }
  expect(drawn(0, burstFrame(covered, 1, true)).least).toBe(255);
  expect(burstFrame(end, 1, true).alpha).toBe(0);
});
