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
import { createEnemy, type EnemyState } from "./enemyAi.ts";
import type { NavigationQuery } from "./navigationQuery.ts";
import { steerAroundObstacles } from "./obstacleNavigation.ts";
import { navigationHorizon } from "./prediction.ts";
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
        { drawnOf: scenerySilhouette },
        [rock],
        definition,
        position,
        { ...state, radius },
      );
      const direct = direction({ x: 800 - state.position.x, y: -state.position.y });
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
      state = {
        ...state,
        age: state.age + dt,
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

it.each(NAVIGATING_HULLS)("keeps its buffer from an asteroid it steers past: %s", (key) => {
  const { closest, x } = passRock(key);
  expect(x).toBeGreaterThan(500);
  expect(closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.rockBuffer);
});

it("keeps Cartwheel's Outrigger capital off an asteroid at its galaxy's engine level", () => {
  const { closest, x } = passRock(
    "capitalOutrigger",
    enemyEnginePhysics(ROUTE_POSITION[2], "capital"),
  );
  expect(x).toBeGreaterThan(500);
  expect(closest).toBeGreaterThanOrEqual(ENEMY_AVOIDANCE.rockBuffer);
});

it("keeps navigation absent when no obstacle reaches the canonical prediction range", () => {
  const definition = enemyCatalog.frigate;
  const enemy = createEnemy(
    definition,
    { archetype: "frigate", id: "empty-navigation", packId: null, phase: 0 },
    { x: 0, y: 0 },
  );
  expect(
    worldNavigationQuery({ drawnOf: scenerySilhouette }, [], definition, 1, {
      ...enemy,
      radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
    }),
  ).toBeUndefined();
});

/** A fighter at the origin that answers at once, so only each course's direction counts. */
const { fighter } = enemyCatalog;
const nimble = {
  ...fighter.physics,
  accelerationSeconds: 0.001,
  brakingSeconds: 2,
  turnSeconds: 0.001,
};
const ship = {
  ...createEnemy(
    fighter,
    { archetype: "fighter", id: "nimble", packId: null, phase: 0.4 },
    { x: 0, y: 0 },
  ),
  age: 5,
  facing: { x: 1, y: 0 },
};
const east = { x: 1, y: 0 };
const { rockBuffer } = ENEMY_AVOIDANCE;

/** A query for circles, each its centre and radius. */
const circles =
  (...rocks: readonly { x: number; y: number; reach: number }[]): NavigationQuery =>
  ({ position }) => {
    const gaps = rocks.map(({ reach, x, y }) => {
      const distance = Math.hypot(position.x - x, position.y - y);
      const away = { x: (position.x - x) / distance, y: (position.y - y) / distance };
      return { away, gap: distance - reach };
    });
    return gaps.reduce((nearest, next) => (next.gap < nearest.gap ? next : nearest));
  };

const steer = (query: NavigationQuery, state: EnemyState = ship, chasing = false) =>
  steerAroundObstacles(nimble, query, 1 / 60, nimble.maxSpeed, state, east, chasing);

/** How far a course reaches over the prediction. */
const flight = nimble.maxSpeed * navigationHorizon(nimble);

it("keeps its course past a rock that leaves the buffer free", () => {
  const reach = 40;
  const rock = { reach, x: flight / 2, y: reach + rockBuffer + 1 };
  expect(steer(circles(rock))).toEqual({ blocked: false, request: east });
  expect(steer(circles({ ...rock, y: rock.y - 2 })).turn).toBeDefined();
});

it("takes the course with the widest gap where none keeps the buffer", () => {
  // Rocks on every course but one, which passes between two with half the buffer to spare.
  const at = (degrees: number, reach: number) => ({
    reach,
    x: Math.cos((degrees * Math.PI) / 180) * flight * 0.8,
    y: Math.sin((degrees * Math.PI) / 180) * flight * 0.8,
  });
  const between = flight * 0.8 * Math.sin(Math.PI / 12);
  const passage = [at(15, between - rockBuffer / 2), at(45, between - rockBuffer / 2)];
  const walls = [at(-90, 60), at(-60, 60), at(-30, 60), at(0, 60), at(60, 60), at(90, 60)];
  const { blocked, turn } = steer(circles(...passage, ...walls));
  expect(blocked).toBe(false);
  expect(turn).toBeCloseTo(Math.PI / 6, 9);
});

it("flies straight away from the nearest rock out of a pocket", () => {
  const reach = 300;
  const gap = rockBuffer / 4;
  const sides = [-1, 1].map((side) => ({ reach, x: 0, y: side * (reach + 2 * gap) }));
  const { blocked, request, turn } = steer(circles({ reach, x: reach + gap, y: 0 }, ...sides));
  expect(blocked).toBe(false);
  expect(request.x).toBeCloseTo(-1, 9);
  expect(Math.abs(turn!)).toBeCloseTo(Math.PI, 9);
});

it("regains the buffer along a course that never touches the rock", () => {
  const rock = { reach: 100, x: 0, y: 100 + rockBuffer / 2 };
  expect(steer(circles(rock))).toEqual({ blocked: false, request: east });
});

it("turns back from rocks on every side, or keeps its heading while it chases Ada", () => {
  const boxed: NavigationQuery = ({ position }) => ({
    away: { x: -1, y: 0 },
    gap: Math.hypot(position.x, position.y) < 1 ? rockBuffer + 1 : -1,
  });
  expect(steer(boxed)).toEqual({ blocked: true, request: { x: -1, y: 0 }, turn: Math.PI });
  expect(steer(boxed, ship, true)).toEqual({ blocked: true, request: east, turn: 0 });
});

interface Pass {
  readonly closest: number;
  readonly hit: boolean;
  readonly swerved: boolean;
  readonly track: readonly { readonly x: number; readonly y: number }[];
}

/**
 * A frigate flies east from (-800, 0) for 10 s while a large moving rock travels at its velocity.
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
  for (let step = 0; step < 600; step++) {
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
    const query = worldNavigationQuery({ drawnOf: scenerySilhouette }, [object], definition, 1, {
      ...state,
      radius,
    });
    const direct = direction({ x: 4000 - state.position.x, y: -state.position.y });
    const request = query
      ? steerAroundObstacles(definition.physics, query, dt, speed, state, direct).request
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
  expect(stationary.closest).toBeLessThan(predicted.closest);
  expect(predicted.hit).toBe(false);
  expect(predicted.closest).toBeGreaterThan(0);
  expect(predicted.track.at(-1)!.x).toBeGreaterThan(100);
});

it("clears a rock flying head-on down its path", () => {
  const speed = enemyCatalog.frigate.physics.maxSpeed;
  const rock = { velocity: { x: -70, y: 0 }, x: 600, y: 0 };
  const stationary = passMovingRock(false, speed, rock);
  const predicted = passMovingRock(true, speed, rock);
  expect(stationary.closest).toBeLessThan(predicted.closest);
  expect(predicted.hit).toBe(false);
  expect(predicted.closest).toBeGreaterThan(0);
  expect(predicted.track.at(-1)!.x).toBeGreaterThan(100);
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

it("takes its seeded side of a rock straight ahead", () => {
  const ahead = circles({ reach: 20, x: flight / 2, y: 0 });
  const opposite = { ...ship, phase: ship.phase + Math.PI };
  expect(steer(ahead).turn).toBeGreaterThan(0);
  expect(steer(ahead, opposite).turn).toBeCloseTo(-steer(ahead).turn!, 9);
});
