import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  EXPLORED_CELL,
  exploredCells,
  NO_EXPLORED,
  recordFlownPath,
} from "../../model/explored.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "../../model/world/index.ts";
import { fogBlur, fogReveal, toScreen } from "./layout/mapScreen.ts";
import { drawMapFog } from "./mapFog.ts";

const REVEAL_RADIUS = 3000;
const INNER = { height: 300, width: 600, x: 20, y: 40 };
const SIDE = CURRENT_FLIGHT_TOPOLOGY.side;
const VIEW = { centre: { x: 0, y: 0 }, scale: 0.02, worldSide: SIDE };

class ClipPath {
  bounds: number[] = [];

  rect(...args: number[]): void {
    this.bounds = args;
  }
}

beforeEach(() => vi.stubGlobal("Path2D", ClipPath));
afterEach(() => vi.unstubAllGlobals());

function canvas() {
  const commands: { name: string; args: number[]; composite?: string; filter?: string }[] = [];
  let saved = { composite: "", filter: "" };
  const context = {
    beginPath: () => commands.push({ args: [], name: "beginPath" }),
    clip: (path: ClipPath) => commands.push({ args: path.bounds, name: "clip" }),
    closePath: () => commands.push({ args: [], name: "closePath" }),
    fill: () =>
      commands.push({
        args: [],
        composite: context.globalCompositeOperation,
        filter: context.filter,
        name: "fill",
      }),
    fillRect: (...args: number[]) => commands.push({ args, name: "fillRect" }),
    fillStyle: "",
    filter: "none",
    globalCompositeOperation: "source-over",
    lineTo: (...args: number[]) => commands.push({ args, name: "lineTo" }),
    moveTo: (...args: number[]) => commands.push({ args, name: "moveTo" }),
    restore: () => {
      context.globalCompositeOperation = saved.composite;
      context.filter = saved.filter;
    },
    save: () => {
      saved = { composite: context.globalCompositeOperation, filter: context.filter };
    },
  };
  return { commands, context: context as unknown as CanvasRenderingContext2D };
}

it("fills the fog, then cuts every covered sample's diamond from it in one blurred fill", () => {
  const { commands, context } = canvas();
  const explored = [
    { x: 0, y: 0 },
    { x: 250, y: 0 },
  ];
  drawMapFog(
    context,
    INNER,
    VIEW,
    { explored, revealRadius: REVEAL_RADIUS },
    1,
    "#c2b37f",
    720,
    360,
  );
  expect(commands[0]).toEqual({ args: [0, 0, 720, 360], name: "fillRect" });
  expect(commands.filter(({ name }) => name === "moveTo")).toHaveLength(2);
  expect(commands.some(({ name }) => name === "closePath")).toBe(false);
  const pad = Math.ceil(8 * fogReveal(REVEAL_RADIUS, VIEW.scale).sigma + 2);
  const first = toScreen(INNER, VIEW, explored[0]!);
  const last = toScreen(INNER, VIEW, explored[1]!);
  const across = EXPLORED_CELL * VIEW.scale;
  const left = Math.floor(first.x - across - 0.5) - pad;
  const top = Math.floor(first.y - across / 2 - 0.5) - pad;
  expect(commands.at(-2)).toEqual({
    args: [
      left,
      top,
      Math.ceil(last.x + across + 0.5) + pad - left,
      Math.ceil(last.y + across / 2 + 0.5) + pad - top,
    ],
    name: "clip",
  });
  expect(commands.filter(({ name }) => name === "fill")).toEqual([
    {
      args: [],
      composite: "destination-out",
      filter: fogBlur(fogReveal(REVEAL_RADIUS, VIEW.scale).sigma),
      name: "fill",
    },
  ]);
  expect(context.filter).toBe("none");
  expect(context.globalCompositeOperation).toBe("source-over");
});

it("cuts nothing with nothing explored: the whole map stays fogged", () => {
  const { commands, context } = canvas();
  drawMapFog(
    context,
    INNER,
    VIEW,
    { explored: [], revealRadius: REVEAL_RADIUS },
    1,
    "#254046",
    720,
    360,
  );
  expect(commands.filter(({ name }) => name === "moveTo")).toHaveLength(0);
  expect(commands.some(({ name }) => name === "clip" || name === "fill")).toBe(false);
  expect(commands.find(({ name }) => name === "fillRect")).toBeDefined();
});

it("skips a sample whose diamond and feather miss the canvas, keeping one that can reach it", () => {
  const { commands, context } = canvas();
  const sigma = fogReveal(REVEAL_RADIUS, VIEW.scale).sigma;
  // Shift the inner region so the origin's diamond lies just off the canvas's left edge, inside
  // its feather's reach; a sample a quarter galaxy away misses.
  const at = toScreen(INNER, VIEW, { x: 0, y: 0 });
  const shifted = { ...INNER, x: INNER.x - at.x - EXPLORED_CELL * VIEW.scale - 2 * sigma };
  drawMapFog(
    context,
    shifted,
    VIEW,
    {
      explored: [
        { x: 0, y: 0 },
        { x: SIDE / 4, y: 0 },
      ],
      revealRadius: REVEAL_RADIUS,
    },
    1,
    "#c2b37f",
    720,
    360,
  );
  expect(commands.filter(({ name }) => name === "moveTo")).toHaveLength(1);
  expect(commands.find(({ name }) => name === "moveTo")!.args[0]).toBeLessThan(0);
});

it.each([
  { px: 1, scale: 0.00677 },
  { px: 2.6, scale: 0.04742 },
])("draws each sample's projected diamond at zoom $scale and device scale $px", ({ px, scale }) => {
  const { commands, context } = canvas();
  const current = { centre: { x: 13.3, y: -20.7 }, scale, worldSide: SIDE };
  const point = { x: 250, y: -500 };
  drawMapFog(
    context,
    INNER,
    current,
    { explored: [point], revealRadius: REVEAL_RADIUS },
    px,
    "#c2b37f",
    720 * px,
    360 * px,
  );
  const at = toScreen(INNER, current, point);
  const across = EXPLORED_CELL * scale * px + 0.5;
  const down = (EXPLORED_CELL * scale * px) / 2 + 0.5;
  expect(
    commands.filter(({ name }) => name === "moveTo" || name === "lineTo").map(({ args }) => args),
  ).toEqual([
    [at.x * px, at.y * px - down],
    [at.x * px + across, at.y * px],
    [at.x * px, at.y * px + down],
    [at.x * px - across, at.y * px],
  ]);
});

it("reveals exactly the explored record's covered samples, with no halo round Ada", () => {
  const explored = recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 2000, y: 0 });
  const { commands, context } = canvas();
  const wide = { centre: { x: 1000, y: 0 }, scale: 0.005, worldSide: SIDE };
  const samples = exploredCells(REVEAL_RADIUS, explored);
  drawMapFog(
    context,
    INNER,
    wide,
    { explored: samples, revealRadius: REVEAL_RADIUS },
    1,
    "#c2b37f",
    4000,
    4000,
  );
  expect(commands.filter(({ name }) => name === "moveTo")).toHaveLength(samples.length);
});
