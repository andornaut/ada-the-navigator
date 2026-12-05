import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import type { EnemyActorKind } from "../../data/enemyActors.ts";
import { enemyCatalog, type EnemyDefinition } from "../../data/enemyCatalog.ts";
import { enemyEnginePhysics } from "../../data/enemyEngineLevels.ts";
import {
  type EnemyGeometryKey,
  enemyGeometryKey,
  PHANTOM_FLAGSHIP_ID,
} from "../../data/enemyIdentity.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { ROUTE_POSITION, type RoutePosition } from "../../data/galaxies.ts";
import { SHARED_SHIP_PHYSICS, type ShipPhysics } from "../../data/shipPhysics.ts";
import { actualGap } from "../../testing/aiGeometry.ts";
import { ASTEROID_SHAPES, scenerySilhouette, worldSceneryBodyContact } from "../asteroids.ts";
import { enemyHull } from "../enemyBody.ts";
import { direction, stepShipMotion, turnToward } from "../shipPhysics.ts";
import type { SpaceObject } from "../types.ts";
import { createEnemy } from "./enemyAi.ts";
import { avoidObstacles, steerAroundObstacles } from "./obstacleNavigation.ts";
import { worldNavigationQuery } from "./worldNavigation/index.ts";

/** Every hull that navigates: the stationary platforms and hostile stations never steer. */
const NAVIGATING_HULLS: readonly EnemyGeometryKey[] = [
  "swarm",
  "fighter",
  "interceptor",
  "retaliator",
  "retaliatorCargoHauler",
  "retaliatorMiningFreighter",
  "frigate",
  "frigateTwin",
  "capital",
  "capitalBroad",
  "capitalCrossbow",
  "capitalForked",
  "capitalManta",
  "capitalOutrigger",
  "archie",
];

/** The first identity and route position drawing each hull. */
const HULL_IDENTITIES = new Map<
  EnemyGeometryKey,
  {
    readonly archetype: Extract<EnemyActorKind, keyof typeof enemyCatalog>;
    readonly id: string;
    readonly position: RoutePosition;
  }
>();
for (const position of [1, 2, 3, 4, 5, 6] as const) {
  for (const archetype of [
    "swarm",
    "fighter",
    "interceptor",
    "retaliator",
    "frigate",
    "capital",
  ] as const) {
    const ids = archetype === "capital" ? [PHANTOM_FLAGSHIP_ID] : [];
    for (let index = 0; index < 32; index++) {
      ids.push(`navigation-${archetype}-${index}`);
    }
    for (const id of ids) {
      const key = enemyGeometryKey({ archetype, id }, position);
      if (!HULL_IDENTITIES.has(key)) {
        HULL_IDENTITIES.set(key, { archetype, id, position });
      }
    }
  }
}

it("finds an identity drawing every navigating hull", () => {
  expect([...HULL_IDENTITIES.keys()].sort()).toEqual([...NAVIGATING_HULLS].sort());
});

/**
 * The closest the hull as drawn comes to a large authored asteroid while it steers from 800 units
 * west of it to 800 east, and the hull's final x. `physics` replaces the archetype's own.
 */
function passRock(key: EnemyGeometryKey, physics?: ShipPhysics): { closest: number; x: number } {
  {
    const { archetype, id, position } = HULL_IDENTITIES.get(key)!;
    const shape = [...ASTEROID_SHAPES.values()].find((s) => s.size === "large")!;
    const rock: SpaceObject = {
      asteroid: shape.id,
      hp: 10,
      id: "navigation-rock",
      kind: "rock",
      radius: shape.radius,
      x: 0,
      y: 0,
    };
    const definition: EnemyDefinition = {
      ...enemyCatalog[archetype],
      physics: physics ?? enemyCatalog[archetype].physics,
    };
    const radius = CONTENT.tuning.flight.shipRadius * definition.sizeRatio;
    let state = createEnemy(
      definition,
      { archetype, id, packId: null, phase: 0.4 },
      { x: -800, y: 0 },
    );
    state.facing = { x: 1, y: 0 };
    expect(enemyGeometryKey(state, position)).toBe(key);
    const dt = 1 / 60;
    let closest = Infinity;
    for (let step = 0; state.position.x < 500 && step < 2400; step++) {
      const query = worldNavigationQuery(
        { drawnOf: scenerySilhouette, frameOf: () => 0 },
        [rock],
        definition,
        position,
        { ...state, radius },
      );
      const direct = direction({ x: 800 - state.position.x, y: -state.position.y });
      // As stepEnemy does, a detour holds its side (ENEMY_AVOIDANCE.sideHoldSeconds).
      const steered = query
        ? steerAroundObstacles(
            definition.physics,
            query,
            dt,
            definition.physics.maxSpeed,
            state,
            direct,
          )
        : { request: direct };
      const request = steered.request;
      const motion = stepShipMotion(
        definition.physics,
        dt,
        { maxSpeed: definition.physics.maxSpeed, restHeading: state.facing },
        {
          direction: request,
          speed: definition.physics.maxSpeed * Math.hypot(request.x, request.y),
        },
        { heading: state.heading, velocity: state.velocity },
      );
      const age = state.age + dt;
      state = {
        ...state,
        age,
        ...("side" in steered && steered.side
          ? { avoidSide: { at: age, side: steered.side } }
          : {}),
        facing: turnToward(dt, SHARED_SHIP_PHYSICS.hullTurnSeconds, motion.velocity, state.facing),
        heading: motion.heading,
        position: {
          x: state.position.x + motion.velocity.x * dt,
          y: state.position.y + motion.velocity.y * dt,
        },
        velocity: motion.velocity,
      };
      const hull = enemyHull(state, position)!;
      expect(worldSceneryBodyContact({}, rock, state.position, hull, 0)).toBeNull();
      closest = Math.min(closest, actualGap(hull, rock, state.position));
    }
    return { closest, x: state.position.x };
  }
}

it.each([
  "swarm",
  "interceptor",
  "retaliatorMiningFreighter",
  "frigate",
  "frigateTwin",
  "capitalManta",
  "archie",
] as const)(
  "keeps the %s hull as drawn outside its berth while it steers past an authored asteroid",
  (key) => {
    const { closest, x } = passRock(key);
    expect(x).toBeGreaterThan(500);
    expect(closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.clearance);
  },
);

it("keeps Cartwheel's Outrigger capital outside its berth at its galaxy's engine level", () => {
  const { closest, x } = passRock(
    "capitalOutrigger",
    enemyEnginePhysics(ROUTE_POSITION[2], enemyCatalog.capital.physics),
  );
  expect(x).toBeGreaterThan(500);
  expect(closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.clearance);
});

it("falls back to the passage berth for a slow, wide hull that commits to its detour", () => {
  // At 50 units a second the Outrigger's detour request turns toward the rock as it passes; no
  // course then keeps the preferred berth, and it keeps the passage berth (Obstacle clearance in
  // the ships rules).
  const { closest, x } = passRock("capitalOutrigger", {
    ...enemyCatalog.capital.physics,
    maxSpeed: 50,
  });
  expect(x).toBeGreaterThan(500);
  expect(closest).toBeLessThan(ENEMY_AVOIDANCE.clearance);
  expect(closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.passageClearance);
});

it("keeps navigation absent when no obstacle reaches the canonical prediction range", () => {
  const definition = enemyCatalog.frigate;
  const enemy = createEnemy(
    definition,
    { archetype: "frigate", id: "empty-navigation", packId: null, phase: 0 },
    { x: 0, y: 0 },
  );
  expect(
    worldNavigationQuery({ drawnOf: scenerySilhouette, frameOf: () => 0 }, [], definition, 1, {
      ...enemy,
      radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
    }),
  ).toBeUndefined();
});

it("bounds tiny-step prediction while checking the exact first runtime pose", () => {
  const definition = enemyCatalog.frigate;
  const state = createEnemy(
    definition,
    { archetype: "frigate", id: "tiny-step", packId: null, phase: 0.4 },
    { x: 0, y: 0 },
  );
  state.facing = { x: 1, y: 0 };
  state.velocity = { x: 30, y: 0 };
  const dt = 0.000001;
  const poses: { facing: { x: number; y: number }; position: { x: number; y: number } }[] = [];
  const query = {
    clear(pose: (typeof poses)[number]) {
      poses.push(pose);
      return true;
    },
    escape() {
      return null;
    },
    obstacleSpeed: 0,
  };
  const request = avoidObstacles(
    definition.physics,
    query,
    dt,
    definition.physics.maxSpeed,
    state,
    { x: 1, y: 0 },
  );
  const motion = stepShipMotion(
    definition.physics,
    dt,
    { maxSpeed: definition.physics.maxSpeed, restHeading: state.facing },
    { direction: { x: 1, y: 0 }, speed: definition.physics.maxSpeed },
    { heading: state.heading, velocity: state.velocity },
  );
  const first = poses.find((pose) => pose.position.x !== 0)!;
  expect(first.position).toEqual({ x: motion.velocity.x * dt, y: motion.velocity.y * dt });
  expect(first.facing).toEqual(
    turnToward(dt, SHARED_SHIP_PHYSICS.hullTurnSeconds, motion.velocity, state.facing),
  );
  expect(request).toEqual({ x: 1, y: 0 });
  expect(poses.length).toBeLessThan(500);
  let blockedQueries = 0;
  expect(
    avoidObstacles(
      definition.physics,
      {
        clear(pose) {
          blockedQueries++;
          return pose.position.x <= 0;
        },
        escape() {
          return null;
        },
        obstacleSpeed: 0,
      },
      dt,
      definition.physics.maxSpeed,
      state,
      { x: 1, y: 0 },
    ),
    // With no clear course the ship reverses instead of stopping.
  ).toEqual({ x: -1, y: 0 });
  expect(blockedQueries).toBeLessThan(100);
});

interface Pass {
  readonly closest: number;
  readonly hit: boolean;
  readonly swerved: boolean;
  readonly track: readonly { readonly x: number; readonly y: number }[];
}

/**
 * A frigate flies east from (-800, 0) for 16 s while a large moving rock travels at its velocity.
 * Without prediction the query sees the rock as stationary wherever it is each step.
 */
function passMovingRock(
  prediction: boolean,
  speed: number,
  rock: { readonly velocity: { x: number; y: number }; readonly x: number; readonly y: number },
): Pass {
  const shape = [...ASTEROID_SHAPES.values()].find((s) => s.size === "large")!;
  const definition = enemyCatalog.frigate;
  const radius = CONTENT.tuning.flight.shipRadius * definition.sizeRatio;
  let state = createEnemy(
    definition,
    { archetype: "frigate", id: "moving-rock-pass", packId: null, phase: 0.4 },
    { x: -800, y: 0 },
  );
  state = {
    ...state,
    facing: { x: 1, y: 0 },
    heading: { x: 1, y: 0 },
    velocity: { x: speed, y: 0 },
  };
  const dt = 1 / 60;
  let closest = Infinity;
  let hit = false;
  let swerved = false;
  const track = [];
  for (let step = 0; step < 960; step++) {
    const time = step * dt;
    const at = { x: rock.x + rock.velocity.x * time, y: rock.y + rock.velocity.y * time };
    const object: SpaceObject = {
      asteroid: shape.id,
      hp: 10,
      id: "moving:pass",
      kind: "debris",
      radius: shape.radius,
      ...at,
      ...(prediction ? { velocity: rock.velocity } : {}),
    };
    const query = worldNavigationQuery(
      { drawnOf: scenerySilhouette, frameOf: () => 0 },
      [object],
      definition,
      1,
      { ...state, radius },
    );
    const direct = direction({ x: 4000 - state.position.x, y: -state.position.y });
    const request = query
      ? avoidObstacles(definition.physics, query, dt, speed, state, direct)
      : direct;
    swerved ||= Math.abs(request.x - direct.x) > 1e-9 || Math.abs(request.y - direct.y) > 1e-9;
    const motion = stepShipMotion(
      definition.physics,
      dt,
      { maxSpeed: definition.physics.maxSpeed, restHeading: state.facing },
      { direction: request, speed: speed * Math.hypot(request.x, request.y) },
      { heading: state.heading, velocity: state.velocity },
    );
    state = {
      ...state,
      facing: turnToward(dt, SHARED_SHIP_PHYSICS.hullTurnSeconds, motion.velocity, state.facing),
      heading: motion.heading,
      position: {
        x: state.position.x + motion.velocity.x * dt,
        y: state.position.y + motion.velocity.y * dt,
      },
      velocity: motion.velocity,
    };
    const moved = { ...object, x: at.x + rock.velocity.x * dt, y: at.y + rock.velocity.y * dt };
    hit ||= worldSceneryBodyContact({}, moved, state.position, enemyHull(state)!, 0) !== null;
    closest = Math.min(closest, actualGap(enemyHull(state, 1)!, moved, state.position));
    track.push(state.position);
  }
  return { closest, hit, swerved, track };
}

it("clears a rock crossing its path only when it predicts the rock's motion", () => {
  const speed = enemyCatalog.frigate.physics.maxSpeed;
  // Timed to reach the frigate's line as the frigate reaches x = 0.
  const rock = { velocity: { x: 0, y: 60 }, x: 0, y: -480 };
  const stationary = passMovingRock(false, speed, rock);
  const predicted = passMovingRock(true, speed, rock);
  expect(stationary.hit).toBe(true);
  expect(predicted.hit).toBe(false);
  expect(predicted.closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.passageClearance);
  expect(predicted.track.at(-1)!.x).toBeGreaterThan(500);
});

it("clears a rock flying head-on down its path", () => {
  const speed = enemyCatalog.frigate.physics.maxSpeed;
  const rock = { velocity: { x: -70, y: 0 }, x: 600, y: 0 };
  const stationary = passMovingRock(false, speed, rock);
  const predicted = passMovingRock(true, speed, rock);
  expect(stationary.closest).toBeLessThan(ENEMY_AVOIDANCE.passageClearance);
  expect(predicted.hit).toBe(false);
  expect(predicted.closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.passageClearance);
  expect(predicted.track.at(-1)!.x).toBeGreaterThan(500);
});

it.each([
  ["leaving its path", { velocity: { x: 0, y: 80 }, x: -450, y: 0 }],
  ["receding ahead of it", { velocity: { x: 60, y: 0 }, x: -450, y: 0 }],
])("holds course past a rock %s, where a stationary reading swerves", (_, rock) => {
  const speed = enemyCatalog.frigate.physics.maxSpeed * 0.5;
  const stationary = passMovingRock(false, speed, rock);
  const predicted = passMovingRock(true, speed, rock);
  expect(stationary.swerved).toBe(true);
  expect(predicted.swerved).toBe(false);
  expect(predicted.hit).toBe(false);
});

it("predicts the same detour for the same state", () => {
  const speed = enemyCatalog.frigate.physics.maxSpeed;
  const rock = { velocity: { x: 0, y: 60 }, x: 0, y: -480 };
  const first = passMovingRock(true, speed, rock);
  expect(passMovingRock(true, speed, JSON.parse(JSON.stringify(rock)) as typeof rock)).toEqual(
    first,
  );
  expect(first.swerved).toBe(true);
});

it("keeps a detour on the side it took until the hold lapses", () => {
  const definition = enemyCatalog.fighter;
  // An instant response flies each course straight from the start, so only its direction counts.
  const physics = { ...definition.physics, accelerationSeconds: 0.001, turnSeconds: 0.001 };
  // Everything within 15 degrees of straight ahead is blocked; 30 degrees to either side is clear.
  const ahead = {
    clear: ({ position }: { position: { x: number; y: number } }) =>
      Math.hypot(position.x, position.y) < 1 ||
      Math.abs(Math.atan2(position.y, position.x)) > Math.PI / 12,
    escape: () => null,
    obstacleSpeed: 0,
  };
  const state = {
    ...createEnemy(
      definition,
      { archetype: "fighter", id: "held-detour", packId: null, phase: 0.4 },
      { x: 0, y: 0 },
    ),
    age: 5,
    facing: { x: 1, y: 0 },
  };
  const steer = (avoidSide?: { at: number; side: -1 | 1 }) =>
    steerAroundObstacles(
      physics,
      ahead,
      1 / 60,
      definition.physics.maxSpeed,
      avoidSide ? { ...state, avoidSide } : state,
      { x: 1, y: 0 },
    );
  const thirty = Math.PI / 6;
  // Phase 0.4 seeds the positive side.
  const seeded = steer();
  expect(seeded.side).toBe(1);
  expect(seeded.request.x).toBeCloseTo(Math.cos(thirty), 12);
  expect(seeded.request.y).toBeCloseTo(Math.sin(thirty), 12);
  const held = steer({ at: state.age - ENEMY_AVOIDANCE.sideHoldSeconds, side: -1 });
  expect(held.side).toBe(-1);
  expect(held.request.x).toBeCloseTo(Math.cos(thirty), 12);
  expect(held.request.y).toBeCloseTo(-Math.sin(thirty), 12);
  const lapsed = steer({ at: state.age - ENEMY_AVOIDANCE.sideHoldSeconds - 0.1, side: -1 });
  expect(lapsed.side).toBe(1);
  // A clear course straight ahead needs no detour and takes no side.
  expect(
    steerAroundObstacles(
      physics,
      { clear: () => true, escape: () => null, obstacleSpeed: 0 },
      1 / 60,
      definition.physics.maxSpeed,
      state,
      { x: 1, y: 0 },
    ),
  ).toEqual({ blocked: false, request: { x: 1, y: 0 } });
});
