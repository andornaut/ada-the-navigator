import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { CURRENTS } from "../../data/galaxyFeatures.ts";
import type { Vec } from "../../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../../saving/index.ts";
import { playOpening, supportEntropy } from "../../testing/launch.ts";
import { currentsNear, pointOnCurrent } from "../currents.ts";
import { debrisFrameOf, debrisSilhouette } from "../debrisBody.ts";
import { GameModel } from "../game/gameModel.ts";
import type { FlightEvent, SpaceObject } from "../types.ts";
import { moveDebris } from "./debrisMotion.ts";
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
    river: { arc: distance, current: current.id, distance },
    velocity: { x: tangent.x * speed, y: tangent.y * speed },
  };
  flight.objects = [rock];
  flight.player = player;
  const bump = vi.fn();
  const events: FlightEvent[] = [];
  const step = (dt: number) => {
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
