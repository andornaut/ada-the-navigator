import { expect, it, vi } from "vitest";

import { createWarpCurrent } from "./warpCurrent.ts";

function render(seed: number, seconds: number) {
  const ctx = {
    beginPath: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn<CanvasRenderingContext2D["quadraticCurveTo"]>(),
  };
  createWarpCurrent(seed)(ctx as unknown as CanvasRenderingContext2D, 360, 180, seconds);
  expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 360, 180);
  expect(ctx.fill).toHaveBeenCalledTimes(8);
  return ctx.quadraticCurveTo.mock.calls;
}

it("replays the seeded contours and keeps flowing across long holds", () => {
  const seed = 0x75a1;
  const frame = render(seed, 80);
  expect(render(seed, 80)).toEqual(frame);
  expect(render(0x34dd21, 80)).not.toEqual(frame);
  expect(render(seed, 80 + 40 / 47)).not.toEqual(frame);
  const next = render(seed, 80.001);
  const movement = Math.max(
    ...frame.map(([x, y], i) => Math.hypot(next[i]![0] - x, next[i]![1] - y)),
  );
  expect(movement).toBeGreaterThan(0);
  expect(movement).toBeLessThan(2);
});
