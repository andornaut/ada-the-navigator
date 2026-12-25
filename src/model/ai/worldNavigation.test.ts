import { expect, it } from "vitest";

import { enemyCatalog } from "../../data/enemyCatalog.ts";
import { ENEMY_AVOIDANCE } from "../../data/enemyNavigation.ts";
import { ASTEROID_SHAPES, scenerySilhouette } from "../asteroids.ts";
import { outlinesContact } from "../convex.ts";
import { enemyHull } from "../enemyBody.ts";
import type { SpaceObject } from "../types.ts";
import { worldPoint } from "../world/index.ts";
import { createEnemy } from "./enemyAi.ts";
import { navigationLookAhead } from "./prediction.ts";
import { worldNavigationQuery } from "./worldNavigation/index.ts";

const definition = enemyCatalog.frigate;
const large = [...ASTEROID_SHAPES.values()].find((entry) => entry.size === "large")!;
const context = { drawnOf: scenerySilhouette };

function rockAt(x: number, y: number, patch: Partial<SpaceObject> = {}): SpaceObject {
  return {
    asteroid: large.id,
    hp: 10,
    id: "rock",
    kind: "rock",
    radius: large.radius,
    x,
    y,
    ...patch,
  };
}

function frigateAt(x: number, y: number) {
  const identity = { archetype: "frigate", id: "guard", packId: null, phase: 0.4 } as const;
  return { ...createEnemy(definition, identity, { x, y }), radius: 40 };
}

it("finds a gap only where no frame, heading or seam image of the drawn outlines meet", () => {
  const world = { ...context, worldSide: 2000 };
  const enemy = frigateAt(980, 0);
  let apart = 0;
  let met = 0;
  for (const shape of ASTEROID_SHAPES.values()) {
    const rock = rockAt(990, 0, { asteroid: shape.id, radius: shape.radius });
    const query = worldNavigationQuery(world, [rock], definition, 1, enemy)!;
    scenerySilhouette(rock)!.frames.forEach((outline, frame) => {
      for (let step = 0; step < 24; step++) {
        const angle = (step * Math.PI) / 12;
        const distance = (shape.radius + 40) * (0.6 + (step % 5) * 0.4);
        const position = {
          x: 990 + Math.cos(angle) * distance,
          y: Math.sin(angle) * distance,
        };
        const turned = angle * 3 + frame;
        const facing = { x: Math.cos(turned), y: Math.sin(turned) };
        const image = worldPoint(world, position, rock);
        const body = enemyHull({ ...enemy, facing }, 1)!;
        if (query({ position, time: 0 }).gap > 0) {
          apart++;
          expect(outlinesContact(outline, image, body, position)).toBeNull();
        } else {
          met++;
        }
      }
    });
  }
  expect(apart).toBeGreaterThan(100);
  expect(met).toBeGreaterThan(100);
});

it("measures the gap to the nearest rock and points away from it", () => {
  const near = rockAt(300, 0);
  const alone = worldNavigationQuery(context, [near], definition, 1, frigateAt(0, 0))!;
  const both = worldNavigationQuery(
    context,
    [near, rockAt(0, 500, { id: "farther" })],
    definition,
    1,
    frigateAt(0, 0),
  )!;
  const pose = { position: { x: 0, y: 0 }, time: 0 };
  expect(both(pose)).toEqual(alone(pose));
  expect(both(pose).away.x).toBeCloseTo(-1, 9);
  // Moving 25 closer narrows the gap by 25.
  expect(alone({ position: { x: 25, y: 0 }, time: 0 }).gap).toBeCloseTo(alone(pose).gap - 25, 9);
});

it("meets a moving rock where its velocity puts it at each pose's time", () => {
  const velocity = { x: -60, y: 45 };
  const enemy = frigateAt(0, 0);
  const moving = worldNavigationQuery(
    context,
    [rockAt(300, -100, { kind: "debris", velocity })],
    definition,
    1,
    enemy,
  )!;
  for (const time of [0, 0.5, 2]) {
    const placed = rockAt(300 + velocity.x * time, -100 + velocity.y * time);
    const still = worldNavigationQuery(context, [placed], definition, 1, enemy)!;
    const position = { x: 50, y: 90 };
    expect(moving({ position, time }).gap).toBeCloseTo(still({ position, time: 0 }).gap, 9);
  }
});

it("asks nothing unless a rock comes within reach over the look-ahead", () => {
  const lookAhead = navigationLookAhead(definition);
  const far = definition.physics.maxSpeed * lookAhead + ENEMY_AVOIDANCE.rockBuffer + 1000;
  const query = (object: SpaceObject) =>
    worldNavigationQuery(context, [object], definition, 1, frigateAt(0, 0));
  const closing = -1200 / lookAhead;
  expect(query(rockAt(far, 0, { kind: "debris", velocity: { x: closing, y: 0 } }))).toBeDefined();
  expect(query(rockAt(far, 0))).toBeUndefined();
  expect(query(rockAt(300, 0, { hp: 0 }))).toBeUndefined();
});

it("leaves out the rock a miner traces", () => {
  const traced = rockAt(200, 0, { id: "traced" });
  const query = (...rocks: SpaceObject[]) =>
    worldNavigationQuery({ ...context, tracedId: "traced" }, rocks, definition, 1, frigateAt(0, 0));
  expect(query(traced)).toBeUndefined();
  const other = rockAt(0, 300, { id: "other" });
  const pose = { position: { x: 0, y: 0 }, time: 0 };
  expect(query(traced, other)!(pose)).toEqual(query(other)!(pose));
});
