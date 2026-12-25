import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { type EnemyArchetype, enemyCatalog } from "../../data/enemyCatalog.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { createEnemy } from "../ai/index.ts";
import { ASTEROID_SHAPES } from "../asteroids.ts";
import { nearView } from "../contactView.ts";
import { GameModel } from "../game/gameModel.ts";
import type { SpaceObject } from "../types.ts";
import { sceneryResolution } from "./flightShared.ts";
import { createUnpopulatedFlight, stepFlight, teleport } from "./index.ts";
import { enterView, meetFirstView, shipSceneryContact } from "./viewEntry.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const WORLD = {};

function empty(galaxy: GalaxyNumber = 1) {
  const flight = createUnpopulatedFlight(CONTENT, galaxy, 977);
  flight.player = { x: 0, y: 0 };
  flight.objects = [];
  return flight;
}

function ship(id: string, archetype: EnemyArchetype, at: Vec, velocity: Vec): SpaceObject {
  const definition = enemyCatalog[archetype];
  const enemy = createEnemy(definition, { archetype, id, packId: null, phase: 0 }, at);
  enemy.velocity = velocity;
  const radius = CONTENT.tuning.flight.shipRadius * definition.sizeRatio;
  return { ...at, enemy, hp: enemy.hp, id, kind: "enemy", radius };
}

const rock = (id: string, asteroid: string, at: Vec): SpaceObject => ({
  ...at,
  asteroid,
  hp: 100,
  id,
  kind: "rock",
  radius: 20,
});

describe("a ship out of view", () => {
  it("flies straight through a rock, a station and another ship", () => {
    const flight = empty();
    const at = { x: 1200, y: -450 };
    const mover = ship("mover", "capital", at, { x: 0, y: 60 });
    mover.enemy!.engaged = true;
    mover.enemy!.home = { x: 1200, y: 400 };
    mover.enemy!.returning = true;
    const huge = [...ASTEROID_SHAPES.keys()].at(-1)!;
    flight.objects = [
      mover,
      rock("wall", huge, { x: 1200, y: -300 }),
      ship("peer", "frigate", { x: 1200, y: -200 }, { x: 0, y: 0 }),
      { hp: 1, id: "station", kind: "station", radius: 40, x: 1200, y: 50 },
    ];
    let previous = mover.y;
    for (let i = 0; i < 320; i++) {
      stepFlight(CONTENT, 0.05, IDLE, flight);
      const now = flight.objects.find(({ id }) => id === "mover")!;
      expect(now.y).toBeGreaterThanOrEqual(previous);
      expect(Math.abs(now.x - 1200)).toBeLessThan(1);
      previous = now.y;
    }
    expect(previous).toBeGreaterThan(50);
  });
});

describe("a ship that comes near the view", () => {
  const shapes = [...ASTEROID_SHAPES.keys()];

  it.each(["swarm", "fighter", "frigate", "capital"] as const)(
    "leaves any rock it overlaps, unseen and with its velocity, as a %s",
    (archetype) => {
      for (const shape of shapes) {
        for (let index = 0; index < 8; index++) {
          const angle = (index * Math.PI) / 4;
          const flight = empty();
          // Just inside the margin on every side.
          let distance = 1200;
          const at = () => ({ x: Math.cos(angle) * distance, y: Math.sin(angle) * distance });
          const mover = ship("mover", archetype, at(), { x: 30, y: -40 });
          while (!nearView(WORLD, flight.player, mover.radius * Math.SQRT2, at())) {
            distance -= 5;
          }
          Object.assign(mover, at());
          const wall = rock("wall", shape, { x: mover.x + 5, y: mover.y - 5 });
          flight.objects = [mover, wall];
          enterView(CONTENT, flight, [mover], mover);
          const { contactOf, reach } = shipSceneryContact(flight, mover);
          expect(
            contactOf(
              wall,
              mover,
              sceneryResolution.frameOf(flight, wall),
              sceneryResolution.drawnOf(flight, wall),
            ),
          ).toBeNull();
          expect(nearView(WORLD, flight.player, reach, mover, 0)).toBe(false);
          expect(mover.enemy!.velocity).toEqual({ x: 30, y: -40 });
        }
      }
    },
  );

  it("leaves a ship already there and a station's zone", () => {
    const flight = empty();
    const first = ship("first", "frigate", { x: 420, y: -420 }, { x: 0, y: 0 });
    first.enemy!.inView = true;
    const second = ship("second", "frigate", { x: 425, y: -420 }, { x: 0, y: 0 });
    flight.objects = [first, second];
    enterView(CONTENT, flight, flight.objects, second);
    expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThanOrEqual(
      first.radius + second.radius,
    );
    const station: SpaceObject = { hp: 1, id: "s", kind: "station", radius: 40, x: 500, y: -500 };
    const third = ship("third", "swarm", { x: 430, y: -430 }, { x: 0, y: 0 });
    flight.objects = [station, third];
    enterView(CONTENT, flight, [third], third);
    expect(Math.hypot(third.x - station.x, third.y - station.y)).toBeGreaterThan(300);
  });

  it("stays put when nothing is in its way", () => {
    const flight = empty();
    const mover = ship("mover", "frigate", { x: 420, y: -420 }, { x: 0, y: 0 });
    flight.objects = [mover];
    enterView(CONTENT, flight, [mover], mover);
    expect([mover.x, mover.y]).toEqual([420, -420]);
  });
});

describe("the first frame", () => {
  /** A capital inside a huge rock, just out of the widest view. */
  function wedged(from: Vec): [SpaceObject, SpaceObject] {
    const at = { x: from.x + 300, y: from.y - 300 };
    const huge = [...ASTEROID_SHAPES.keys()].at(-1)!;
    const mover = ship("test:mover", "capital", at, { x: 0, y: 0 });
    return [mover, rock("test:wall", huge, { x: at.x + 5, y: at.y })];
  }

  it("shows no ship inside a rock, whatever put it there", () => {
    const flight = empty();
    const [mover, wall] = wedged(flight.player);
    flight.objects = [mover, wall];
    meetFirstView(CONTENT, flight);
    const { contactOf } = shipSceneryContact(flight, mover);
    expect(mover.enemy!.inView).toBe(true);
    expect(mover.enemy!.position).toEqual({ x: mover.x, y: mover.y });
    expect(
      contactOf(
        wall,
        mover,
        sceneryResolution.frameOf(flight, wall),
        sceneryResolution.drawnOf(flight, wall),
      ),
    ).toBeNull();
  });

  it("settles the ships around the end of a Travel", () => {
    const flight = empty();
    const arrival = { x: 1000, y: 1000 };
    const [mover, wall] = wedged(arrival);
    mover.persistent = true;
    flight.objects = [mover, wall];
    expect(teleport(CONTENT, arrival, flight)).toBe(true);
    const { contactOf } = shipSceneryContact(flight, mover);
    expect(flight.objects).toContain(mover);
    expect(mover.enemy!.inView).toBe(true);
    for (const other of flight.objects.filter(({ kind }) => kind === "rock")) {
      expect(
        contactOf(
          other,
          mover,
          sceneryResolution.frameOf(flight, other),
          sceneryResolution.drawnOf(flight, other),
        ),
      ).toBeNull();
    }
  });

  it("moves no ship on Continue, or in the step after it", () => {
    const model = new GameModel(CONTENT, () => 977, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const [mover, wall] = wedged(flight.player);
    flight.objects = [mover, wall];
    meetFirstView(CONTENT, flight);
    const settled = { x: mover.x, y: mover.y };
    const resumed = new GameModel(CONTENT, () => 977, SAVE_RESTORE, model.save());
    resumed.continueGame();
    const after = () => resumed.state.flight!.objects.find(({ id }) => id === mover.id)!;
    expect({ x: after().x, y: after().y }).toEqual(settled);
    resumed.step(1 / 60, IDLE);
    expect(Math.hypot(after().x - settled.x, after().y - settled.y)).toBeLessThan(3);
  });
});
