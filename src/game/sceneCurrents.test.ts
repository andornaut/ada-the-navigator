import { readFileSync } from "node:fs";

import { expect, it, vi } from "vitest";

import { readStreakSpec } from "../art/currentStreaks.ts";
import { CONTENT } from "../data/content.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { pointOnCurrent, worldCurrentsNear, worldFlowAt } from "../model/currents.ts";
import { createUnpopulatedFlight } from "../model/flight/index.ts";
import { CURRENT_FLIGHT_TOPOLOGY, flightWorldContext, wrapPoint } from "../model/world/index.ts";
import { drawCurrents, type WorldContext } from "./sceneWorld.ts";

vi.mock("phaser", () => ({
  Math: {
    Vector2: class {
      x: number;
      y: number;
      constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
      }
    },
  },
}));
vi.mock("./sceneHud.ts", () => ({}));
vi.mock("./sceneObjects.ts", () => ({}));
vi.mock("./sceneSprites.ts", () => ({}));

const streakSpec = readStreakSpec(
  JSON.parse(
    readFileSync(new URL("../../public/art/whirlpool/currents.json", import.meta.url), "utf8"),
  ),
)!;

it("draws Whirlpool streaks only on the bands whose flow carries Ada on her chart", () => {
  const flight = createUnpopulatedFlight(CONTENT, 3, 11);
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  const world = flightWorldContext(flight);
  const band = worldCurrentsNear(world, 3, 20_000, { x: 0, y: 0 }).find(
    (current) => !current.debris,
  )!;
  flight.player = { ...pointOnCurrent(band, band.length / 2).point };
  expect(Math.hypot(...Object.values(worldFlowAt(world, 3, flight.player)))).toBeGreaterThan(0);
  // The scene's isometric projection about Ada, and its inverse.
  const project = (point: Vec): Vec => {
    const x = point.x - flight.player.x;
    const y = point.y - flight.player.y;
    return { x: SCREEN.width / 2 + x - y, y: SCREEN.height / 2 + (x + y) / 2 };
  };
  const unproject = (at: Vec): Vec => {
    const across = at.x - SCREEN.width / 2;
    const down = 2 * (at.y - SCREEN.height / 2);
    return {
      x: flight.player.x + (across + down) / 2,
      y: flight.player.y + (down - across) / 2,
    };
  };
  const marks: Vec[] = [];
  const scene = {
    ink: {
      fillPoints: (points: Vec[]) =>
        marks.push({
          x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
          y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
        }),
      fillStyle: () => {},
    },
    project,
    reducedMotion: true,
    streakSpec,
  } as unknown as WorldContext;
  const flowing = (point: Vec) => {
    const flow = worldFlowAt(world, 3, point);
    return flow.x !== 0 || flow.y !== 0;
  };
  const drawn = () => {
    marks.length = 0;
    drawCurrents(scene, flight);
    return marks.map(unproject);
  };
  const centres = drawn();
  expect(centres.length).toBeGreaterThan(0);
  expect(centres.filter((point) => !flowing(point))).toEqual([]);
  expect(
    centres.some(
      (point) => Math.hypot(point.x - flight.player.x, point.y - flight.player.y) < band.width,
    ),
  ).toBe(true);
  // One world side away, Ada sees the same bands at their images beside her.
  flight.player = { ...flight.player, x: flight.player.x + world.worldSide! };
  const images = drawn();
  expect(images).toHaveLength(centres.length);
  expect(images.filter((point) => !flowing(wrapPoint(world.worldSide!, point)))).toEqual([]);
});
