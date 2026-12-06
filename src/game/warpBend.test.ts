import { expect, it, vi } from "vitest";

import { setWarpBend, writeWarpBendField } from "./warpBend.ts";

const SIDE = 65;
const CENTRE = (SIDE - 1) / 2;

it.each([
  { height: 360, width: 720 },
  { height: 480, width: 960 },
  { height: 680, width: 360 },
])("moves samples inward with growing edge gain in $width×$height", (viewport) => {
  const data = new Uint8ClampedArray(SIDE * SIDE * 4);
  writeWarpBendField(viewport, data);
  const sample = (x: number, y: number) => [
    ...data.slice((y * SIDE + x) * 4, (y * SIDE + x) * 4 + 4),
  ];
  expect(sample(CENTRE, CENTRE)).toEqual([128, 128, 0, 255]);
  const inside = sample(CENTRE + 8, CENTRE)[0]!;
  const midway = sample(CENTRE + 16, CENTRE)[0]!;
  const edge = sample(SIDE - 1, CENTRE)[0]!;
  expect(128 - edge).toBeGreaterThan(2 * (128 - midway));
  expect(128 - midway).toBeGreaterThan(2 * (128 - inside));
  expect(sample(0, CENTRE)[0]! + edge).toBe(256);
  expect(sample(CENTRE, 0)[1]! + sample(CENTRE, SIDE - 1)[1]!).toBe(256);
  expect(sample(SIDE - 1, SIDE - 1)[0]).toBeLessThan(edge);
  expect(sample(SIDE - 1, SIDE - 1)[1]).toBeLessThan(sample(CENTRE, SIDE - 1)[1]!);

  const scale = Math.max(viewport.width, viewport.height) * 0.2;
  let previous = 0;
  for (let column = 0; column < SIDE; column++) {
    const x = ((column + 0.5) / SIDE) * viewport.width;
    const value = sample(column, SIDE - 1)[0]!;
    const source = x + ((value - 128) / 254) * scale;
    expect(source).toBeGreaterThan(previous);
    expect(source).toBeLessThan(viewport.width);
    previous = source;
  }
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
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", "72");
  apply(canvas, 1);
  expect(context.putImageData).toHaveBeenCalledOnce();
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", "144");
  host.clientWidth = 960;
  apply(canvas, 1);
  expect(context.putImageData).toHaveBeenCalledTimes(2);
  expect(svg.remove).toHaveBeenCalledOnce();
  expect(displacement.setAttribute).toHaveBeenLastCalledWith("scale", "192");
  apply(canvas, 0);
  expect(svg.remove).toHaveBeenCalledTimes(2);
});
