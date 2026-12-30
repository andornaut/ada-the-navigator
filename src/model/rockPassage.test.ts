import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { POI_ART } from "../data/poiArt.ts";
import type { Vec } from "../data/types.ts";
import { add, fromScreen } from "../lib/index.ts";
import { createEnemy } from "./ai/index.ts";
import {
  ASTEROID_SHAPES,
  type AsteroidShape,
  scenerySilhouette,
  silhouetteArea,
} from "./asteroids.ts";
import { explorationWreckId } from "./explorationWrecks.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { coveredContact, rockPassing, updateRockPassage } from "./rockPassage.ts";
import { MOVING_ROCK_PREFIX, ricochetRocks } from "./rockRicochet.ts";
import type {
  FlightInput,
  FlightState,
  GalaxyProgress,
  PassageSite,
  Shot,
  SpaceObject,
} from "./types.ts";

const GAP = 20;
const RANGE = 1e6;
const shapes = [...ASTEROID_SHAPES.values()].sort(
  (a, b) => silhouetteArea(a.silhouette) - silhouetteArea(b.silhouette),
);
const smallest = shapes[0]!;
const huge = shapes.at(-1)!;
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

function empty(): FlightState {
  const flight = createFlight(CONTENT, 1, 173, progress);
  flight.objects = [];
  flight.player = { x: 0, y: 0 };
  return flight;
}

const at = { x: 4000, y: 0 };
const frigate = (() => {
  const id = explorationWreckId("poi:1:0,0:0");
  const enemy = createEnemy(
    enemyActorDefinition(1, "frigate", id, 1),
    { archetype: "frigate", id, packId: null, phase: 0, weaponLevel: 1 },
    at,
  );
  enemy.disabled = true;
  return { ...at, enemy, hp: enemy.hp, id, kind: "enemy" as const, radius: 50 };
})();
const POINTS: Record<string, { objects: SpaceObject[]; sites: PassageSite[] }> = {
  "course start": {
    objects: [{ ...at, hp: 1, id: "needlePractice", kind: "destination", radius: 30 }],
    sites: [],
  },
  destination: {
    objects: [{ ...at, hp: 1, id: "holodisk", kind: "destination", radius: 30 }],
    sites: [],
  },
  "landmark beacon": { objects: [], sites: [{ ...at, kind: "beacon" }] },
  "landmark nebula": { objects: [], sites: [{ ...at, kind: "nebula" }] },
  "landmark wreck": { objects: [], sites: [{ ...at, kind: "wreck" }] },
  outpost: {
    objects: [{ ...at, hp: 1, id: "growers", kind: "destination", radius: 30, role: "growers" }],
    sites: [],
  },
  station: {
    objects: [{ ...at, hp: 1, id: "s", kind: "station", radius: ECONOMY.station.radius }],
    sites: [],
  },
};

describe("rocks under points of interest", () => {
  it("leaves a rock solid when it overlaps an exploration wreck", () => {
    const flight = empty();
    const over = rock("over", smallest, at);
    flight.objects = [frigate, over];
    updateRockPassage(GAP, RANGE, [{ ...at, kind: "wreck", wreck: true }], flight);
    expect(rockPassing(over)).toBe(false);
    expect(coveredContact(at, over)).toBe(false);
  });

  it.each(Object.keys(POINTS))("pass beneath a %s only while they overlap it", (kind) => {
    const { objects, sites } = POINTS[kind]!;
    const flight = empty();
    const over = rock("over", smallest, { x: at.x + 30, y: at.y + 10 });
    const clear = rock("clear", smallest, { x: at.x + 2000, y: at.y });
    flight.objects = [...objects, over, clear];
    updateRockPassage(GAP, RANGE, sites, flight);
    expect(rockPassing(over)).toBe(true);
    expect(rockPassing(clear)).toBe(false);
    over.x += 2000;
    updateRockPassage(GAP, RANGE, sites, flight);
    expect(rockPassing(over)).toBe(false);
  });

  it("takes no outline from a salvage site, whose frigate stands for it", () => {
    const flight = empty();
    const over = rock("over", smallest, { ...at });
    flight.objects = [over];
    updateRockPassage(GAP, RANGE, [{ ...at, kind: "wreck", wreck: true }], flight);
    expect(rockPassing(over)).toBe(false);
  });

  it("passes the drawn art's edge only within the placement gap", () => {
    const flight = empty();
    const station = POINTS.station!.objects[0]!;
    // Far left of the station's drawn art along the screen's x, which world (x, -x) projects to.
    const offset = (screen: number) => ({ x: at.x + screen / 2, y: at.y - screen / 2 });
    const edge = rock("edge", smallest, offset(-300));
    flight.objects = [station, edge];
    let reach = -300;
    for (; reach < 0; reach += 1) {
      Object.assign(edge, offset(reach));
      updateRockPassage(GAP, RANGE, [], flight);
      if (rockPassing(edge)) {
        break;
      }
    }
    updateRockPassage(0, RANGE, [], flight);
    expect(rockPassing(edge)).toBe(false);
  });

  it("lets Ada and her shots through a huge rock on Sunflower's station until it is clear", () => {
    const flight = empty();
    const station: SpaceObject = { ...at, hp: 1, id: "s", kind: "station", radius: 60 };
    const boulder = rock("boulder", huge, { ...at });
    flight.objects = [station, boulder];
    flight.player = { ...at };
    flight.velocity = { x: 0, y: 0 };
    const shield = flight.shield;
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(rockPassing(boulder)).toBe(true);
    expect(flight.player).toEqual(at);
    expect(flight.lastBump).toBeUndefined();
    expect(flight.shield).toBe(shield);
    flight.shots.push({
      damage: 1,
      enemy: false,
      hitIds: [],
      id: "through",
      life: 1,
      piercing: false,
      velocity: { x: 600, y: 0 },
      x: at.x - 20,
      y: at.y,
    });
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(boulder.hp).toBe(5);
    expect(flight.shots.find(({ id }) => id === "through")?.hitIds ?? []).not.toContain("boulder");
    // Clear of the station, the rock is solid again: Ada is pushed out of it.
    flight.objects = flight.objects.filter((object) => object !== station);
    flight.shots = [];
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(rockPassing(boulder)).toBe(false);
    expect(flight.player).not.toEqual(at);
  });

  it("flies a moving huge rock across Sunflower's station beneath it, and on past", () => {
    const flight = empty();
    const station: SpaceObject = { ...at, hp: 1, id: "s", kind: "station", radius: 60 };
    const mover = rock(
      `${MOVING_ROCK_PREFIX}huge`,
      huge,
      { x: at.x - 900, y: at.y },
      {
        x: 300,
        y: 0,
      },
    );
    flight.player = { x: at.x, y: at.y + 400 };
    // The region's own rocks generate on the first step; only the station and mover remain.
    stepFlight(CONTENT, 0.001, idle, flight);
    flight.objects = [station, mover];
    const states: boolean[] = [];
    for (let step = 0; step < 60; step++) {
      stepFlight(CONTENT, 0.1, idle, flight);
      expect(mover.hp, `step ${step}`).toBe(5);
      states.push(rockPassing(mover));
    }
    // Untouched by the station: 6 s at 300 world units a second.
    expect(mover.x).toBeCloseTo(at.x + 900, 6);
    // Solid before it reaches the station, beneath it while over it, and solid again past it.
    expect(states[0]).toBe(false);
    expect(states).toContain(true);
    expect(states.at(-1)).toBe(false);
    expect(flight.objects).toContain(mover);
  });

  it("ignores rock-rock contact inside the footprint either rock passes beneath", () => {
    const flight = empty();
    const station: SpaceObject = { ...at, hp: 1, id: "s", kind: "station", radius: 60 };
    const still = rock("still", smallest, { ...at });
    const moving = rock(
      `${MOVING_ROCK_PREFIX}m`,
      smallest,
      { x: at.x + 5, y: at.y },
      {
        x: -40,
        y: 0,
      },
    );
    flight.objects = [station, still, moving];
    updateRockPassage(GAP, RANGE, [], flight);
    const context = {
      drawnOf: scenerySilhouette,
      frameOf: () => 0,
      player: at,
      world: {},
    };
    ricochetRocks(context, CONTENT.tuning.flight.rockRicochet, flight.objects);
    expect(still.velocity).toBeUndefined();
    expect(moving.velocity).toEqual({ x: -40, y: 0 });
    flight.objects = [still, moving];
    updateRockPassage(GAP, RANGE, [], flight);
    ricochetRocks(context, CONTENT.tuning.flight.rockRicochet, flight.objects);
    expect(still.velocity).toBeDefined();
  });

  it.each([
    ["a debris-river rock", { river: { arc: 0, current: "current:0,0" } }],
    ["whale quest debris", { id: "whale-debris:0" }],
  ])("keeps %s solid on a station", (_, fields) => {
    const flight = empty();
    const station: SpaceObject = { ...at, hp: 1, id: "s", kind: "station", radius: 60 };
    const solid: SpaceObject = { ...rock("solid", smallest, { ...at }), ...fields };
    flight.objects = [station, solid];
    updateRockPassage(GAP, RANGE, [], flight);
    expect(rockPassing(solid)).toBe(false);
    expect(coveredContact(at, solid)).toBe(false);
  });
});

describe("a rock partly beneath a point of interest", () => {
  const outline = huge.silhouette.frames[0]!.flat();
  /** The outline's vertex farthest along screen x times `side`. */
  const extreme = (side: number) =>
    outline.reduce((best, vertex) => (vertex.x * side > best.x * side ? vertex : best));

  /**
   * Sunflower's station at `at` and a huge rock pivoted on its drawn left edge, its rightmost
   * vertex level with the art's middle: the rock's left reaches out past the footprint and its
   * right lies beneath the station's art. `screen` places a screen offset from the rock's pivot
   * in the world.
   */
  function straddling() {
    const flight = empty();
    flight.player = { x: at.x + 600, y: at.y + 600 };
    flight.velocity = { x: 0, y: 0 };
    // The region's own rocks generate on the first step; only the station and boulder remain.
    stepFlight(CONTENT, 0.001, idle, flight);
    const art = POI_ART.stations[flight.galaxy];
    const exposed = extreme(-1);
    const covered = extreme(1);
    const pivot = { x: art.left, y: (art.top + art.bottom) / 2 - covered.y };
    const station: SpaceObject = { ...at, hp: 1, id: "s", kind: "station", radius: 60 };
    const boulder = rock("boulder", huge, add(at, fromScreen(pivot)));
    flight.objects = [station, boulder];
    flight.shots = [];
    updateRockPassage(GAP, RANGE, [], flight);
    const screen = (vertex: Vec) => add(boulder, fromScreen(vertex));
    // The leftmost vertex lies well outside the footprint, the rightmost well inside the art.
    expect(huge.silhouette.frames).toHaveLength(1);
    expect(rockPassing(boulder)).toBe(true);
    expect(coveredContact(screen({ x: exposed.x + 30, y: exposed.y }), boulder)).toBe(false);
    expect(pivot.x + covered.x).toBeGreaterThan(art.left + 40);
    expect(pivot.x + covered.x).toBeLessThan(art.right - 40);
    return { boulder, covered, exposed, flight, screen };
  }

  /** Ada's shot from `from`, flying at 600 screen px a second along screen x times `side`. */
  function shot(from: Vec, side: number): Shot {
    return {
      damage: 1,
      enemy: false,
      hitIds: [],
      id: "shot",
      life: 1,
      piercing: false,
      velocity: fromScreen({ x: 600 * side, y: 0 }),
      ...from,
    };
  }

  it("damages the rock with a shot on its part outside the footprint", () => {
    const { boulder, exposed, flight, screen } = straddling();
    flight.shots.push(shot(screen({ x: exposed.x - 40, y: exposed.y }), 1));
    stepFlight(CONTENT, 0.15, idle, flight);
    expect(boulder.hp).toBe(4);
  });

  it("lets a shot through where it meets the rock inside the footprint", () => {
    const { boulder, covered, flight, screen } = straddling();
    const through = shot(screen({ x: covered.x + 40, y: covered.y }), -1);
    flight.shots.push(through);
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(boulder.hp).toBe(5);
    expect(through.hitIds).not.toContain("boulder");
    expect(through.life).toBeGreaterThan(0);
  });

  it("bumps Ada off the part outside the footprint", () => {
    const { exposed, flight, screen } = straddling();
    const start = screen(exposed);
    flight.player = { ...start };
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(flight.player).not.toEqual(start);
    expect(flight.lastBump).toBeDefined();
  });

  it("lets Ada through the part inside the footprint", () => {
    const { covered, flight, screen } = straddling();
    const start = screen(covered);
    flight.player = { ...start };
    const shield = flight.shield;
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(flight.player).toEqual(start);
    expect(flight.lastBump).toBeUndefined();
    expect(flight.shield).toBe(shield);
  });

  it("ricochets another rock off the part outside the footprint", () => {
    const { boulder, exposed, flight, screen } = straddling();
    const moving = rock(
      `${MOVING_ROCK_PREFIX}m`,
      smallest,
      screen(exposed),
      fromScreen({ x: 40, y: 0 }),
    );
    flight.objects.push(moving);
    updateRockPassage(GAP, RANGE, [], flight);
    const context = {
      drawnOf: scenerySilhouette,
      frameOf: () => 0,
      player: at,
      world: {},
    };
    ricochetRocks(context, CONTENT.tuning.flight.rockRicochet, flight.objects);
    expect(boulder.velocity).toBeDefined();
  });
});

describe.each([
  [1, "platform"],
  [2, "hostileStation"],
  [5, "hostileStation"],
  [6, "hostileStation"],
] as const)("a rock under a hostile hull in galaxy %i (%s)", (galaxy, archetype) => {
  /** The hull at `at` with a boulder over its centre, and Ada out of its sight. */
  function covered() {
    const flight = createFlight(CONTENT, galaxy, 173, progress);
    flight.player = { x: at.x, y: at.y + 1200 };
    flight.velocity = { x: 0, y: 0 };
    // The region's own rocks generate on the first step; only the hull and boulder remain.
    stepFlight(CONTENT, 0.001, idle, flight);
    const definition = enemyActorDefinition(galaxy, archetype, "hull");
    const identity = { archetype, id: "hull", packId: null, phase: 0 };
    const hull: SpaceObject = {
      ...at,
      enemy: createEnemy(definition, identity, at),
      hp: definition.hp,
      id: "hull",
      kind: "enemy",
      persistent: true,
      radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
    };
    const boulder = rock("boulder", smallest, { ...at });
    flight.objects = [boulder, hull];
    flight.shots = [];
    return { boulder, flight, hull };
  }

  it("draws beneath it, and is solid and level with ships again once it is destroyed", () => {
    const { boulder, flight, hull } = covered();
    updateRockPassage(GAP, RANGE, [], flight);
    expect(rockPassing(boulder)).toBe(true);
    expect(coveredContact(at, boulder)).toBe(true);
    hull.enemy!.hp = 0;
    updateRockPassage(GAP, RANGE, [], flight);
    expect(rockPassing(boulder)).toBe(false);
    expect(coveredContact(at, boulder)).toBe(false);
  });

  it("takes no hit from Ada's shot, which hits the hull", () => {
    const { boulder, flight, hull } = covered();
    const total = () =>
      hull.enemy!.hp + hull.enemy!.hardpoints.reduce((sum, { hp }) => sum + hp, 0);
    const before = total();
    flight.shots.push({
      damage: 1,
      enemy: false,
      hitIds: [],
      id: "shot",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: -600 },
      x: at.x,
      y: at.y + 10,
    });
    for (let index = 0; index < 20; index++) {
      stepFlight(CONTENT, 0.02, idle, flight);
    }
    expect(boulder.hp).toBe(5);
    expect(total()).toBeLessThan(before);
  });

  it.each([
    ["a debris-river rock", { river: { arc: 0, current: "current:0,0" } }],
    ["whale quest debris", { id: "whale-debris:0" }],
  ])("leaves %s solid", (_, fields) => {
    const { boulder, flight } = covered();
    Object.assign(boulder, fields);
    updateRockPassage(GAP, RANGE, [], flight);
    expect(rockPassing(boulder)).toBe(false);
  });
});
