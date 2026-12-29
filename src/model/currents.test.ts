import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { CURRENTS } from "../data/galaxyFeatures.ts";
import { JOB_TUNING } from "../data/jobs.ts";
import type { Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { ConversationDirector } from "./conversations/flight/index.ts";
import {
  type Current,
  currentInCell,
  currentsNear,
  exploredCurrents,
  flowAt,
  inCurrent,
  nearestOnCurrent,
  pointOnCurrent,
  streakFrame,
  worldCurrentsNear,
  worldFlowAt,
} from "./currents.ts";
import { recordFlownPath } from "./explored.ts";
import { carryPickup, createFlight, ensureDestination, stepFlight } from "./flight/index.ts";
import { stopPilot } from "./flight/pilotMovement.ts";
import { GameModel } from "./game/index.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { shipTuning } from "./upgrades.ts";
import { flightWorldContext } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const grid = (galaxy: 1 | 2 | 3, span: number): Current[] => {
  const found: Current[] = [];
  for (let x = -span; x <= span; x++) {
    for (let y = -span; y <= span; y++) {
      const current = currentInCell(galaxy, { x, y });
      if (current) {
        found.push(current);
      }
    }
  }
  return found;
};
const speed = (vector: Vec) => Math.hypot(vector.x, vector.y);
/** The middle of a current's centre line, where the flow peaks. */
const middle = (current: Current) => pointOnCurrent(current, current.length / 2);
/** A Whirlpool flight with nothing in it but Ada, placed at `at`. */
const emptyFlight = (at: Vec): FlightState => {
  const flight = createFlight(CONTENT, 3, 11, { known: [] });
  flight.player = { ...at };
  stepFlight(CONTENT, 0.001, idle, flight);
  flight.objects = [];
  flight.shots = [];
  flight.velocity = { x: 0, y: 0 };
  return flight;
};

describe("the Map's currents", () => {
  it("are those with a path in an explored cell, in Whirlpool only", () => {
    const world = { worldSide: 180_000 };
    const [near, far] = worldCurrentsNear(world, 3, 20_000, { x: 0, y: 0 });
    const explored = [middle(near!).point];
    expect(exploredCurrents(world, 3, explored).map(({ id }) => id)).toEqual([near!.id]);
    expect(far!.id).not.toBe(near!.id);
    expect(exploredCurrents(world, 3, [])).toEqual([]);
    expect(exploredCurrents(world, 1, explored)).toEqual([]);
  });

  it("keep one list until the reveal or the layout changes", () => {
    const world = { worldSide: 180_000 };
    const explored = [middle(worldCurrentsNear(world, 3, 20_000, { x: 0, y: 0 })[0]!).point];
    const list = exploredCurrents(world, 3, explored);
    expect(exploredCurrents(world, 3, explored)).toBe(list);
    expect(exploredCurrents(world, 3, [...explored])).not.toBe(list);
    expect(exploredCurrents({ ...world, layoutSeed: 7 }, 3, explored)).not.toBe(list);
  });

  it("reach the Map's projection only in Whirlpool", () => {
    const started = (galaxy: 1 | 3) => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [1, 2, 3];
      model.startGalaxy(galaxy);
      return model;
    };
    expect(started(1).map!.currents).toBeUndefined();
    const model = started(3);
    const progress = model.state.progress[3];
    progress.explored = recordFlownPath(progress.explored, { x: 0, y: 0 }, { x: 900, y: 0 });
    expect(model.map!.currents!().length).toBeGreaterThan(0);
  });
});

describe("space currents", () => {
  const currents = grid(3, 8);

  it("are seeded in Whirlpool only, the same on every call", () => {
    expect(currents.length).toBeGreaterThan(150);
    expect(grid(1, 4)).toEqual([]);
    expect(grid(2, 4)).toEqual([]);
    expect(grid(3, 8)).toEqual(currents);
  });

  it("are 3000 to 8000 long and 300 to 500 wide, and about a third carry debris", () => {
    for (const current of currents) {
      expect(current.length).toBeGreaterThanOrEqual(CURRENTS.length[0]);
      expect(current.length).toBeLessThanOrEqual(CURRENTS.length[1]);
      expect(current.width).toBeGreaterThanOrEqual(CURRENTS.width[0]);
      expect(current.width).toBeLessThanOrEqual(CURRENTS.width[1]);
    }
    const share = currents.filter((current) => current.debris).length / currents.length;
    expect(share).toBeGreaterThan(0.25);
    expect(share).toBeLessThan(0.42);
  });

  it("never overlap: each stays inside its own cell's inner band", () => {
    for (const current of currents) {
      const match = /^current:(-?\d+),(-?\d+)$/.exec(current.id)!;
      const cell = { x: Number(match[1]), y: Number(match[2]) };
      const low = (value: number) =>
        value * CURRENTS.cellSize + CURRENTS.margin - current.width / 2;
      const high = (value: number) =>
        (value + 1) * CURRENTS.cellSize - CURRENTS.margin + current.width / 2;
      for (const point of current.points) {
        expect(point.x).toBeGreaterThanOrEqual(low(cell.x) - 1e-6);
        expect(point.x).toBeLessThanOrEqual(high(cell.x) + 1e-6);
        expect(point.y).toBeGreaterThanOrEqual(low(cell.y) - 1e-6);
        expect(point.y).toBeLessThanOrEqual(high(cell.y) + 1e-6);
      }
    }
  });

  it("keep 800 clear of the flight start and stations", () => {
    for (const current of currents) {
      const keep = CURRENTS.clearance + current.width / 2;
      for (const point of current.points) {
        expect(Math.hypot(point.x, point.y)).toBeGreaterThanOrEqual(keep);
        expect(stationsNear(ECONOMY, 3, keep, point)).toEqual([]);
      }
    }
  });

  it("flow at their peak at the centre line, fade to zero at the edges and over each end", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { point, tangent } = middle(current);
    const flow = flowAt(3, point);
    expect(speed(flow)).toBeCloseTo(CURRENTS.peakFlow, 6);
    expect(flow.x * tangent.x + flow.y * tangent.y).toBeCloseTo(CURRENTS.peakFlow, 6);
    const edge = {
      x: point.x - tangent.y * (current.width / 2 + 1),
      y: point.y + tangent.x * (current.width / 2 + 1),
    };
    expect(speed(flowAt(3, edge))).toBe(0);
    const halfway = {
      x: point.x - tangent.y * (current.width / 4),
      y: point.y + tangent.x * (current.width / 4),
    };
    expect(speed(flowAt(3, halfway))).toBeLessThan(CURRENTS.peakFlow);
    expect(speed(flowAt(3, current.points[0]!))).toBeCloseTo(0, 6);
    expect(speed(flowAt(3, pointOnCurrent(current, CURRENTS.fade / 2).point))).toBeCloseTo(
      CURRENTS.peakFlow / 2,
      0,
    );
  });

  it("leave every pickup kind in place in the flow while the tractor beam still pulls it", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { point } = middle(current);
    expect(speed(flowAt(3, point))).toBeGreaterThan(0);
    const kinds = [
      { amount: 1, radius: ECONOMY.stardustPickupRadius, role: "stardust" },
      { amount: 3, radius: 10, role: "discovery" },
      { radius: 7, role: "cargo" },
      { radius: 10, weapon: "rapidMissile" },
    ] as const;
    for (const [index, extra] of kinds.entries()) {
      for (const pulled of [false, true]) {
        const label = `${index}:${pulled}`;
        const flight = createFlight(CONTENT, 3, 5, { known: [] });
        const { tractorRadius, tractorSpeed } = shipTuning(ECONOMY, CONTENT, flight.levels);
        flight.objects = [{ hp: 1, id: `pickup:${index}`, kind: "pickup", ...point, ...extra }];
        flight.player = pulled
          ? { x: point.x + tractorRadius - 10, y: point.y }
          : { x: point.x + 200, y: point.y + 200 };
        flight.velocity = { x: 0, y: 0 };
        stepFlight(CONTENT, 1 / 60, idle, flight);
        const moved = flight.objects.find((object) => object.id === `pickup:${index}`)!;
        if (!pulled) {
          expect({ x: moved.x, y: moved.y }, label).toEqual(point);
          continue;
        }
        // The pull alone: toward Ada at the pull speed, with no flow added.
        const toAda = { x: flight.player.x - point.x, y: flight.player.y - point.y };
        const gap = speed(toAda);
        const step = tractorSpeed / 60;
        expect(moved.x - point.x, label).toBeCloseTo((toAda.x / gap) * step, 6);
        expect(moved.y - point.y, label).toBeCloseTo((toAda.y / gap) * step, 6);
      }
    }
  });

  it("leave the model's own pickups, the holodisk and a lost item, in place in the flow", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { point } = middle(current);
    const flight = emptyFlight({ x: point.x + 200, y: point.y + 200 });
    const ship = shipTuning(ECONOMY, CONTENT, flight.levels);
    const spot = { ...point };
    carryPickup(ship, 1, flight, spot);
    expect(spot).toEqual(point);
    flight.player = { x: point.x + ship.tractorRadius - 10, y: point.y };
    carryPickup(ship, 1 / 60, flight, spot);
    expect(spot.x - point.x).toBeCloseTo(ship.tractorSpeed / 60, 6);
    expect(spot.y).toBeCloseTo(point.y, 6);
  });

  it("draw streaks on the path with a tangent that turns smoothly at each vertex", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { points, stations } = current;
    const direction = (i: number) => {
      const length = stations[i]! - stations[i - 1]!;
      return {
        x: (points[i]!.x - points[i - 1]!.x) / length,
        y: (points[i]!.y - points[i - 1]!.y) / length,
      };
    };
    for (let index = 2; index < stations.length - 1; index++) {
      // At a segment's midpoint the frame takes that segment's direction, like the flow.
      const middle = (stations[index - 1]! + stations[index]!) / 2;
      expect(streakFrame(current, middle).tangent.x).toBeCloseTo(direction(index).x, 9);
      expect(streakFrame(current, middle).tangent.y).toBeCloseTo(direction(index).y, 9);
      // Across a vertex it turns continuously, between its two segments' directions.
      const vertex = stations[index - 1]!;
      const before = streakFrame(current, vertex - 1e-6).tangent;
      const after = streakFrame(current, vertex + 1e-6).tangent;
      expect(Math.hypot(before.x - after.x, before.y - after.y)).toBeLessThan(1e-6);
      const a = direction(index - 1);
      const b = direction(index);
      const cross = (u: Vec, v: Vec) => u.x * v.y - u.y * v.x;
      expect(Math.sign(cross(a, after)) * Math.sign(cross(after, b))).toBeGreaterThanOrEqual(0);
      // Its point is the path's own.
      for (const arc of [middle, vertex]) {
        expect(streakFrame(current, arc).point).toEqual(pointOnCurrent(current, arc).point);
      }
    }
    // The flow's tangent stays its segment's direction right up to a vertex.
    const vertex = stations[3]!;
    expect(pointOnCurrent(current, vertex - 1e-6).tangent.x).toBeCloseTo(direction(3).x, 9);
    expect(pointOnCurrent(current, vertex + 1e-6).tangent.x).toBeCloseTo(direction(4).x, 9);
  });

  describe("Ada's current drift", () => {
    const current = currents.find((entry) => entry.length > 3500 && !entry.debris)!;
    const { point, tangent } = middle(current);
    const normal = { x: -tangent.y, y: tangent.x };
    const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
    const normalTop = (flight: FlightState) =>
      shipTuning(ECONOMY, CONTENT, flight.levels).physics.maxSpeed;
    const dt = 1 / 60;
    const tick = (flight: FlightState, move = idle.move) => {
      const before = { ...flight.player };
      stepFlight(CONTENT, dt, { ...idle, move }, flight);
      return {
        x: (flight.player.x - before.x) / dt - flight.velocity.x,
        y: (flight.player.y - before.y) / dt - flight.velocity.y,
      };
    };

    it.each([1, 2, 3, 4, 5])(
      "eases level %i drift from rest and keeps drifting in the band",
      (engine) => {
        const flight = emptyFlight(point);
        flight.levels = { ...flight.levels, engine };
        stopPilot(flight);
        const peak = CURRENTS.peakFlow;
        const first = tick(flight);
        expect(speed(first)).toBeGreaterThan(0);
        expect(speed(first)).toBeLessThan(peak * 0.1);
        let warm = first;
        for (let frame = 1; frame < 60; frame++) {
          warm = tick(flight);
        }
        expect(speed(warm)).toBeGreaterThan(peak * 0.9);
        expect(speed(warm)).toBeLessThan(peak);
        for (let frame = 60; frame < 360; frame++) {
          warm = tick(flight);
        }
        const local = flowAt(3, flight.player);
        expect(speed(local)).toBeGreaterThan(CURRENTS.peakFlow * 0.8);
        const next = tick(flight);
        const blend = -Math.expm1(-3 * dt);
        for (const axis of ["x", "y"] as const) {
          expect(next[axis]).toBeCloseTo(warm[axis] + (local[axis] - warm[axis]) * blend, 6);
        }
        expect(nearestOnCurrent(current, flight.player).arc).toBeGreaterThan(current.length / 2);
        expect(flight.velocity).toEqual({ x: 0, y: 0 });
        expect(flight.thrust).toBeUndefined();
      },
    );

    it("adds the warm current vector to downstream, upstream and across-band engine motion", () => {
      for (const move of [tangent, { x: -tangent.x, y: -tangent.y }, normal]) {
        const flight = emptyFlight(point);
        for (let frame = 0; frame < 60; frame++) {
          tick(flight);
        }
        const top = normalTop(flight);
        flight.velocity = { x: move.x * top, y: move.y * top };
        flight.facing = move;
        const drift = tick(flight, move);
        expect(dot(flight.velocity, move)).toBeCloseTo(top, 6);
        expect(dot(drift, tangent)).toBeGreaterThan(CURRENTS.peakFlow * 0.85);
        expect(dot(drift, tangent)).toBeLessThanOrEqual(CURRENTS.peakFlow + 1e-6);
        expect(Math.abs(dot(drift, normal))).toBeLessThan(top * 0.01);
      }
    });

    it("slows at the natural downstream taper with engines off", () => {
      const start = current.length - CURRENTS.fade / 2;
      const flight = emptyFlight(pointOnCurrent(current, start).point);
      for (let frame = 0; frame < 120; frame++) {
        tick(flight);
      }
      const initial = speed(tick(flight));
      for (let frame = 0; frame < 600; frame++) {
        tick(flight);
      }
      const later = speed(tick(flight));
      expect(initial).toBeGreaterThan(CURRENTS.peakFlow * 0.14);
      expect(later).toBeGreaterThan(0);
      expect(later).toBeLessThan(initial * 0.8);
      const { arc } = nearestOnCurrent(current, flight.player);
      expect(arc).toBeGreaterThan(start);
      expect(arc).toBeLessThan(current.length);
      expect(flight.velocity).toEqual({ x: 0, y: 0 });
    });

    it("reports Ada in a current to the dialogue on the flight's chart", () => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [1, 2, 3];
      model.startGalaxy(3);
      model.state.progress[3].introduced = true;
      model.state.dialogue = null;
      const flight = model.state.flight!;
      const context = flightWorldContext(flight);
      // A band centre of the wrapping chart outside every legacy band.
      flight.player = worldCurrentsNear(context, 3, 20_000, { x: 0, y: 0 })
        .map((band) => middle(band).point)
        .find((point) => !inCurrent(3, 0, point))!;
      flight.objects = [];
      const step = vi.spyOn(ConversationDirector.prototype, "step");
      model.step(dt, idle);
      expect(step).toHaveBeenCalled();
      expect(step.mock.lastCall![2].inCurrent).toBe(true);
      step.mockRestore();
    });

    it("stops contributing to travel on the first step outside a real current", () => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [1, 2, 3];
      model.startGalaxy(3);
      model.state.progress[3].introduced = true;
      model.state.dialogue = null;
      const flight = model.state.flight!;
      const context = flightWorldContext(flight);
      const band = worldCurrentsNear(context, 3, 20_000, { x: 0, y: 0 }).find(
        (entry) => !entry.debris && entry.length > 3500,
      )!;
      const centre = middle(band);
      const wrappedCentre = { ...centre.point, x: centre.point.x + context.worldSide! };
      const wrappedFlow = worldFlowAt(context, 3, wrappedCentre);
      const centreFlow = worldFlowAt(context, 3, centre.point);
      expect(wrappedFlow.x).toBeCloseTo(centreFlow.x, 8);
      expect(wrappedFlow.y).toBeCloseTo(centreFlow.y, 8);
      flight.player = { ...centre.point };
      flight.objects = [];
      for (let frame = 0; frame < 60; frame++) {
        model.step(dt, idle);
      }
      const move = { x: -centre.tangent.y, y: centre.tangent.x };
      const input = { ...idle, move };
      for (let frame = 0; frame < 360 && speed(worldFlowAt(context, 3, flight.player)); frame++) {
        model.step(dt, input);
      }
      expect(speed(worldFlowAt(context, 3, flight.player))).toBe(0);
      const outside = { ...flight.player };
      model.step(dt, input);
      expect(speed(flight.velocity)).toBeGreaterThan(0);
      expect((flight.player.x - outside.x) / dt).toBeCloseTo(flight.velocity.x, 6);
      expect((flight.player.y - outside.y) / dt).toBeCloseTo(flight.velocity.y, 6);
    });

    it("lets Ada make way upstream at the centre with the slowest engine, towing", () => {
      const flight = emptyFlight(point);
      flight.tow = { x: point.x + tangent.x * 40, y: point.y + tangent.y * 40 };
      const upstream = { x: -tangent.x, y: -tangent.y };
      for (let frame = 0; frame < 180; frame++) {
        tick(flight, upstream);
      }
      expect(dot(flight.velocity, upstream)).toBeGreaterThan(CURRENTS.peakFlow + 5);
    });

    it("keeps the full drift under tow until Ada steers clear", () => {
      const flight = emptyFlight(point);
      flight.tow = { x: point.x - tangent.x * 40, y: point.y - tangent.y * 40 };
      const top = normalTop(flight);
      for (let frame = 0; frame < 60; frame++) {
        tick(flight);
      }
      expect(speed(tick(flight))).toBeCloseTo(CURRENTS.peakFlow, -1);
      let outside = false;
      for (let frame = 0; frame < 360 && !outside; frame++) {
        const along = nearestOnCurrent(current, flight.player).tangent;
        tick(flight, { x: -along.y, y: along.x });
        outside = speed(flowAt(3, flight.player)) === 0;
      }
      expect(outside).toBe(true);
      expect(flight.tow).toBeDefined();
      expect(speed(tick(flight, normal))).toBeCloseTo(0, 6);
      expect(speed(flight.velocity)).toBeGreaterThan(0);
      expect(speed(flight.velocity)).toBeLessThanOrEqual(top * JOB_TUNING.tow.topSpeedScale + 1e-6);
    });
  });

  it("adds flow to active small craft while frigates use only their own velocity and pickups hold", () => {
    // A current without a river, so no river rock on the centre line meets the ship.
    const current = currents.find((entry) => entry.length > 3500 && !entry.debris)!;
    const { point } = middle(current);
    const flight = emptyFlight({ x: point.x + 600, y: point.y + 600 });
    // Each sits on the centre line, far enough apart that no ship blocks another.
    const along = (arc: number) => pointOnCurrent(current, current.length / 2 + arc).point;
    const ship = (archetype: "frigate" | "swarm", at: Vec): SpaceObject => ({
      ...at,
      enemy: {
        ...createEnemy(
          enemyCatalog[archetype],
          { archetype, id: archetype, packId: null, phase: 0 },
          at,
        ),
        returning: true,
      },
      hp: enemyCatalog[archetype].hp,
      id: archetype,
      kind: "enemy",
      radius: 10,
    });
    const swarmStart = along(-300);
    const frigateStart = along(300);
    const pickupStart = along(0);
    const swarm = ship("swarm", swarmStart);
    const frigate = ship("frigate", frigateStart);
    const pickup: SpaceObject = {
      ...pickupStart,
      amount: 1,
      hp: 1,
      id: "dust",
      kind: "pickup",
      radius: 5,
    };
    flight.objects.push(swarm, frigate, pickup);
    const dt = 1 / 600;
    stepFlight(CONTENT, dt, idle, flight);
    const swarmFlow = flowAt(3, swarmStart);
    expect(speed(swarmFlow)).toBeGreaterThan(0);
    expect(speed(flowAt(3, pickupStart))).toBeGreaterThan(0);
    expect(speed(flowAt(3, frigateStart))).toBeGreaterThan(0);
    for (const axis of ["x", "y"] as const) {
      expect((swarm[axis] - swarmStart[axis]) / dt).toBeCloseTo(
        swarm.enemy!.velocity[axis] + swarmFlow[axis],
        5,
      );
      expect(pickup[axis]).toBe(pickupStart[axis]);
      expect((frigate[axis] - frigateStart[axis]) / dt).toBeCloseTo(
        frigate.enemy!.velocity[axis],
        5,
      );
    }
  });

  it("keep asteroids out of their bands", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { point } = middle(current);
    const flight = createFlight(CONTENT, 3, 5, { known: [] });
    flight.player = { x: point.x + 600, y: point.y + 600 };
    stepFlight(CONTENT, 0.001, idle, flight);
    const rocks = flight.objects.filter(
      (object) => object.kind === "rock" && !object.id.startsWith("river:"),
    );
    expect(rocks.length).toBeGreaterThan(0);
    for (const rock of rocks) {
      expect(inCurrent(3, rock.radius + (rock.orbit?.radius ?? 0), rock)).toBe(false);
    }
  });

  it("carry debris rivers along their centre line with the local current contribution", () => {
    const current = currents.find((entry) => entry.debris)!;
    const flight = emptyFlight({ x: current.points[0]!.x + 900, y: current.points[0]!.y + 900 });
    stepFlight(CONTENT, 0.001, idle, flight);
    const rock = flight.objects.find((object) => object.river?.current === current.id)!;
    expect(rock.kind).toBe("debris");
    const start = nearestOnCurrent(current, rock).arc;
    expect(nearestOnCurrent(current, rock).distance).toBeLessThan(1e-6);
    expect(Math.hypot(rock.velocity!.x, rock.velocity!.y)).toBeGreaterThan(CURRENTS.peakFlow);
    for (let step = 0; step < 60; step++) {
      stepFlight(CONTENT, 1 / 60, idle, flight);
    }
    const travelled = nearestOnCurrent(current, rock).arc - start;
    const wrapped = travelled < 0 ? travelled + current.length : travelled;
    expect(wrapped).toBeGreaterThan(CURRENTS.peakFlow);
  });

  it("keep story destinations clear", () => {
    const current = currents.find((entry) => entry.length > 3500)!;
    const { point } = middle(current);
    const flight = emptyFlight({ x: point.x - 1024, y: point.y });
    flight.velocity = { x: 1, y: 0 };
    const destination = ensureDestination(CONTENT, "whale", flight);
    expect(inCurrent(3, CURRENTS.clearance, destination)).toBe(false);
    expect(currentsNear(3, 0, destination).length).toBeGreaterThanOrEqual(0);
  });
});
