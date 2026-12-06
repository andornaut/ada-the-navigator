import { expect, it, vi } from "vitest";

import { setWarpBend, writeWarpBendField } from "./warpBend.ts";

const SIDE = 65;
const CENTRE = (SIDE - 1) / 2;

it.each([
  { height: 360, width: 720 },
  { height: 480, width: 960 },
  { height: 680, width: 360 },
])("swirls around the centre and samples inside the full $width×$height viewport", (viewport) => {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  writeWarpBendField(viewport, data);
  const sample = (x: number, y: number) => [
    ...data.slice((y * SIDE + x) * 4, (y * SIDE + x) * 4 + 4),
  ];
  expect(sample(CENTRE, CENTRE)).toEqual([128, 128, 0, 255]);
  const [, above] = sample(CENTRE - 16, CENTRE);
  const [, below] = sample(CENTRE + 16, CENTRE);
  expect(above).toBeLessThan(100);
  expect(below).toBeGreaterThan(156);
  expect(sample(CENTRE, CENTRE + 16)[0]).toBeLessThan(128);
  const edge = sample(SIDE - 1, CENTRE)[0]!;
  expect(edge).toBeLessThan(128);
  expect(sample(0, CENTRE)[0]! + edge).toBe(256);
  expect(sample(CENTRE, 0)[1]! + sample(CENTRE, SIDE - 1)[1]!).toBe(256);
  expect(sample(SIDE - 1, SIDE - 1)[0]).toBeLessThan(edge);
  expect(sample(SIDE - 1, SIDE - 1)[1]).toBeLessThan(sample(CENTRE, SIDE - 1)[1]!);

  const scale = Math.max(viewport.width, viewport.height) * 0.8;
  const radius = 32 / SIDE;
  const [red, green] = sample(CENTRE + 16, CENTRE) as [number, number];
  const sampleX = radius + ((red - 128) / 127) * (scale / viewport.width);
  const sampleY = ((green - 128) / 127) * (scale / viewport.height);
  expect(
    Math.abs(Math.atan2(sampleY, sampleX) - 2.1 * (2 * radius) * (1 - radius ** 2) ** 2),
  ).toBeLessThan(0.012);
  expect(Math.hypot(sampleX, sampleY)).toBeCloseTo(radius * (1 - 0.12 * radius ** 2), 2);

  const leaks = [];
  const saturated = [];
  for (let row = 0; row < SIDE; row++) {
    for (let column = 0; column < SIDE; column++) {
      const [red, green] = sample(column, row) as [number, number];
      const x = ((column + 0.5) / SIDE) * viewport.width + ((red - 128) / 254) * scale;
      const y = ((row + 0.5) / SIDE) * viewport.height + ((green - 128) / 254) * scale;
      if (red === 0 || red === 255 || green === 0 || green === 255) {
        saturated.push({ column, row });
      }
      if (x < 0 || x > viewport.width || y < 0 || y > viewport.height) {
        leaks.push({ column, row, x, y });
      }
    }
  }
  expect(saturated).toEqual([]);
  expect(leaks).toEqual([]);
});

it("reuses the field across strength changes, rebuilds on resize and releases at zero", () => {
  const svg = {
    append: vi.fn(),
    classList: { add: vi.fn() },
    remove: vi.fn(),
    setAttribute: vi.fn(),
  };
  const displacement = { setAttribute: vi.fn() };
  const context = {
    createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(SIDE * SIDE * 4) })),
    putImageData: vi.fn(),
  };
  const createElement = vi.fn(() => ({
    getContext: () => context,
    toDataURL: () => "data:image/png;base64,field",
  }));
  const host = {
    append: vi.fn(),
    clientHeight: 360,
    clientWidth: 720,
    ownerDocument: {
      createElement,
      createElementNS: (_namespace: string, name: string) =>
        name === "feDisplacementMap" ? displacement : svg,
    },
  };
  const apply = (canvas: HTMLCanvasElement, amount: number) =>
    setWarpBend(host as unknown as HTMLElement, canvas, amount);
  const canvas = {} as HTMLCanvasElement;

  apply(canvas, 0);
  expect(createElement).not.toHaveBeenCalled();
  apply(canvas, 0.5);
  expect(context.putImageData).toHaveBeenCalledOnce();
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", String(720 * 0.8 * 0.5));
  apply(canvas, 1);
  expect(context.putImageData).toHaveBeenCalledOnce();
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", String(720 * 0.8));
  host.clientWidth = 960;
  apply(canvas, 1);
  expect(context.putImageData).toHaveBeenCalledTimes(2);
  expect(svg.remove).toHaveBeenCalledOnce();
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", String(960 * 0.8));
  apply(canvas, 0);
  expect(svg.remove).toHaveBeenCalledTimes(2);
});
