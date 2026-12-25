import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { EnemyArchetype } from "../data/enemyCatalog.ts";
import { PHANTOM_FLAGSHIP_ID, retaliatorVariant } from "../data/enemyIdentity.ts";
import { ENEMY_KEEP_MOVING } from "../data/enemyNavigation.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_TUNING } from "../data/phantom.ts";
import { SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy, type EnemyState } from "./ai/index.ts";
import { ASTEROID_SHAPES } from "./asteroids.ts";
import { GameModel } from "./game/gameModel.ts";
import { MOVING_ROCK_PREFIX } from "./rockRicochet.ts";
import type { SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const dt = SIMULATION_STEP_SECONDS;

/** A flight in `galaxy` with its opening played and no enemies, Ada at `player`. */
function flightModel(galaxy: GalaxyNumber, player: Vec): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.state.progress[galaxy].opened = true;
  model.state.progress[galaxy].introduced = true;
  model.state.seenConversations.push(...CONVERSATIONS.map((conversation) => conversation.id));
  model.state.economy.levels.shield = 3;
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.player = { ...player };
  flight.velocity = { x: 0, y: 0 };
  flight.shots = [];
  flight.mines = [];
  flight.objects = flight.objects.filter((object) => object.kind !== "enemy");
  return model;
}

/** An enemy of `archetype` at `position`, unengaged, added to the model's flight. */
function addEnemy(
  model: GameModel,
  archetype: EnemyArchetype,
  id: string,
  position: Vec,
  patch: Partial<EnemyState> = {},
  object: Partial<SpaceObject> = {},
): SpaceObject {
  const flight = model.state.flight!;
  const definition = enemyActorDefinition(flight.galaxy, archetype, id, 1);
  const enemy = {
    ...createEnemy(
      definition,
      { archetype, id, packId: null, phase: 0.4, weaponLevel: 1 },
      position,
    ),
    ...patch,
  };
  const added: SpaceObject = {
    ...position,
    enemy,
    hp: enemy.hp,
    id,
    kind: "enemy",
    persistent: false,
    radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
    ...object,
  };
  flight.objects.push(added);
  return added;
}

/** One simulation step with any story line dismissed, so the flight keeps running. */
function stepModel(model: GameModel): void {
  model.state.dialogue = null;
  model.step(dt, idle);
}

const speed = (object: SpaceObject) =>
  Math.hypot(object.enemy!.velocity.x, object.enemy!.velocity.y);

describe("keep moving in flight", () => {
  it("slides two idle ships that meet head on past each other instead of locking", () => {
    const point = { x: 30000, y: 5000 };
    const model = flightModel(1, { x: point.x, y: point.y + 500 });
    // One step generates the region around Ada first; its rocks and ships are cleared, so the
    // pair meet only each other.
    stepModel(model);
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && object.kind !== "enemy",
    );
    // The overlapping pair press toward opposite homes along a diagonal.
    const towardB = { x: Math.SQRT1_2, y: Math.SQRT1_2 };
    const towardA = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 };
    const a = addEnemy(model, "fighter", "lock:a", point, {
      facing: towardB,
      heading: towardB,
      home: { x: point.x + 424, y: point.y + 424 },
      velocity: { x: 60, y: 60 },
    });
    const b = addEnemy(
      model,
      "fighter",
      "lock:b",
      { x: point.x + 14, y: point.y + 14 },
      {
        facing: towardA,
        heading: towardA,
        home: { x: point.x - 410, y: point.y - 410 },
        velocity: { x: -60, y: -60 },
      },
    );
    let stalled = 0;
    let total = 0;
    let samples = 0;
    for (let step = 0; step * dt < 8; step++) {
      const beforeA = { x: a.x, y: a.y };
      const beforeB = { x: b.x, y: b.y };
      stepModel(model);
      // Ships and rocks the region spawns meanwhile leave, so the pair meet only each other.
      flight.objects = flight.objects.filter(
        (object) =>
          object.kind !== "rock" &&
          (object.kind !== "enemy" || object.id === a.id || object.id === b.id),
      );
      if (step === 0) {
        // The first ship moves before the second. Its X move alone closes on the peer,
        // but the combined tangent step separates them.
        const separation = Math.hypot(beforeA.x - beforeB.x, beforeA.y - beforeB.y);
        expect(separation).toBeLessThan(a.radius + b.radius);
        expect(a.x).toBeGreaterThan(beforeA.x);
        expect(a.y).toBeLessThan(beforeA.y);
        expect(Math.hypot(a.x - beforeB.x, beforeA.y - beforeB.y)).toBeLessThan(separation);
        expect(Math.hypot(a.x - beforeB.x, a.y - beforeB.y)).toBeGreaterThan(separation);
      }
      const moved = Math.min(
        Math.hypot(a.x - beforeA.x, a.y - beforeA.y),
        Math.hypot(b.x - beforeB.x, b.y - beforeB.y),
      );
      stalled = moved / dt < 8 ? stalled + dt : 0;
      expect(stalled).toBeLessThan(1);
      if (step * dt > 3) {
        total += speed(a) + speed(b);
        samples += 2;
      }
    }
    // They keep their pace; only a turn back on their patrols dips briefly.
    expect(total / samples).toBeGreaterThan(160 * ENEMY_KEEP_MOVING.minimumShare);
    // No other ship or rock joined the contact.
    expect(flight.objects.filter((object) => object.kind === "enemy")).toEqual([a, b]);
    expect(flight.objects.some((object) => object.kind === "rock")).toBe(false);
  });

  it("steers a powered ship out along the mean of two peer contacts", () => {
    const point = { x: 30000, y: 5000 };
    const model = flightModel(1, { x: point.x, y: point.y + 500 });
    stepModel(model);
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && object.kind !== "enemy",
    );
    const heading = { x: 1, y: 0 };
    const ship = addEnemy(model, "fighter", "wedge:ship", point, {
      facing: heading,
      heading,
      home: { x: point.x + 600, y: point.y },
      velocity: { x: 80, y: 0 },
    });
    const upper = addEnemy(model, "fighter", "wedge:upper", { x: point.x + 16, y: point.y + 12 });
    const lower = addEnemy(model, "fighter", "wedge:lower", { x: point.x + 16, y: point.y - 12 });
    for (const peer of [upper, lower]) {
      expect(Math.hypot(peer.x - point.x, peer.y - point.y)).toBe(ship.radius + peer.radius);
    }

    stepModel(model);

    // Each contact tangent is oblique. The two outward normals sum straight west.
    expect(ship.x).toBeLessThan(point.x);
    expect(ship.y).toBeCloseTo(point.y, 8);
  });

  it("turns a blockade ship along its 600 reach instead of holding it at the limit", () => {
    const model = flightModel(6, { x: 0, y: 3000 });
    // One step generates the region around Ada first; its rocks and ships are cleared, so the
    // blockade ship turns at its reach alone.
    stepModel(model);
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && object.kind !== "enemy",
    );
    const home = { x: 0, y: 0 };
    const ship = addEnemy(
      model,
      "fighter",
      "blockade:a",
      { x: PHANTOM_TUNING.blockadeReach - 2, y: 0 },
      { home, velocity: { x: 160, y: 0 } },
      { routeId: PHANTOM_DESTINATIONS[0] },
    );
    let slowest = Infinity;
    for (let step = 0; step * dt < 6; step++) {
      stepModel(model);
      expect(Math.hypot(ship.x, ship.y)).toBeLessThanOrEqual(PHANTOM_TUNING.blockadeReach + 1e-6);
      if (step * dt > 1) {
        slowest = Math.min(slowest, speed(ship));
      }
    }
    expect(slowest).toBeGreaterThan(160 * ENEMY_KEEP_MOVING.minimumShare * 0.5);
  });

  it("stands Phantom's drones down to a home patrol without fire once the flagship is salvaged", () => {
    const model = flightModel(6, { x: 9000, y: 0 });
    // The region's own rocks and ships are cleared, so nothing pushes the drone into Ada.
    stepModel(model);
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && object.kind !== "enemy",
    );
    flight.phantom = {
      allies: [],
      allyTurn: 0,
      blockades: {},
      chatter: [],
      disabledCued: false,
      enemyIds: [PHANTOM_FLAGSHIP_ID, "drone"],
      phase: "salvaged",
      resolvedIds: [],
      wave: 3,
      waypoint: { x: 8000, y: 0 },
    };
    const drone = addEnemy(
      model,
      "fighter",
      "drone",
      { x: 9200, y: 0 },
      {
        engaged: true,
        home: { x: 9300, y: 0 },
        primaryCooldown: 0,
      },
    );
    let slowest = Infinity;
    for (let step = 0; step * dt < 6; step++) {
      stepModel(model);
      expect(flight.shots.some((shot) => shot.enemy)).toBe(false);
      expect(drone.enemy!.engaged).toBe(false);
      if (step * dt > 2) {
        slowest = Math.min(slowest, speed(drone));
      }
    }
    expect(slowest).toBeGreaterThanOrEqual(160 * ENEMY_KEEP_MOVING.minimumShare * 0.9);
  });

  it("traces a qualifying rock with a Mining Freighter and keeps its tracing through a save", () => {
    const point = { x: 32000, y: 8000 };
    const model = flightModel(1, { x: point.x, y: point.y + 900 });
    const flight = model.state.flight!;
    const shape = [...ASTEROID_SHAPES.values()].find((entry) => entry.size === "large")!;
    // Generate the region first, then clear ambient rocks so the fixture has a clear approach.
    stepModel(model);
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && !object.id.startsWith(MOVING_ROCK_PREFIX),
    );
    flight.objects.push({
      asteroid: shape.id,
      hp: 99,
      id: "trace-rock",
      kind: "rock",
      radius: shape.radius,
      x: point.x + 400,
      y: point.y,
    });
    let index = 0;
    while (
      retaliatorVariant({ archetype: "retaliator", id: `trace-miner:${index}` }) !==
      "retaliatorMiningFreighter"
    ) {
      index++;
    }
    const miner = addEnemy(model, "retaliator", `trace-miner:${index}`, point);
    let slowest = Infinity;
    for (let step = 0; step * dt < 5; step++) {
      stepModel(model);
      if (step * dt > 2) {
        slowest = Math.min(slowest, speed(miner));
      }
    }
    // The fixture rock is selected and remains a live tracing target at rest.
    const tracing = miner.enemy!.miner!;
    expect(tracing.picks).toEqual(["trace-rock"]);
    expect(tracing.rock).toBe("trace-rock");
    const traced = flight.objects.find((object) => object.id === tracing.rock);
    expect(traced?.kind).toBe("rock");
    expect(traced!.hp).toBeGreaterThan(0);
    expect(traced?.velocity).toBeUndefined();
    // It traces at the minimum speed, dipping briefly through the outline's corners.
    expect(slowest).toBeGreaterThanOrEqual(120 * ENEMY_KEEP_MOVING.minimumShare * 0.8);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.flight).toEqual(flight);
    stepModel(model);
    stepModel(resumed);
    expect(resumed.state.flight).toEqual(flight);
  });
});
