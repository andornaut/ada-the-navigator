import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import type { Vec } from "../../data/types.ts";
import { fromScreen } from "../../lib/index.ts";
import { restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { playOpening, supportEntropy } from "../../testing/launch.ts";
import {
  currentsNear,
  currentSpeedScale,
  flowAt,
  inCurrent,
  pointOnCurrent,
  worldCurrentsNear,
} from "../currents.ts";
import {
  debrisFrameOf,
  debrisPieceIndex,
  debrisSilhouette,
  whirlpoolDebrisHp,
} from "../debrisBody.ts";
import { GameModel } from "../game/gameModel.ts";
import type { FlightEvent, SpaceObject } from "../types.ts";
import { flightWorldContext } from "../world/index.ts";
import { moveDebris } from "./debrisMotion.ts";
import { stepFlight } from "./index.ts";
import { createUnpopulatedFlight } from "./lifecycle.ts";

const current = currentsNear(3, 20000, { x: 0, y: 0 }).find(({ debris }) => debris)!;
const entry = pointOnCurrent(current, 0);
const exit = pointOnCurrent(current, current.length);
const speed = CURRENTS.peakFlow;
const along = ({ x, y }: Vec, tangent: Vec, distance: number): Vec => ({
  x: x + tangent.x * distance,
  y: y + tangent.y * distance,
});

function fixture(distance: number, player: Vec) {
  const flight = createUnpopulatedFlight(CONTENT, 3, 11);
  const { point, tangent } = pointOnCurrent(current, distance);
  const rock: SpaceObject = {
    ...along(point, tangent, Math.max(0, distance - current.length)),
    hp: 3,
    id: `river:${current.id}:0`,
    kind: "debris",
    radius: CONTENT.tuning.flight.rockRadius,
    river: { arc: distance, current: current.id, distance, maxHp: 3 },
    velocity: { x: tangent.x * speed, y: tangent.y * speed },
  };
  flight.objects = [rock];
  flight.player = player;
  const bump = vi.fn();
  const events: FlightEvent[] = [];
  const step = (dt: number, scale = 0) => {
    flight.time += dt;
    moveDebris(
      {
        bumpAda: bump,
        drawnOf: (_, object) => debrisSilhouette(3, object),
        frameOf: (_, object) => debrisFrameOf(3, object, false, flight.time),
      },
      CONTENT,
      dt,
      events,
      flight,
      { viewportHeight: 360, viewportWidth: 783 },
      scale,
    );
  };
  return { bump, events, flight, rock, step };
}

describe("Whirlpool river exits", () => {
  it("continues on the exit tangent at full speed and stays solid", () => {
    const player = along(exit.point, { x: -exit.tangent.y, y: exit.tangent.x }, 85);
    const { rock, step } = fixture(current.length - 1, player);
    const original = debrisSilhouette(3, rock);
    step(5 / speed);
    const expected = along(exit.point, exit.tangent, 4);
    expect(rock.x).toBeCloseTo(expected.x, 9);
    expect(rock.y).toBeCloseTo(expected.y, 9);
    expect(rock.river?.distance).toBeCloseTo(current.length + 4, 9);
    expect(rock.hp).toBe(3);
    expect(debrisSilhouette(3, rock)).toBe(original);
  });

  it("keeps the coasting silhouette's swept collision", () => {
    const player = along(exit.point, exit.tangent, 65);
    const { bump, rock, step } = fixture(current.length + 65, player);
    step(1 / 60);
    expect(bump).toHaveBeenCalledOnce();
    expect(rock.river?.distance).toBeGreaterThan(current.length + 65);
  });

  it("recycles off-view without sweeping a collision from exit to entry", () => {
    const player = {
      x: (entry.point.x + exit.point.x) / 2,
      y: (entry.point.y + exit.point.y) / 2,
    };
    const { bump, events, rock, step } = fixture(current.length + 5, player);
    step(1 / 60);
    expect(rock.river?.distance).toBe(0);
    expect({ x: rock.x, y: rock.y }).toEqual(entry.point);
    expect(bump).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it("keeps the entry empty while Ada is watching it", () => {
    const { rock, step } = fixture(current.length + 5, entry.point);
    step(1 / 60);
    expect(rock.river?.distance).toBeGreaterThan(current.length + 5);
  });

  it("retires a followed piece with a cosmetic event after clearing the endpoint view", () => {
    const coast = 1500;
    const player = along(exit.point, exit.tangent, coast);
    const { events, rock, step } = fixture(current.length + coast, player);
    step(1 / 60);
    expect(rock.hp).toBe(0);
    expect(events).toEqual([
      { id: rock.id, type: "riverDebrisRetired", velocity: rock.velocity, x: rock.x, y: rock.y },
    ]);
  });

  it("keeps the coasting distance through the save codec", () => {
    const player = along(exit.point, exit.tangent, 50);
    const { rock } = fixture(current.length + 70, player);
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2, 3];
    model.startGalaxy(3);
    playOpening(model);
    model.state.flight!.objects = [rock];
    expect(restoreSave(model.save())?.flight?.objects[0]?.river).toEqual(rock.river);
  });

  it("resumes an old seed-phase save without wrapping at the exit", () => {
    const { rock, step } = fixture(current.length - 1, exit.point);
    delete rock.river!.distance;
    step(5 / speed);
    expect(rock.river?.distance).toBeCloseTo(current.length + 4, 9);
  });
});

describe("Whirlpool destructive debris and ordinary rock drift", () => {
  const middle = current.length / 2;
  const { point, tangent } = pointOnCurrent(current, middle);
  const normal = { x: -tangent.y, y: tangent.x };
  const scale = currentSpeedScale(400);
  const dt = 1 / 60;
  const far = along(point, normal, 900);

  it("advances debris on the centre line at the baseline speed plus the local current", () => {
    const { rock, step } = fixture(middle, far);
    step(dt, scale);
    const travelled = (speed + 150) * dt;
    const expected = pointOnCurrent(current, middle + travelled).point;
    expect(rock.river?.distance).toBeCloseTo(middle + travelled, 10);
    expect(rock.x).toBeCloseTo(expected.x, 10);
    expect(rock.y).toBeCloseTo(expected.y, 10);
    expect(Math.hypot(rock.velocity!.x, rock.velocity!.y)).toBeCloseTo(speed + 150, 10);
  });

  it.each([
    ["stationary", 0, 0],
    ["downstream", 60, 0],
    ["upstream", -60, 0],
    ["sideways", 0, 60],
  ] as const)(
    "adds local flow to a %s ordinary rock without changing its velocity",
    (mode, down, across) => {
      const { flight, step } = fixture(middle, far);
      const at = point;
      const velocity = along({ x: 0, y: 0 }, tangent, down);
      velocity.x += normal.x * across;
      velocity.y += normal.y * across;
      const rock: SpaceObject = {
        ...at,
        hp: 3,
        id: "ordinary",
        kind: mode === "stationary" ? "rock" : "debris",
        radius: 15,
        ...(mode === "stationary" ? {} : { asteroid: "asteroid-s1", velocity }),
      };
      flight.objects = [rock];
      const flow = flowAt(3, at);
      expect(Math.hypot(flow.x, flow.y)).toBeGreaterThan(0);
      if (mode === "stationary") {
        // The same 37.5% of engine top speed that Ada approaches at this strength.
        expect(Math.hypot(flow.x * scale, flow.y * scale)).toBeCloseTo(150, 9);
      }
      step(dt, scale);
      const first = -Math.expm1(-3 * dt);
      expect(rock.x).toBeCloseTo(at.x + (velocity.x + flow.x * scale * first) * dt, 9);
      expect(rock.y).toBeCloseTo(at.y + (velocity.y + flow.y * scale * first) * dt, 9);
      expect(rock.velocity).toEqual(mode === "stationary" ? undefined : velocity);
    },
  );

  it.each([30, 60, 120])(
    "preserves perpendicular rock motion and eases the exit drift at %i Hz",
    (rate) => {
      const { flight, step } = fixture(middle, far);
      const dt = 1 / rate;
      const velocity = along({ x: 0, y: 0 }, normal, 300);
      const rock: SpaceObject = {
        ...along(point, normal, current.width / 4),
        asteroid: "asteroid-s1",
        hp: 3,
        id: "crossing",
        kind: "debris",
        radius: 15,
        velocity,
      };
      flight.objects = [rock];
      const tick = () => {
        const { x, y } = rock;
        step(dt, scale);
        expect(rock.velocity).toEqual(velocity);
        return { x: (rock.x - x) / dt - velocity.x, y: (rock.y - y) / dt - velocity.y };
      };
      let drift = { x: 0, y: 0 };
      for (let frame = 0; frame < rate && inCurrent(3, 0, rock); frame++) {
        drift = tick();
      }
      expect(flowAt(3, rock)).toEqual({ x: 0, y: 0 });
      expect(Math.hypot(drift.x, drift.y)).toBeGreaterThan(1);
      const exit = tick();
      expect(exit.x).toBeCloseTo(drift.x * Math.exp(-3 * dt), 7);
      expect(exit.y).toBeCloseTo(drift.y * Math.exp(-3 * dt), 7);
      for (let frame = 1; frame < rate; frame++) {
        expect(flowAt(3, rock)).toEqual({ x: 0, y: 0 });
        drift = tick();
      }
      expect(drift.x).toBeCloseTo(exit.x * Math.exp(-3 * (1 - dt)), 7);
      expect(drift.y).toBeCloseTo(exit.y * Math.exp(-3 * (1 - dt)), 7);
    },
  );

  it("keeps intrinsic travel for a rock that has never entered a current", () => {
    const { flight, step } = fixture(middle, far);
    const velocity = along({ x: 0, y: 0 }, normal, 100);
    const at = { x: 0, y: 0 };
    const rock: SpaceObject = {
      ...at,
      asteroid: "asteroid-s1",
      hp: 3,
      id: "clear",
      kind: "debris",
      radius: 15,
      velocity,
    };
    flight.objects = [rock];
    expect(flowAt(3, rock)).toEqual({ x: 0, y: 0 });
    step(dt, scale);
    expect(rock.x).toBeCloseTo(at.x + velocity.x * dt, 9);
    expect(rock.y).toBeCloseTo(at.y + velocity.y * dt, 9);
    expect(rock.velocity).toEqual(velocity);
  });

  it.each([0, 1])(
    "destroys authored debris shape %i with actual shots and retains its tombstone",
    (piece) => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [1, 2, 3];
      model.startGalaxy(3);
      playOpening(model);
      const flight = model.state.flight!;
      const liveCurrent = worldCurrentsNear(
        flightWorldContext(flight),
        3,
        20000,
        flight.player,
      ).find(({ debris }) => debris)!;
      const distance = liveCurrent.length / 2;
      const { point: target, tangent: direction } = pointOnCurrent(liveCurrent, distance);
      const id = Array.from({ length: 50 }, (_, index) => `river:${liveCurrent.id}:${index}`).find(
        (candidate) => debrisPieceIndex(2, candidate) === piece,
      )!;
      const maxHp = whirlpoolDebrisHp(id);
      expect(maxHp).toBe(piece === 0 ? 5 : 3);
      const rock: SpaceObject = {
        ...target,
        hp: maxHp,
        id,
        kind: "debris",
        radius: CONTENT.tuning.flight.rockRadius,
        river: { arc: distance, current: liveCurrent.id, distance, maxHp },
        velocity: { x: direction.x * speed, y: direction.y * speed },
      };
      flight.player = along(target, { x: -direction.y, y: direction.x }, 500);
      flight.objects = [rock];
      const idle = {
        aim: { x: 0, y: 0 },
        move: { x: 0, y: 0 },
        reducedMotion: true,
        use: false,
      };
      const part = debrisSilhouette(3, rock)!.frames[0]![0]!;
      const offset = fromScreen({
        x: part.reduce((sum, corner) => sum + corner.x, 0) / part.length,
        y: part.reduce((sum, corner) => sum + corner.y, 0) / part.length,
      });
      for (let n = 1; n <= maxHp; n++) {
        flight.shots.push({
          damage: 1,
          enemy: false,
          hitIds: [],
          id: `debris-shot:${n}`,
          life: 1,
          piercing: false,
          velocity: { x: 0, y: 0 },
          x: rock.x + offset.x,
          y: rock.y + offset.y,
        });
        const events = stepFlight(CONTENT, 0.001, idle, flight);
        expect(rock.hp).toBe(maxHp - n);
        expect(events.some(({ type }) => type === "riverDebrisRetired")).toBe(n === maxHp);
        expect(events.some(({ type }) => type === "asteroidDestroyed")).toBe(false);
      }
      expect(flight.objects.some((object) => object.id === id)).toBe(false);
      expect(flight.world.notables[id]).toBeNull();
      const restored = restoreSave(model.save())?.flight;
      expect(restored?.world.notables[id]).toBeNull();
      stepFlight(CONTENT, dt, idle, restored!);
      expect(restored?.objects.some((object) => object.id === id)).toBe(false);
    },
  );
});
