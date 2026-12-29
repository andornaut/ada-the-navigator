import { beforeAll, describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { type EnemyArchetype, fightingRange } from "../data/enemyCatalog.ts";
import { ENEMY_FORWARD_GUNS, ENEMY_KEEP_MOVING } from "../data/enemyNavigation.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { SHARED_SHIP_PHYSICS } from "../data/shipPhysics.ts";
import { SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import type { Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy, type EnemyState } from "./ai/index.ts";
import { ASTEROID_SHAPES, worldSceneryBodyContact } from "./asteroids.ts";
import { enemyHull } from "./enemyBody.ts";
import { GameModel } from "./game/gameModel.ts";
import { type ShipMotion, stepShipMotion } from "./shipPhysics.ts";
import { worldStationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";

// Engaged ship motion around a rock's shadow (gameplay/ships.md "Keep moving"), flown through the
// whole flight step with Ada held still in open Sunflower space.

const dt = SIMULATION_STEP_SECONDS;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const angle = (vector: Vec) => Math.atan2(vector.y, vector.x);
const wrap = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians));
const degrees = (radians: number) => (Math.abs(radians) * 180) / Math.PI;

/** Where Ada holds still. */
const ADA = { x: 30000, y: 5000 };
/** Explicit test value: the seconds after its last shot window for which a ship keeps its fight. */
const GRACE_SECONDS = 1.5;

/** A Sunflower flight with Ada at `player`, its region generated and her arrival grace over. */
function flightModel(player: Vec): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.state.progress[1].opened = true;
  model.state.progress[1].introduced = true;
  model.state.seenConversations.push(...CONVERSATIONS.map((conversation) => conversation.id));
  model.state.economy.levels.shield = 3;
  model.startGalaxy(1);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.player = { ...player };
  flight.velocity = { x: 0, y: 0 };
  // One step generates the region around Ada; its ships and scenery give way to the fixture.
  model.step(dt, idle);
  flight.objects = flight.objects.filter(
    (object) => !["debris", "enemy", "hazard", "rock", "wreck"].includes(object.kind),
  );
  flight.shots = [];
  flight.mines = [];
  endArrivalGrace(flight);
  return model;
}

/** An engaged `archetype` at `position`, nose on Ada, added to the model's flight. */
function engaged(
  model: GameModel,
  archetype: EnemyArchetype,
  id: string,
  phase: number,
  position: Vec,
  patch: Partial<EnemyState> = {},
): SpaceObject {
  const flight = model.state.flight!;
  const definition = enemyActorDefinition(1, archetype, id, 1);
  const toAda = { x: flight.player.x - position.x, y: flight.player.y - position.y };
  const size = Math.hypot(toAda.x, toAda.y);
  const enemy = {
    ...createEnemy(definition, { archetype, id, packId: null, phase, weaponLevel: 1 }, position),
    engaged: true,
    facing: { x: toAda.x / size, y: toAda.y / size },
    lastSeen: { ...flight.player },
    ...patch,
  };
  const ship: SpaceObject = {
    ...position,
    enemy,
    hp: enemy.hp,
    id,
    kind: "enemy",
    persistent: false,
    radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
  };
  flight.objects.push(ship);
  return ship;
}

/** One step with Ada held still at `player` and any story line dismissed. */
function hold(model: GameModel, player: Vec): void {
  const flight = model.state.flight!;
  model.state.dialogue = null;
  flight.player = { ...player };
  flight.velocity = { x: 0, y: 0 };
  model.step(dt, idle);
}

describe("an engaged swarm craft whose line of fire a rock blocks and then clears", () => {
  /**
   * A roomy field around Ada: rocks at least 160 world units apart edge to edge, none spinning,
   * with a huge one 150 from her whose shadow hides the swarm craft at the start and which its
   * circling meets again.
   */
  const FIELD: readonly { at: Vec; shape: string }[] = [
    { at: { x: 91, y: 119 }, shape: "asteroid-h1" },
    { at: { x: -599, y: 429 }, shape: "asteroid-h1" },
    { at: { x: -356, y: -94 }, shape: "asteroid-l1" },
    { at: { x: -273, y: -570 }, shape: "asteroid-l1" },
    { at: { x: -100, y: -323 }, shape: "asteroid-l1" },
    { at: { x: 623, y: 510 }, shape: "asteroid-h1" },
    { at: { x: -236, y: 449 }, shape: "asteroid-l1" },
    { at: { x: 398, y: -453 }, shape: "asteroid-h1" },
    { at: { x: 235, y: 559 }, shape: "asteroid-l1" },
  ];
  const id = "shadow-edge:swarm";
  const definition = enemyActorDefinition(1, "swarm", id, 1);
  const floor = ENEMY_KEEP_MOVING.minimumShare * definition.physics.maxSpeed;
  /**
   * Keep moving bounds the request, not the velocity. When the request turns straight back, the
   * velocity relaxes toward the turning heading and passes close to rest on the way round; the
   * deepest dip is a reversal from top speed to the floor request, from the swarm's turn and
   * acceleration constants.
   */
  const reversalLow = (() => {
    const top = definition.physics.maxSpeed;
    let motion: ShipMotion = { heading: { x: 1, y: 0 }, velocity: { x: top, y: 0 } };
    let low = top;
    for (let t = 0; t < 2; t += dt) {
      motion = stepShipMotion(
        definition.physics,
        dt,
        { maxSpeed: top },
        { direction: { x: -1, y: 0 }, speed: floor },
        motion,
      );
      low = Math.min(low, Math.hypot(motion.velocity.x, motion.velocity.y));
    }
    return low;
  })();

  interface Sample {
    readonly bearing: number;
    /** The hull's deepest overlap with a rock, 0 when clear. */
    readonly depth: number;
    readonly facing: number;
    /** Seen within its weapon's reach: the firing rules allow a shot. */
    readonly fireable: boolean;
    /** Ada is in sight: no rock blocks the line from the ship to her. */
    readonly seen: boolean;
    readonly shots: number;
    readonly speed: number;
    readonly t: number;
  }
  const samples: Sample[] = [];

  beforeAll(() => {
    const model = flightModel(ADA);
    const flight = model.state.flight!;
    const rocks: SpaceObject[] = FIELD.map(({ at, shape }, index) => ({
      asteroid: shape,
      hp: 999,
      id: `shadow-edge:rock:${index}`,
      kind: "rock",
      radius: ASTEROID_SHAPES.get(shape)!.radius,
      x: ADA.x + at.x,
      y: ADA.y + at.y,
    }));
    flight.objects.push(...rocks);
    const ship = engaged(model, "swarm", id, 3.178, { x: ADA.x + 287, y: ADA.y + 387 });
    const fired = new Set<string>();
    for (let step = 1; step * dt <= 12; step++) {
      hold(model, ADA);
      const state = ship.enemy!;
      const offset = { x: ADA.x - ship.x, y: ADA.y - ship.y };
      const seen = state.lastSeenAge === 0;
      const hull = enemyHull(state, ROUTE_POSITION[1])!;
      let shots = 0;
      for (const shot of flight.shots) {
        if (shot.enemy && !fired.has(shot.id)) {
          fired.add(shot.id);
          shots++;
        }
      }
      samples.push({
        bearing: angle(offset),
        depth: Math.max(
          0,
          ...rocks.map((rock) => worldSceneryBodyContact({}, rock, ship, hull)?.depth ?? 0),
        ),
        facing: angle(state.facing),
        fireable: seen && Math.hypot(offset.x, offset.y) <= fightingRange(definition),
        seen,
        shots,
        speed: Math.hypot(state.velocity.x, state.velocity.y),
        t: step * dt,
      });
    }
  });

  it("turns its nose one way at a time instead of swinging left and right", () => {
    // A reversal counts once the hull has turned at least 30 degrees each way, so the aim drift,
    // the swarm's wobble and settling stay out of the count. From its first sight of Ada, with its
    // nose on her, the hull's turn reverses only when its strafe does: once here, when it reverses
    // its circling side on losing sight at the shadow edge.
    const fighting = samples.slice(samples.findIndex((sample) => sample.seen));
    let turned = 0;
    let extreme = 0;
    let direction = 0;
    let reversals = 0;
    const limit = (30 * Math.PI) / 180;
    for (let index = 1; index < fighting.length; index++) {
      turned += wrap(fighting[index]!.facing - fighting[index - 1]!.facing);
      if (direction * (turned - extreme) > 0) {
        extreme = turned;
      }
      if (direction === 0 && Math.abs(turned) > limit) {
        direction = Math.sign(turned);
        extreme = turned;
      } else if (direction !== 0 && direction * (extreme - turned) > limit) {
        reversals++;
        direction = -direction;
        extreme = turned;
      }
    }
    expect(reversals).toBeLessThanOrEqual(1);
  });

  it("keeps its nose on Ada, clear of every rock and moving, while she is briefly hidden", () => {
    let lastShotWindow = -Infinity;
    const hidden: Sample[] = [];
    for (const sample of samples) {
      if (sample.fireable) {
        lastShotWindow = sample.t;
      } else if (!sample.seen && sample.t - lastShotWindow <= GRACE_SECONDS) {
        hidden.push(sample);
      }
    }
    expect(hidden.length).toBeGreaterThan(0);
    for (const sample of hidden) {
      // Inside the nose arc of her still position, so the first clear step can fire.
      expect(degrees(wrap(sample.facing - sample.bearing))).toBeLessThan(
        (ENEMY_FORWARD_GUNS.arcRadians * 180) / Math.PI,
      );
    }
    expect(reversalLow).toBeGreaterThan(
      SHARED_SHIP_PHYSICS.restSpeedFraction * definition.physics.maxSpeed,
    );
    for (const sample of samples) {
      expect(sample.depth).toBe(0);
      if (sample.t > 0.5) {
        // Moving: never slower than a reversal's dip, which stays well clear of rest.
        expect(sample.speed).toBeGreaterThanOrEqual(reversalLow);
      }
    }
  });

  it("fires within one fire interval of its line of fire clearing and keeps that line", () => {
    // It starts hidden behind the rock.
    expect(samples[0]!.seen).toBe(false);
    const clear = samples.find((sample) => sample.fireable)!;
    const shot = samples.find((sample) => sample.shots > 0)!;
    expect(shot.t - clear.t).toBeLessThanOrEqual(definition.fire.interval);
    // Once it has fired, the rock hides Ada from it for less than its grace in all, rather than
    // after every pass back into the shadow.
    const hiddenSeconds = samples.filter((sample) => sample.t > shot.t && !sample.seen).length * dt;
    expect(hiddenSeconds).toBeLessThan(GRACE_SECONDS);
  });
});

describe("an engaged fighter that a rock's push leaves just inside a station's zone", () => {
  it("moves back out at least at the floor instead of stopping on the edge", () => {
    const site = worldStationsNear({ worldSide: GALAXY_SIDE }, ECONOMY, 1, 20000, ADA).sort(
      (a, b) => Math.hypot(a.x - ADA.x, a.y - ADA.y) - Math.hypot(b.x - ADA.x, b.y - ADA.y),
    )[0]!;
    const model = flightModel(site);
    const flight = model.state.flight!;
    const station = flight.objects.find((object) => object.id === site.id)!;
    expect(station.kind).toBe("station");
    const zone = ECONOMY.station.exclusionRadius;
    // Ada waits outside the zone, so the fighter fights her across its edge.
    const outward = { x: 0, y: -1 };
    const player = { x: station.x, y: station.y - zone - 250 };
    flight.player = { ...player };
    const definition = enemyActorDefinition(1, "fighter", "zone-edge:fighter", 1);
    const radius = CONTENT.tuning.flight.shipRadius * definition.sizeRatio;
    const inside = zone + radius - 4;
    const ship = engaged(
      model,
      "fighter",
      "zone-edge:fighter",
      0.4,
      { x: station.x + outward.x * inside, y: station.y + outward.y * inside },
      // Its fire held, so no hit-and-run pull-out takes it back into the zone.
      { primaryCooldown: 999, velocity: { x: 0, y: 60 } },
    );
    const floor = ENEMY_KEEP_MOVING.minimumShare * definition.physics.maxSpeed;
    let slowest = Infinity;
    for (let step = 1; step * dt <= 4; step++) {
      hold(model, player);
      if (step * dt > 0.5) {
        const { velocity } = ship.enemy!;
        slowest = Math.min(slowest, Math.hypot(velocity.x, velocity.y));
      }
    }
    expect(slowest).toBeGreaterThanOrEqual(floor);
    expect(Math.hypot(ship.x - station.x, ship.y - station.y)).toBeGreaterThanOrEqual(
      zone + radius,
    );
  });
});
