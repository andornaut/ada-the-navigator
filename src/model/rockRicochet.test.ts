import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONTACT_VIEW_MARGIN, DRAW_MARGIN, WIDEST_VIEW } from "../data/screen.ts";
import type { RockRicochet, Vec } from "../data/types.ts";
import {
  ASTEROID_SHAPES,
  type AsteroidShape,
  scenerySilhouette,
  silhouetteArea,
} from "./asteroids.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import {
  MOVING_ROCK_PREFIX,
  type RicochetContext,
  ricochetRocks,
  rockMass,
  rocksContact,
} from "./rockRicochet.ts";
import type { FlightInput, FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { onScreen } from "./viewport.ts";
import { worldDelta, wrapCoordinate } from "./world/index.ts";

const RULES = CONTENT.tuning.flight.rockRicochet;
const context: RicochetContext = {
  drawnOf: scenerySilhouette,
  frameOf: () => 0,
  player: { x: 0, y: 0 },
  world: {},
};
const shapes = [...ASTEROID_SHAPES.values()].sort(
  (a, b) => silhouetteArea(a.silhouette) - silhouetteArea(b.silhouette),
);
const smallest = shapes[0]!;
const largest = shapes.at(-1)!;

function rock(id: string, shape: AsteroidShape, at: Vec, velocity?: Vec): SpaceObject {
  return {
    asteroid: shape.id,
    hp: 5,
    id,
    kind: velocity ? "debris" : "rock",
    radius: shape.radius,
    ...at,
    ...(velocity ? { velocity } : {}),
  };
}

function mover(id: string, shape: AsteroidShape, at: Vec, velocity: Vec): SpaceObject {
  return rock(`${MOVING_ROCK_PREFIX}${id}`, shape, at, velocity);
}

/** Places `a` on the x axis just inside touching `b`, which sits at `b`'s position. */
function touching(a: SpaceObject, b: SpaceObject, overlap = 0.5): void {
  let inside = 0;
  let outside = 4 * (a.radius + b.radius) + 400;
  for (let i = 0; i < 60; i++) {
    const middle = (inside + outside) / 2;
    a.x = b.x + middle;
    a.y = b.y;
    if (rocksContact(context, a, b)) {
      inside = middle;
    } else {
      outside = middle;
    }
  }
  a.x = b.x + inside - overlap;
}

function speed(object: SpaceObject): number {
  return Math.hypot(object.velocity?.x ?? 0, object.velocity?.y ?? 0);
}

function overlapping(objects: readonly SpaceObject[]): [string, string][] {
  const pairs: [string, string][] = [];
  for (const a of objects) {
    for (const b of objects) {
      if (a.id < b.id && rocksContact(context, a, b)) {
        pairs.push([a.id, b.id]);
      }
    }
  }
  return pairs;
}

describe("rock ricochet", () => {
  it("weighs each rock by its drawn outline's area", () => {
    const square = {
      frames: [
        [
          [
            { x: 0, y: 0 },
            { x: 4, y: 0 },
            { x: 4, y: 3 },
            { x: 0, y: 3 },
          ],
        ],
      ],
      reach: 5,
    };
    expect(silhouetteArea(square)).toBe(12);
    const small = rock("small", smallest, { x: 0, y: 0 });
    expect(rockMass(small)).toBe(silhouetteArea(smallest.silhouette));
    expect(rockMass(rock("large", largest, { x: 0, y: 0 }))).toBeGreaterThan(rockMass(small));
  });

  it("deflects a mover off a static rock, which then drifts", () => {
    const still = rock("still", smallest, { x: 0, y: 0 });
    const moving = mover("a", smallest, { x: 0, y: 0 }, { x: -40, y: 0 });
    touching(moving, still);
    const normal = rocksContact(context, moving, still)!.normal;
    const closing = -40 * normal.x;
    ricochetRocks(context, RULES, [still, moving]);
    const separating =
      (moving.velocity!.x - still.velocity!.x) * normal.x +
      (moving.velocity!.y - still.velocity!.y) * normal.y;
    expect(separating).toBeCloseTo(-closing * 0.4);
    expect(still.settle).toBe(4);
    expect(still.kind).toBe("rock");
    expect(moving.settle).toBeUndefined();
    expect(overlapping([still, moving])).toEqual([]);
  });

  it("bounces two movers off each other", () => {
    const left = mover("left", smallest, { x: 0, y: 0 }, { x: 30, y: 0 });
    const right = mover("right", smallest, { x: 0, y: 0 }, { x: -30, y: 0 });
    touching(right, left);
    ricochetRocks(context, RULES, [left, right]);
    expect(left.velocity!.x).toBeLessThan(30);
    expect(right.velocity!.x).toBeGreaterThan(-30);
    expect(left.settle).toBeUndefined();
    expect(right.settle).toBeUndefined();
    expect(overlapping([left, right])).toEqual([]);
  });

  it("deflects the smaller rock more, by the ratio of their areas", () => {
    const loose: RockRicochet = { ...RULES, maxSpeed: 1000 };
    const big = mover("big", largest, { x: 0, y: 0 }, { x: 0, y: 0 });
    const small = mover("small", smallest, { x: 0, y: 0 }, { x: -50, y: 0 });
    touching(small, big);
    ricochetRocks(context, loose, [big, small]);
    const bigChange = Math.hypot(big.velocity!.x, big.velocity!.y);
    const smallChange = Math.hypot(small.velocity!.x + 50, small.velocity!.y);
    expect(smallChange).toBeGreaterThan(bigChange);
    expect(smallChange / bigChange).toBeCloseTo(rockMass(big) / rockMass(small));
  });

  it("caps outgoing small and Huge rocks independently after one ricochet", () => {
    const big = mover("big", largest, { x: 0, y: 0 }, { x: RULES.maxSpeed, y: 0 });
    const small = mover("small", smallest, { x: 0, y: 0 }, { x: -RULES.maxSpeed, y: 0 });
    touching(small, big);
    const uncapped = [structuredClone(big), structuredClone(small)];
    ricochetRocks(context, { ...RULES, maxSpeed: 1000 }, uncapped);
    expect(Math.max(...uncapped.map(speed))).toBeGreaterThan(RULES.maxSpeed);
    ricochetRocks(context, RULES, [big, small]);
    // Each size's cap is the top of its launch range: Huge 60, Small 150.
    expect(speed(big)).toBeCloseTo(60);
    expect(speed(small)).toBeCloseTo(150);
    expect(RULES.maxSpeed).toBe(150);
  });

  it("lets a clustered mover leave the cluster's shared velocity", () => {
    const shared = { x: -40, y: 0 };
    const still = rock("still", smallest, { x: 0, y: 0 });
    const front = mover("front", smallest, { x: 0, y: 0 }, { ...shared });
    const back = mover("back", smallest, { x: 0, y: 300 }, { ...shared });
    touching(front, still);
    ricochetRocks(context, RULES, [still, front, back]);
    expect(front.velocity).not.toEqual(shared);
    expect(back.velocity).toEqual(shared);
  });

  it("is deterministic and independent of the rocks' order", () => {
    const scene = () => {
      const still = rock("still", largest, { x: 0, y: 0 });
      const a = mover("a", smallest, { x: 0, y: 0 }, { x: -40, y: 10 });
      const b = mover("b", smallest, { x: 0, y: 0 }, { x: 20, y: -30 });
      touching(a, still);
      b.x = a.x + 1;
      b.y = a.y + 2;
      return [still, a, b];
    };
    const first = scene();
    const second = scene();
    const reversed = scene().reverse();
    ricochetRocks(context, RULES, first);
    ricochetRocks(context, RULES, second);
    ricochetRocks(context, RULES, reversed);
    expect(second).toEqual(first);
    expect([...reversed].reverse()).toEqual(first);
  });

  it("leaves no rock overlapping another after a ricochet into a cluster", () => {
    const rocks = [rock("a", smallest, { x: 0, y: 0 })];
    const second = rock("b", smallest, { x: 0, y: 0 });
    touching(second, rocks[0]!, -1);
    rocks.push(second);
    const third = rock("c", smallest, { x: 0, y: 0 });
    touching(third, second, -1);
    rocks.push(third);
    const incoming = mover("m", largest, { x: 0, y: 0 }, { x: -60, y: 0 });
    touching(incoming, third, 3);
    rocks.push(incoming);
    expect(overlapping(rocks)).not.toEqual([]);
    ricochetRocks(context, RULES, rocks);
    expect(overlapping(rocks)).toEqual([]);
  });

  it.each([0, 4096])("resolves the same contact across the seam with a %i-unit alias", (alias) => {
    const still = rock("still", smallest, { x: 0, y: 0 });
    const moving = mover("a", smallest, { x: 0, y: 0 }, { x: -40, y: 0 });
    touching(moving, still);
    const near = [still, moving];
    const world = { worldSide: 4096 };
    const origin = { x: world.worldSide / 2 - 10, y: 0 };
    const seam = structuredClone(near);
    for (const object of seam) {
      object.x = wrapCoordinate(world.worldSide, object.x + origin.x);
    }
    expect(seam[0]!.x).toBeGreaterThan(0);
    expect(seam[1]!.x).toBeLessThan(0);
    seam[1]!.x += alias;
    ricochetRocks(context, RULES, near);
    ricochetRocks({ ...context, player: origin, world }, RULES, seam);
    for (const [index, object] of seam.entries()) {
      const local = worldDelta(world, origin, object);
      expect(local.x).toBeCloseTo(near[index]!.x, 9);
      expect(local.y).toBeCloseTo(near[index]!.y, 9);
      expect(object.velocity!.x).toBeCloseTo(near[index]!.velocity!.x, 9);
      expect(object.velocity!.y).toBeCloseTo(near[index]!.velocity!.y, 9);
      expect(object.settle).toBe(near[index]!.settle);
    }
  });

  it("bounces a pair only while one of its rocks is within the margin of the widest view", () => {
    // Straight down the screen: a world offset of (d, d) draws d px lower.
    const edge = WIDEST_VIEW.height / 2 + CONTACT_VIEW_MARGIN;
    const reach = (shape: AsteroidShape) => shape.silhouette.reach;
    const meet = (y: number) => {
      const still = rock("still", largest, { x: y, y });
      const moving = mover("a", smallest, { x: y, y }, { x: -40, y: 0 });
      touching(moving, still);
      ricochetRocks(context, RULES, [still, moving]);
      return moving.velocity!.x !== -40;
    };
    expect(meet(edge + reach(largest) - 1)).toBe(true);
    expect(meet(edge + 3 * reach(largest))).toBe(false);
  });

  it("parts rocks that overlap as one comes near the view before either is drawn", () => {
    const drawn = (player: Vec, object: SpaceObject) =>
      onScreen(WIDEST_VIEW, player, {
        radius: ASTEROID_SHAPES.get(object.asteroid!)!.silhouette.reach + DRAW_MARGIN,
        x: object.x,
        y: object.y,
      });
    let visible = 0;
    let hidden = 0;
    for (const a of shapes) {
      for (const b of shapes) {
        for (const [x, y] of [
          [1, 1],
          [-1, 1],
          [1, 0],
          [0, -1],
        ] as const) {
          const pair = [rock("a", a, { x: 12, y: 5 }), rock("b", b, { x: 0, y: 0 })];
          // Ada comes from out of range until both rocks are drawn.
          for (let away = 1200; away >= 0; away -= 5) {
            const player = { x: x * away, y: y * away };
            const before = structuredClone(pair);
            ricochetRocks({ ...context, player }, RULES, pair);
            for (const [index, object] of pair.entries()) {
              const was = before[index]!;
              const step = Math.hypot(object.x - was.x, object.y - was.y);
              if (drawn(player, was) || drawn(player, object)) {
                visible = Math.max(visible, step);
              } else {
                hidden = Math.max(hidden, step);
              }
            }
          }
          expect(overlapping(pair)).toEqual([]);
        }
      }
    }
    expect(hidden).toBeGreaterThan(100);
    expect(visible).toBe(0);
  });

  it("parts a rock from one overlapping its far side before the nearer one is drawn", () => {
    const { reach } = largest.silhouette;
    for (const shape of shapes) {
      for (let turn = 0; turn < 8; turn++) {
        const angle = (turn * Math.PI) / 4;
        const [x, y] = [Math.cos(angle), Math.sin(angle)];
        const near = rock("near", largest, { x: 0, y: 0 });
        const far = rock("far", shape, { x: 0, y: 0 });
        // Slide the far rock away from Ada to the last place where the two still overlap.
        for (let gap = 0; overlapping([near, far]).length; gap++) {
          far.x = -x * gap;
          far.y = -y * gap;
        }
        far.x += x * 2;
        far.y += y * 2;
        expect(overlapping([near, far])).not.toEqual([]);
        for (let away = 1500; away >= 0; away -= 5) {
          const player = { x: x * away, y: y * away };
          ricochetRocks({ ...context, player }, RULES, [near, far]);
          if (onScreen(WIDEST_VIEW, player, { ...near, radius: reach + DRAW_MARGIN })) {
            break;
          }
        }
        expect(overlapping([near, far])).toEqual([]);
      }
    }
  });

  it("ignores rocks outside the moving rocks' neighbourhood", () => {
    const far = rock("far", smallest, { x: 5000, y: 5000 });
    const moving = mover("a", smallest, { x: 0, y: 0 }, { x: -40, y: 0 });
    ricochetRocks(context, RULES, [far, moving]);
    expect(far.velocity).toBeUndefined();
    expect(moving.velocity).toEqual({ x: -40, y: 0 });
  });
});

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const progress: GalaxyProgress = {
  charted: [],
  deposited: 0,
  destroyedEnemies: 0,
  discoveries: 0,
  donated: {},
  explored: "",
  greetings: {},
  holodisk: false,
  introduced: false,
  known: [],
  opened: false,
  questComplete: false,
  questItem: null,
  resolved: false,
  revealed: [],
  stage: 0,
  stations: [],
};

function empty(): FlightState {
  const flight = createFlight(CONTENT, 1, 173, progress);
  flight.objects = [];
  return flight;
}

describe("rock ricochet in flight", () => {
  it("settles a struck static rock to rest within its settle time, where it stays", () => {
    const flight = empty();
    const still = rock("still", smallest, { x: 600, y: 0 });
    const moving = mover("a", smallest, { x: 0, y: 0 }, { x: -40, y: 0 });
    touching(moving, still, 0);
    flight.objects.push(still, moving);
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(still.settle).toBeGreaterThan(0);
    expect(speed(still)).toBeGreaterThan(0);
    // The mover leaves at its new constant velocity.
    const after = { ...moving.velocity! };
    for (let t = 0; t < RULES.settleSeconds; t += 0.1) {
      stepFlight(CONTENT, 0.1, idle, flight);
    }
    expect(moving.velocity).toEqual(after);
    expect(still.velocity).toBeUndefined();
    expect(still.settle).toBeUndefined();
    const rest = { x: still.x, y: still.y };
    // The mover's spin can bring its outline back into contact, so it leaves the field first.
    flight.objects = [still];
    stepFlight(CONTENT, 1, idle, flight);
    expect({ x: still.x, y: still.y }).toEqual(rest);
  });

  it("keeps struck static and moving rocks moving across an arrival point", () => {
    const flight = empty();
    flight.player = { x: 0, y: 900 };
    const drifting: SpaceObject = {
      ...rock("drifting", smallest, { x: CONTENT.tuning.exclusionRadius + 60, y: 0 }),
      settle: RULES.settleSeconds,
      velocity: { x: -80, y: 0 },
    };
    const mover: SpaceObject = {
      ...rock(`${MOVING_ROCK_PREFIX}m`, smallest, { x: 0, y: CONTENT.tuning.exclusionRadius + 60 }),
      kind: "debris",
      velocity: { x: 0, y: -80 },
    };
    // The region's own rocks generate on the first step; only these two remain.
    stepFlight(CONTENT, 0.001, idle, flight);
    flight.objects = [drifting, mover];
    // The flight starts at the origin, an arrival point.
    for (let t = 0; t < 4; t += 0.1) {
      stepFlight(CONTENT, 0.1, idle, flight);
    }
    expect(flight.objects).toContain(drifting);
    expect(flight.objects).toContain(mover);
    expect(drifting.hp).toBeGreaterThan(0);
    expect(mover.hp).toBeGreaterThan(0);
    expect(mover.y).toBeCloseTo(CONTENT.tuning.exclusionRadius + 60 - 320, 6);
    expect(drifting.x).toBeLessThan(CONTENT.tuning.exclusionRadius + 60 - 80);
  });
});
