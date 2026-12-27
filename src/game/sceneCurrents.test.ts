import { readFileSync } from "node:fs";

import { expect, it, vi } from "vitest";

import { readStreakSpec } from "../art/currentStreaks.ts";
import { type ProjectFrame, readWhirlpoolProjects } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { SCREEN } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import {
  inCurrent,
  pointOnCurrent,
  worldCurrentsNear,
  worldFlowAt,
  worldNearestOnCurrent,
} from "../model/currents.ts";
import { createUnpopulatedFlight } from "../model/flight/index.ts";
import type { FlightState } from "../model/types.ts";
import { CURRENT_FLIGHT_TOPOLOGY, flightWorldContext, wrapPoint } from "../model/world/index.ts";
import { GALAXY_MANIFESTS, publicJson } from "../testing/publicArt.ts";
import {
  drawCurrents,
  drawStoryShips,
  drawWhirlpoolProjects,
  type WorldContext,
} from "./sceneWorld.ts";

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
vi.mock("./sceneHud.ts", () => ({ keylineSprite: () => {} }));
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

it("lines the whales' current on the flight's chart with buoys", () => {
  const art = readWhirlpoolProjects(
    GALAXY_MANIFESTS.get(3)!.assets as unknown as ProjectFrame[],
    publicJson("/art/whirlpool/projects.json"),
  )!;
  const buoys = art.currentBuoys!;
  const flight = createUnpopulatedFlight(CONTENT, 3, 11);
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  const world = flightWorldContext(flight);
  // The family on a band of the wrapping chart, outside every legacy band.
  const band = worldCurrentsNear(world, 3, 20_000, { x: 0, y: 0 }).find(
    (current) => !inCurrent(3, 0, pointOnCurrent(current, current.length / 2).point),
  )!;
  const family = pointOnCurrent(band, band.length / 2).point;
  flight.objects = [{ hp: 1, id: "family", kind: "destination", radius: 30, ...family }];
  flight.player = { ...family };
  const positions: Vec[] = [];
  const sprite = {
    setAlpha: () => sprite,
    setDepth: () => sprite,
    setDisplaySize: () => sprite,
    setOrigin: () => sprite,
    setPosition: (x: number, y: number) => {
      positions.push({ x, y });
      return sprite;
    },
    setTexture: () => sprite,
    setVisible: () => sprite,
  };
  const scene = {
    add: { image: () => sprite },
    buoySprites: new Map(),
    flightClock: 0,
    model: { worldChanges: () => [{ project: "currentBuoys", revealed: true }] },
    passes: () => {},
    project: (point: Vec): Vec => {
      const x = point.x - flight.player.x;
      const y = point.y - flight.player.y;
      return { x: SCREEN.width / 2 + x - y, y: SCREEN.height / 2 + (x + y) / 2 };
    },
    reducedMotion: true,
    reveals: new Map(),
    time: { now: 0 },
    whirlpoolProjects: { currentBuoys: buoys, reducedFrame: art.reducedFrame },
  } as unknown as WorldContext;
  const drawn = () => {
    positions.length = 0;
    scene.whalesCurrentFor = undefined;
    drawWhirlpoolProjects(scene, flight);
    return positions.map((at) => {
      const across = at.x - SCREEN.width / 2;
      const down = 2 * (at.y - SCREEN.height / 2);
      return {
        x: flight.player.x + (across + down) / 2,
        y: flight.player.y + (down - across) / 2,
      };
    });
  };
  // Buoys stand the edge offset outside the band; a bend's inner side brings some slightly closer.
  const offBand = (point: Vec) =>
    Math.abs(worldNearestOnCurrent(world, band, point).distance - (band.width / 2 + buoys.edge));
  const placed = drawn();
  expect(placed.length).toBeGreaterThan(0);
  expect(Math.max(...placed.map(offBand))).toBeLessThan(buoys.edge / 4);
  // One world side away, the same buoys stand beside Ada.
  flight.player = { ...flight.player, x: flight.player.x + world.worldSide! };
  expect(drawn()).toHaveLength(placed.length);
});

it("leaves Mica's ship out of the hub's while it flies with Ada", () => {
  const drawn = (claimAllies?: { allies: { id: string }[] }) => {
    const get = vi.fn();
    const ink = {
      fillStyle: vi.fn(),
      fillTriangle: vi.fn(),
      lineStyle: vi.fn(),
      strokeTriangle: vi.fn(),
    };
    drawStoryShips(
      {
        craftArt: { get },
        ink,
        model: { state: { progress: { 2: { donated: {}, revealed: [], stage: 3 } } } },
        palette: {},
        project: (at: Vec) => at,
        storyNoses: {},
      } as unknown as WorldContext,
      {
        claimAllies,
        galaxy: 2,
        objects: [{ id: "hub", kind: "destination", x: 0, y: 0 }],
        time: 0,
      } as unknown as FlightState,
    );
    return get.mock.calls.flat();
  };
  const moored = drawn();
  expect(moored).toContain("miner");
  expect(drawn({ allies: [{ id: "mica" }] })).toEqual(moored.filter((craft) => craft !== "miner"));
});
