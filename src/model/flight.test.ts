import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { ASTEROID_LOOT } from "../data/asteroidLoot.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog, enemyDefinition } from "../data/enemyCatalog.ts";
import { SCREEN } from "../data/screen.ts";
import { SIMULATION_STEP_SECONDS } from "../data/simulation.ts";
import type { GameContent, Vec } from "../data/types.ts";
import { FINAL_UPGRADE_LEVEL } from "../data/upgradeLevels.ts";
import { WEAPON_CATALOG, weaponAt } from "../data/weaponCatalog.ts";
import { scatterRowCounts } from "../testing/scatterRows.ts";
import { createEnemy } from "./ai/index.ts";
import { rollAsteroidLoot } from "./asteroidLoot.ts";
import { destroyEnemy } from "./flight/destruction.ts";
import { enemyRelease, takeFlightAudio } from "./flight/flightAudio.ts";
import {
  BUMP_DAMAGE,
  createFlight,
  dronesNear,
  engineThrust,
  ensureDestination,
  inBattle,
  movementSpeedFraction,
  placeDestinationAhead,
  shipSpeedFraction,
  stepFlight,
  syncFlightRegion,
  teleport,
} from "./flight/index.ts";
import { bumpAda } from "./flight/shipContact.ts";
import { fanHeading } from "./playerProjectiles.ts";
import { shipCircleContact } from "./shipBody.ts";
import { type ShipMotion, stepShipMotion } from "./shipPhysics.ts";
import type { FlightInput, FlightState, GalaxyProgress, Shot } from "./types.ts";
import { noLevels, shipTuning } from "./upgrades.ts";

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
const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function empty(): FlightState {
  const flight = createFlight(CONTENT, 1, 1234, progress);
  flight.objects = [];
  return flight;
}
/** Unsigned angle between two vectors, in degrees. */
function degrees(a: Vec, b: Vec): number {
  return (Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)) * 180) / Math.PI;
}

const MULTI_LASER_LEVELS = Array.from({ length: FINAL_UPGRADE_LEVEL }, (_, index) => index + 1);

describe("flight boundaries", () => {
  it("receipts one fan or staggered attack from its commit and keeps restored wrecks silent", () => {
    const flight = empty();
    for (const weapon of ["multiLaser", "phaser", "scattershot"] as const) {
      flight.weapon = weapon;
      flight.ammo[weapon] = 3;
      flight.fireCooldown = 0;
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, { ...idle, fire: true }, flight);
      expect(takeFlightAudio(flight)?.playerRelease).toBe(weapon);
      stepFlight(CONTENT, 0.2, idle, flight);
      expect(takeFlightAudio(flight)?.playerRelease).toBeUndefined();
    }
    const fighter = { hp: 1, id: "proof-fighter", kind: "enemy" as const, radius: 20, x: 0, y: 0 };
    destroyEnemy(fighter, flight);
    destroyEnemy(fighter, flight);
    expect(takeFlightAudio(flight)?.defeats).toEqual(["fighter"]);
    const saved = structuredClone(flight);
    expect(saved.objects.some(({ kind }) => kind === "wreck")).toBe(true);
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, saved);
    expect(takeFlightAudio(saved)?.defeats).toBeUndefined();
  });

  it("receipts admitted scenery contact and culls an enemy release outside the safe view", () => {
    const flight = empty();
    flight.time = 20;
    const rock = { hp: 10, id: "proof-rock", kind: "rock" as const, radius: 20, x: 0, y: 0 };
    const shield = flight.shield;
    bumpAda(CONTENT, flight, [], rock);
    expect(takeFlightAudio(flight)).toMatchObject({ collision: true, collisionDamage: true });
    expect(flight.shield).toBeLessThan(shield);
    bumpAda(CONTENT, flight, [], rock);
    expect(takeFlightAudio(flight)).toBeUndefined();
    const view = { bottom: 150, left: 150, right: 150, top: 150 };
    enemyRelease(view, flight, { x: flight.player.x + 151, y: flight.player.y });
    expect(takeFlightAudio(flight)).toBeUndefined();
    enemyRelease(view, flight, { x: flight.player.x + 100, y: flight.player.y });
    expect(takeFlightAudio(flight)).toEqual({ enemyRelease: "other" });
    const near = { x: flight.player.x + 100, y: flight.player.y };
    const heard = (...weapons: Parameters<typeof enemyRelease>[3][]) => {
      weapons.forEach((weapon) => enemyRelease(view, flight, near, weapon));
      return takeFlightAudio(flight)?.enemyRelease;
    };
    expect(heard("laser", "rapidMissile", "multiLaser")).toBe("rapidMissile");
    expect(heard("rapidMissile", "heavyMissile", "rapidMissile")).toBe("heavyMissile");
    expect(heard("laser", "phaser", "multiLaser")).toBe("phaser");
    expect(heard("phaser", "rapidMissile", "phaser")).toBe("rapidMissile");
  });

  it("receipts rock breaks and mine pops in view, however a mine pops", () => {
    const step = (
      range: number,
      shot: Partial<Shot> | null,
      mines: number,
      rock: boolean,
      input = idle,
    ) => {
      const flight = empty();
      const at = { x: flight.player.x + range, y: flight.player.y };
      flight.mines = Array.from({ length: mines }, (_, index) => ({
        ...at,
        age: 1,
        damage: 1,
        id: `mine:${index}`,
        ownerId: "layer",
      }));
      if (rock) {
        flight.objects = [
          { ...at, asteroid: "asteroid-m1", hp: 1, id: "rock", kind: "rock", radius: 20 },
        ];
      }
      if (shot) {
        flight.shots = [
          {
            ...at,
            damage: 9,
            enemy: false,
            hitIds: [],
            id: "shot",
            life: 1,
            piercing: false,
            velocity: { x: 0, y: 0 },
            ...shot,
          },
        ];
      }
      const events = stepFlight(CONTENT, SIMULATION_STEP_SECONDS, input, flight);
      const popped = flight.mines.filter(({ end }) => end?.kind === "pop").length;
      return { audio: takeFlightAudio(flight), events, popped };
    };
    const missile = { blast: 60, projectile: "missile" } as const;
    expect(step(100, {}, 0, true).audio).toEqual({
      rockBreaks: [{ id: "rock", size: "medium" }],
    });
    const far = step(900, {}, 0, true);
    expect(far.events).toContainEqual(expect.objectContaining({ type: "asteroidDestroyed" }));
    expect(far.audio).toBeUndefined();
    const safeArea = { height: 60, width: 60, x: SCREEN.width / 2 - 30, y: SCREEN.height / 2 - 30 };
    expect(step(100, {}, 0, true, { ...idle, safeArea }).audio).toBeUndefined();

    expect(step(100, {}, 1, false)).toMatchObject({ audio: { minePop: true }, popped: 1 });
    const blasted = step(100, missile, 2, false);
    expect(blasted.popped).toBe(2);
    expect(blasted.audio).toEqual({ minePop: true });
    expect(step(900, missile, 2, false)).toMatchObject({ audio: undefined, popped: 2 });
    const rockAudio = { rockBreaks: [{ id: "rock", size: "medium" }] };
    expect(step(100, missile, 0, true).audio).toEqual(rockAudio);
    const contact = step(0, null, 1, false);
    expect(contact.popped).toBe(1);
    expect(contact.audio).toMatchObject({ minePop: true });

    const beam = empty();
    beam.weapon = "phaser";
    beam.ammo.phaser = 3;
    beam.fireCooldown = 0;
    beam.mines = [
      {
        age: 1,
        damage: 1,
        id: "beam-mine",
        ownerId: "layer",
        x: beam.player.x + 100 * beam.facing.x,
        y: beam.player.y + 100 * beam.facing.y,
      },
    ];
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, { ...idle, fire: true }, beam);
    expect(beam.mines[0]!.end?.kind).toBe("pop");
    expect(takeFlightAudio(beam)?.minePop).toBe(true);
  });

  it("receipts an explosion only for a missile that hits nothing", () => {
    const missile = { blast: 60, projectile: "missile" } as const;
    const spent = { ...missile, life: SIMULATION_STEP_SECONDS / 2 };
    const heard = (
      shot: Partial<Shot>,
      target: "beside" | "enemy" | "mine" | "none" | "struck" = "none",
      range = 200,
    ) => {
      const flight = empty();
      const at = { x: flight.player.x + range, y: flight.player.y };
      // Out of the missile's own reach but inside its blast.
      const beside = { x: at.x, y: at.y + 40 };
      if (target === "beside" || target === "struck") {
        flight.objects.push({
          ...(target === "struck" ? at : beside),
          asteroid: "asteroid-m1",
          hp: 100,
          id: "rock",
          kind: "rock",
          radius: 20,
        });
      } else if (target === "enemy") {
        const enemy = createEnemy(
          enemyCatalog.frigate,
          { archetype: "frigate", id: "foe", packId: null, phase: 0 },
          beside,
        );
        enemy.inView = true;
        flight.objects.push({
          ...beside,
          enemy,
          hp: enemy.hp,
          id: "foe",
          kind: "enemy",
          radius: 30,
        });
      } else if (target === "mine") {
        flight.mines = [{ ...beside, age: 1, damage: 1, id: "mine", ownerId: "layer" }];
      }
      flight.shots = [
        {
          ...at,
          damage: 9,
          enemy: false,
          hitIds: [],
          id: "shot",
          life: 1,
          piercing: false,
          velocity: { x: 0, y: 0 },
          ...shot,
        },
      ];
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, flight);
      const { explosion, minePop, rockStruck } = takeFlightAudio(flight) ?? {};
      return { explosion, minePop, rockStruck };
    };
    expect(heard(spent)).toEqual({ explosion: { missile: "heavyMissile", owner: "player" } });
    expect(heard({ ...spent, blast: 40 })).toEqual({
      explosion: { missile: "rapidMissile", owner: "player" },
    });
    expect(heard(spent, "none", 900)).toEqual({});
    expect(heard(missile, "struck")).toEqual({});
    expect(heard(spent, "beside")).toEqual({});
    expect(heard(spent, "enemy")).toEqual({});
    expect(heard(spent, "mine")).toEqual({ minePop: true });
    // An enemy's missile that strikes a rock taps it; one whose blast reaches Ada only hurts her.
    expect(heard({ ...spent, enemy: true })).toEqual({
      explosion: { missile: "heavyMissile", owner: "enemy" },
    });
    expect(heard({ ...missile, enemy: true }, "struck")).toEqual({ rockStruck: true });
    expect(heard({ enemy: true }, "struck")).toEqual({});
    expect(heard({ ...spent, enemy: true }, "none", 20)).toEqual({});
  });

  it("receipts an enemy's explosion over Ada's, then Heavy over Rapid, whichever comes first", () => {
    const heard = (...missiles: (readonly [enemy: boolean, blast: number])[]) => {
      const flight = empty();
      flight.shots = missiles.map(([enemy, blast], index) => ({
        blast,
        damage: 9,
        enemy,
        hitIds: [],
        id: `shot:${index}`,
        life: SIMULATION_STEP_SECONDS / 2,
        piercing: false,
        projectile: "missile",
        velocity: { x: 0, y: 0 },
        x: flight.player.x + 200,
        y: flight.player.y,
      }));
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, flight);
      return takeFlightAudio(flight)?.explosion;
    };
    const enemyRapid = [true, 40] as const;
    const adaHeavy = [false, 75] as const;
    const adaRapid = [false, 40] as const;
    for (const order of [
      [enemyRapid, adaHeavy],
      [adaHeavy, enemyRapid],
    ]) {
      expect(heard(...order)).toEqual({ missile: "rapidMissile", owner: "enemy" });
    }
    for (const order of [
      [adaRapid, adaHeavy],
      [adaHeavy, adaRapid],
    ]) {
      expect(heard(...order)).toEqual({ missile: "heavyMissile", owner: "player" });
    }
  });

  it("receipts critical shield once per fall, rearmed above 10% and silent on resume", () => {
    const flight = empty();
    const tenth = shipTuning(ECONOMY, CONTENT, flight.levels).shieldMax * 0.1;
    const hazard = CONTENT.tuning.hazardDamage;
    const hitAt = (shield: number, state = flight) => {
      state.time = 20;
      state.shield = shield;
      state.objects = [
        { ...state.player, cooldown: 0, hp: 1, id: "hazard", kind: "hazard", radius: 20 },
      ];
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, state);
      return takeFlightAudio(state)?.criticalShield;
    };
    expect(hitAt(tenth + hazard + 0.5)).toBeUndefined();
    expect(hitAt(tenth + hazard)).toBe(true);
    expect(flight.shield).toBe(tenth);
    // A resumed flight has no receipt, and a further hit while still low adds none.
    const resumed = structuredClone(flight);
    resumed.objects = [];
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, resumed);
    expect(takeFlightAudio(resumed)?.criticalShield).toBeUndefined();
    expect(hitAt(tenth, resumed)).toBeUndefined();
    expect(hitAt(hazard)).toBeUndefined();
    expect(flight.shield).toBe(0);
    expect(hitAt(tenth + hazard)).toBe(true);
  });

  it("resumes deterministic simulation including projectiles and cooldowns after JSON roundtrip", () => {
    const original = createFlight(CONTENT, 2, 41, progress);
    const input = { ...idle, aim: { x: 1, y: 0 }, move: { x: 1, y: 0.3 } };
    stepFlight(CONTENT, 0.8, input, original);
    const resumed = JSON.parse(JSON.stringify(original)) as FlightState;
    expect(Number.isFinite(resumed.sinceDamage)).toBe(true);
    const first = stepFlight(CONTENT, 2, input, original);
    expect(stepFlight(CONTENT, 2, input, resumed)).toEqual(first);
    expect(resumed).toEqual(original);
  });

  it("counts all first-visit travel but not standing, teleport or revisited portions", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    const right = { ...idle, move: { x: 1, y: 0 } };
    stepFlight(CONTENT, 1, right, flight);
    expect(flight.freshDistance).toBeGreaterThan(CONTENT.tuning.physics.maxSpeed * 0.5);
    const target = ensureDestination(CONTENT, "hub", flight);
    target.x = 100;
    target.y = 100;
    flight.dangerFor = 0;
    const before = flight.freshDistance;
    expect(teleport(CONTENT, "hub", flight)).toBe(true);
    expect(flight.velocity).toEqual({ x: 0, y: 0 });
    stepFlight(CONTENT, 1, idle, flight);
    stepFlight(CONTENT, 0.5, right, flight);
    expect(flight.freshDistance).toBe(before);
  });

  it("keeps movement independent of aim and spends Multi-Laser ammo per fan only while aiming", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    stepFlight(CONTENT, 0.5, { ...idle, move: { x: 1, y: 0 } }, flight);
    expect(flight.shots).toHaveLength(0);
    expect(flight.facing).toEqual({ x: 1, y: 0 });
    flight.weapon = "multiLaser";
    flight.ammo.multiLaser = 5;
    stepFlight(CONTENT, 0.01, { ...idle, aim: { x: 0, y: -1 } }, flight);
    expect(flight.shots).toHaveLength(3);
    expect(flight.ammo.multiLaser).toBe(4);
    expect(flight.weapon).toBe("multiLaser");
    expect(flight.facing.x).toBeGreaterThan(0);
    expect(flight.facing.y).toBeLessThan(0);
    expect(
      degrees(
        {
          x: flight.shots[1]!.velocity.x - flight.velocity.x,
          y: flight.shots[1]!.velocity.y - flight.velocity.y,
        },
        flight.facing,
      ),
    ).toBeLessThan(1e-9);
  });

  it.each(MULTI_LASER_LEVELS)(
    "fires a full level %i fan in authored order with one ammo left, then switches to Laser",
    (level) => {
      const { anglesDegrees: angles, intervalSeconds } = weaponAt("multiLaser", level);
      const flight = empty();
      flight.player = { x: 100, y: 100 };
      flight.weapon = "multiLaser";
      flight.levels.weapons.multiLaser = level;
      flight.ammo.multiLaser = 1;
      const input = { ...idle, aim: { x: 0, y: -1 } };
      const events = stepFlight(CONTENT, 0.01, input, flight);
      expect(events.filter((event) => event.type === "outOfAmmo")).toHaveLength(1);
      expect(flight.shots).toHaveLength(angles.length);
      for (const [index, angle] of angles.entries()) {
        const velocity = flight.shots[index]!.velocity;
        const expected = fanHeading(flight.facing, angle);
        expect(degrees(velocity, expected)).toBeLessThan(1e-9);
        expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(400, 9);
      }
      expect(flight.ammo.multiLaser).toBe(0);
      expect(flight.weapon).toBe("laser");
      expect(flight.fireCooldown).toBeCloseTo(intervalSeconds);
      stepFlight(CONTENT, 0.01, input, flight);
      expect(flight.shots).toHaveLength(angles.length);
      stepFlight(CONTENT, flight.fireCooldown + 0.01, input, flight);
      expect(flight.shots).toHaveLength(angles.length + 1);
      expect(degrees(flight.shots.at(-1)!.velocity, flight.facing)).toBeLessThan(1e-9);
    },
  );

  it.each(MULTI_LASER_LEVELS)("spends one unit for a level %i fan", (level) => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    flight.weapon = "multiLaser";
    flight.levels.weapons.multiLaser = level;
    flight.ammo.multiLaser = 10;
    stepFlight(CONTENT, 0.01, { ...idle, aim: { x: 0, y: -1 } }, flight);
    expect(flight.shots).toHaveLength(weaponAt("multiLaser", level).anglesDegrees.length);
    expect(flight.ammo.multiLaser).toBe(9);
    expect(flight.weapon).toBe("multiLaser");
  });

  it.each(["multiLaser", "scattershot"] as const)("refuses an empty %s volley", (weapon) => {
    const flight = empty();
    flight.weapon = weapon;
    flight.ammo[weapon] = 0;
    expect(stepFlight(CONTENT, 0.01, { ...idle, aim: { x: 0, y: -1 } }, flight)).toContainEqual({
      type: "outOfAmmo",
      weapon,
    });
    expect(flight.weapon).toBe("laser");
    expect(flight.shots).toEqual([]);
    expect(flight.pendingPellets).toBeUndefined();
  });

  it("still spends one shell for a full Scattershot volley", () => {
    const [first, second, third] = scatterRowCounts(1);
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    flight.weapon = "scattershot";
    flight.ammo.scattershot = 2;
    stepFlight(CONTENT, 0.01, { ...idle, aim: { x: 0, y: -1 } }, flight);
    expect(flight.shots).toHaveLength(first);
    expect(flight.pendingPellets).toHaveLength(second + third);
    flight.weapon = "laser";
    stepFlight(CONTENT, 0.11, idle, flight);
    expect(flight.shots).toHaveLength(first + second + third);
    expect(flight.pendingPellets).toBeUndefined();
    expect(flight.ammo.scattershot).toBe(1);
  });

  it("blocks scenery with one bump's damage and accepts consecutive hits without invulnerability", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    flight.objects.push({ hp: 100, id: "wall", kind: "rock", radius: 30, x: 145, y: 100 });
    stepFlight(CONTENT, 0.5, { ...idle, move: { x: 1, y: 0 } }, flight);
    expect(flight.player.x).toBeLessThan(106);
    expect(flight.shield).toBe(CONTENT.tuning.shieldMax - BUMP_DAMAGE.amount);
    flight.shots = [0, 1].map((n) => ({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: `hit${n}`,
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    }));
    stepFlight(CONTENT, 0.01, idle, flight);
    const hit = CONTENT.tuning.shieldMax - BUMP_DAMAGE.amount - 2 * CONTENT.tuning.hazardDamage;
    expect(flight.shield).toBe(hit);
    flight.objects = [];
    flight.cargo = 100;
    stepFlight(CONTENT, CONTENT.tuning.difficulty.shieldRechargeDelay + 1, idle, flight);
    expect(flight.shield).toBeGreaterThan(hit);
  });

  it("generates ahead, protects arrivals and refuses teleport during danger", () => {
    const flight = empty();
    const target = ensureDestination(CONTENT, "growers", flight);
    expect(target.y).toBeLessThan(-CONTENT.tuning.chunkSize);
    expect(target.role).toBe("growers");
    flight.dangerFor = 1;
    expect(teleport(CONTENT, target.id, flight)).toBe(false);
    flight.dangerFor = 0;
    expect(teleport(CONTENT, target.id, flight)).toBe(true);
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "arrival-hit",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
    stepFlight(CONTENT, 0.01, idle, flight);
    expect(flight.shield).toBe(CONTENT.tuning.shieldMax);
    expect(flight.dangerFor).toBe(0);
  });

  it("collects cargo without a capacity limit and reports each collected upgrade pickup", () => {
    const flight = empty();
    flight.cargo = 500;
    flight.weapon = "rapidMissile";
    flight.objects.push(
      { ...flight.player, hp: 1, id: "cargo", kind: "pickup", radius: 10, role: "cargo" },
      { ...flight.player, hp: 1, id: "drop:1", kind: "pickup", radius: 10, upgrade: true },
    );
    const events = stepFlight(CONTENT, 0.01, idle, flight);
    expect(flight.cargo).toBe(501);
    expect(flight.objects).toHaveLength(0);
    // The game chooses and gives the gift; the flight only reports the pickup.
    expect(events).toContainEqual({ id: "drop:1", type: "upgradeCollected" });
    expect(flight.weapon).toBe("rapidMissile");
  });

  it("clears consecutive targets with nonpiercing bolts and releases cargo from destroyed rocks", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    // A disabled platform isolates player bolts from retreat steering and hostile fire.
    const target = createEnemy(
      enemyDefinition(1, "platform"),
      { archetype: "platform", id: "enemy", packId: null, phase: 0 },
      { x: 220, y: 100 },
    );
    target.disabled = true;
    target.hardpoints.forEach((part) => {
      part.hp = 0;
    });
    target.hp = 1;
    flight.objects = [
      { hp: 1, id: "debris", kind: "debris", radius: 10, x: 130, y: 100 },
      {
        enemy: target,
        hp: 1,
        id: "enemy",
        kind: "enemy",
        radius: enemyCatalog.platform.sizeRatio * CONTENT.tuning.flight.shipRadius,
        x: 220,
        y: 100,
      },
      { hp: 1, id: "rock", kind: "rock", radius: 10, x: 310, y: 100 },
    ];
    flight.weapon = "laser";
    const events = stepFlight(CONTENT, 1.5, { ...idle, aim: { x: 1, y: 0 } }, flight);
    expect(events).toContainEqual({ id: "debris", type: "debrisCleared" });
    expect(events).toContainEqual({ id: "enemy", type: "enemyDestroyed" });
    expect(flight.objects.filter((o) => o.role === "cargo")).toHaveLength(
      rollAsteroidLoot(ASTEROID_LOOT, "small", randomStream(flight.seed, "rock")).ore,
    );
    expect(flight.objects.some((o) => ["debris", "enemy", "rock"].includes(o.id))).toBe(false);
  });

  it("separates regenerated known destinations and discovers nearby arrivals", () => {
    const flight = createFlight(CONTENT, 1, 123, {
      ...progress,
      known: ["growers", "workshop", "salvagers"],
    });
    const a = ensureDestination(CONTENT, "growers", flight);
    const b = ensureDestination(CONTENT, "workshop", flight);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
      CONTENT.tuning.exclusionRadius * 2,
    );
    const previous = { x: a.x, y: a.y };
    expect(placeDestinationAhead(CONTENT, "growers", flight)).toBe(a);
    flight.player.x += CONTENT.tuning.chunkSize * 10;
    const moved = placeDestinationAhead(CONTENT, "growers", flight);
    expect(moved.x).not.toBe(previous.x);
    flight.dangerFor = 0;
    teleport(CONTENT, "growers", flight);
    expect(stepFlight(CONTENT, 0.01, idle, flight)).toContainEqual({
      id: "growers",
      type: "discovered",
    });
  });
});

it("stops movement and fresh exploration after released controls finish braking", () => {
  const flight = empty();
  flight.player = { x: 100, y: 100 };
  stepFlight(CONTENT, 0.2, { ...idle, move: { x: 1, y: 0 } }, flight);
  stepFlight(CONTENT, 8, idle, flight);
  const position = { ...flight.player };
  const explored = flight.freshDistance;
  stepFlight(CONTENT, 1, idle, flight);
  expect(flight.player).toEqual(position);
  expect(flight.freshDistance).toBe(explored);
});

it("retains nonzero movement-facing through released coasting and rest before placing the next quest", () => {
  const flight = empty();
  stepFlight(CONTENT, 0.4, { ...idle, move: { x: 1, y: 0 } }, flight);
  stepFlight(CONTENT, 0.1, idle, flight);
  expect(flight.velocity.x).toBeGreaterThan(0);
  expect(flight.facing).toEqual({ x: 1, y: 0 });
  stepFlight(CONTENT, 7, idle, flight);
  expect(flight.velocity).toEqual({ x: 0, y: 0 });
  expect(flight.facing).toEqual({ x: 1, y: 0 });
  const before = { ...flight.player };
  // Places outside a chapter's story places, which keep their own spacing.
  const first = ensureDestination(CONTENT, "first", flight);
  const second = ensureDestination(CONTENT, "second", flight);
  expect(first.x).toBeGreaterThan(before.x);
  expect(second.x).toBeGreaterThan(before.x);
  expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThanOrEqual(
    CONTENT.tuning.exclusionRadius * 2,
  );
});

it("places distinct quest destinations for legacy zero-facing saves without leaving them on the player", () => {
  const flight = empty();
  flight.facing = { x: 0, y: 0 };
  const first = ensureDestination(CONTENT, "first", flight);
  const second = ensureDestination(CONTENT, "second", flight);
  expect(first.y).toBeLessThan(flight.player.y);
  expect(second.y).toBeLessThan(flight.player.y);
  expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThanOrEqual(
    CONTENT.tuning.exclusionRadius * 2,
  );
  syncFlightRegion(CONTENT, flight);
  expect(flight.objects).toContain(first);
  expect(flight.objects).toContain(second);
});

describe("drones near", () => {
  it("count none near after a debris hit, which is no danger, until an engaged drone in perception", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    flight.objects = [
      {
        hp: CONTENT.tuning.flight.rockHp,
        id: "debris",
        kind: "debris",
        radius: CONTENT.tuning.flight.rockRadius,
        velocity: { x: 1, y: 0 },
        x: 100,
        y: 100,
      },
    ];
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(flight.shield).toBeLessThan(CONTENT.tuning.shieldMax);
    expect(flight.dangerFor).toBe(0);
    expect(dronesNear(flight)).toBe(false);
    const { perception } = enemyDefinition(1, "fighter");
    const drone = (x: number, engaged: boolean) => {
      const at = { x, y: flight.player.y };
      const enemy = createEnemy(
        enemyCatalog.fighter,
        { archetype: "fighter", id: "drone", packId: null, phase: 0 },
        at,
      );
      return {
        ...at,
        enemy: { ...enemy, engaged },
        hp: 1,
        id: "drone",
        kind: "enemy" as const,
        radius: 10,
      };
    };
    flight.objects = [drone(flight.player.x + perception - 1, false)];
    expect(dronesNear(flight)).toBe(false);
    flight.objects = [drone(flight.player.x + perception + 1, true)];
    expect(dronesNear(flight)).toBe(false);
    flight.objects = [drone(flight.player.x + perception - 1, true)];
    expect(dronesNear(flight)).toBe(true);
  });
});

describe("directional handling", () => {
  const maxSpeed = CONTENT.tuning.physics.maxSpeed;
  const physics = CONTENT.tuning.physics;
  const vectorOnly: GameContent = {
    ...CONTENT,
    tuning: { ...CONTENT.tuning, physics: { ...CONTENT.tuning.physics, turnSeconds: 0 } },
  };
  const instantAim: GameContent = {
    ...CONTENT,
    tuning: { ...CONTENT.tuning, physics: { ...CONTENT.tuning.physics, aimTurnSeconds: 0 } },
  };
  const east = { x: 1, y: 0 };
  const speed = (flight: FlightState) => Math.hypot(flight.velocity.x, flight.velocity.y);
  function cruising(): FlightState {
    const flight = empty();
    flight.player = { x: 256, y: 256 };
    flight.velocity = { x: maxSpeed, y: 0 };
    flight.facing = { ...east };
    return flight;
  }
  function frames(
    content: GameContent,
    count: number,
    input: FlightInput,
    flight: FlightState,
  ): void {
    for (let i = 0; i < count; i++) {
      stepFlight(content, 1 / 60, input, flight);
    }
  }

  it("turns a full-speed 90 degree request no faster than vector-only handling, then converges", () => {
    const request = { ...idle, move: { x: 0, y: -1 } };
    const damped = cruising();
    const reference = cruising();
    stepFlight(CONTENT, 0.1, request, damped);
    stepFlight(vectorOnly, 0.1, request, reference);
    const turned = degrees(damped.velocity, east);
    const referenceTurned = degrees(reference.velocity, east);
    const remaining = Math.exp(-0.1 / physics.accelerationSeconds);
    expect(referenceTurned).toBeCloseTo(degrees({ x: remaining, y: remaining - 1 }, east), 8);
    expect(turned).toBeLessThanOrEqual(referenceTurned);
    expect(turned).toBeGreaterThan(3);
    expect(turned).toBeLessThan(9);
    stepFlight(CONTENT, 0.1, request, damped);
    expect(speed(damped)).toBeLessThan(0.95 * maxSpeed);
    stepFlight(CONTENT, 3, request, damped);
    expect(degrees(damped.velocity, request.move)).toBeLessThan(1);
    expect(degrees(damped.facing, request.move)).toBeLessThan(1);
    expect(speed(damped)).toBeGreaterThan(0.95 * maxSpeed);
  });

  it.each([45, 180])(
    "never brings velocity closer to a %i degree request than vector-only handling",
    (angle) => {
      const radians = (angle * Math.PI) / 180;
      const input = { ...idle, move: { x: Math.cos(radians), y: -Math.sin(radians) } };
      const error = (flight: FlightState) =>
        Math.hypot(
          flight.velocity.x - input.move.x * maxSpeed,
          flight.velocity.y - input.move.y * maxSpeed,
        );
      const damped = cruising();
      const reference = cruising();
      for (let i = 0; i < 60; i++) {
        stepFlight(CONTENT, 1 / 60, input, damped);
        stepFlight(vectorOnly, 1 / 60, input, reference);
        expect(error(damped)).toBeGreaterThanOrEqual(error(reference) - 1e-9);
        expect(speed(damped)).toBeLessThanOrEqual(maxSpeed + 1e-9);
      }
    },
  );

  it("keeps acceleration from rest, braking and independent aim identical to vector-only handling", () => {
    const damped = empty();
    const reference = empty();
    const input = { ...idle, aim: { x: 0, y: -1 }, move: east };
    stepFlight(CONTENT, physics.accelerationSeconds, input, damped);
    stepFlight(vectorOnly, physics.accelerationSeconds, input, reference);
    expect(damped.velocity.x).toBeCloseTo(maxSpeed * (1 - Math.exp(-1)), 6);
    expect(damped.velocity.y).toBe(0);
    expect(damped.facing).toEqual(input.aim);
    stepFlight(CONTENT, physics.brakingSeconds, idle, damped);
    stepFlight(vectorOnly, physics.brakingSeconds, idle, reference);
    expect(damped.velocity).toEqual(reference.velocity);
    stepFlight(CONTENT, 6, idle, damped);
    stepFlight(vectorOnly, 6, idle, reference);
    expect(damped.facing).toEqual(east);
    expect(damped.velocity).toEqual({ x: 0, y: 0 });
    expect(damped.player).toEqual(reference.player);
  });

  it("converges aim with its response and fires immediately along the smoothed facing", () => {
    const flight = empty();
    flight.facing = { ...east };
    const aim = { ...idle, aim: { x: 0, y: -1 } };
    stepFlight(CONTENT, 1 / 60, aim, flight);
    expect(flight.shots).toHaveLength(1);
    expect(degrees(flight.facing, aim.aim)).toBeCloseTo(
      90 * Math.exp(-1 / 60 / physics.aimTurnSeconds),
      6,
    );
    expect(degrees(flight.shots[0]!.velocity, flight.facing)).toBeLessThan(1e-9);
    expect(flight.fireCooldown).toBeCloseTo(WEAPON_CATALOG.laser[0].intervalSeconds, 9);
    frames(CONTENT, 5, aim, flight);
    expect(degrees(flight.facing, aim.aim)).toBeCloseTo(
      90 * Math.exp(-0.1 / physics.aimTurnSeconds),
      6,
    );
    // The half-degree snap lands on frame 25 at aimTurnSeconds 0.08.
    frames(CONTENT, 18, aim, flight);
    expect(flight.facing).not.toEqual(aim.aim);
    frames(CONTENT, 1, aim, flight);
    expect(flight.facing).toEqual(aim.aim);
  });

  it("keeps right-stick fire cadence identical to instant aim", () => {
    const damped = empty();
    const instant = empty();
    damped.facing = { ...east };
    instant.facing = { ...east };
    const aim = { ...idle, aim: { x: 0, y: -1 } };
    const dampedEmissions: { frame: number; id: string }[] = [];
    const instantEmissions: { frame: number; id: string }[] = [];
    const seenDamped = new Set<string>(),
      seenInstant = new Set<string>();
    for (let i = 0; i < 60; i++) {
      stepFlight(CONTENT, 1 / 60, aim, damped);
      stepFlight(instantAim, 1 / 60, aim, instant);
      for (const shot of damped.shots) {
        if (!seenDamped.has(shot.id)) {
          seenDamped.add(shot.id);
          dampedEmissions.push({ frame: i, id: shot.id });
        }
      }
      for (const shot of instant.shots) {
        if (!seenInstant.has(shot.id)) {
          seenInstant.add(shot.id);
          instantEmissions.push({ frame: i, id: shot.id });
        }
      }
      expect(dampedEmissions).toEqual(instantEmissions);
      expect(damped.fireCooldown).toBe(instant.fireCooldown);
    }
    const expected = 1 + Math.floor(59 / 60 / WEAPON_CATALOG.laser[0].intervalSeconds);
    expect(dampedEmissions).toHaveLength(expected);
    expect(instantEmissions).toHaveLength(expected);
    expect(damped.shots.at(-1)!.velocity).toEqual(instant.shots.at(-1)!.velocity);
  });

  it("turns back to movement-facing without a snap and stops firing when aim is released", () => {
    const flight = cruising();
    const move = { ...idle, move: east };
    stepFlight(CONTENT, 0.5, { ...move, aim: { x: -1, y: 0 } }, flight);
    expect(flight.facing).toEqual({ x: -1, y: 0 });
    const fired = new Set(flight.shots.map((s) => s.id));
    expect(fired.size).toBeGreaterThan(0);
    stepFlight(CONTENT, 1 / 60, move, flight);
    expect(degrees(flight.facing, east)).toBeCloseTo(
      180 * Math.exp(-1 / 60 / physics.aimTurnSeconds),
      6,
    );
    expect(degrees(flight.facing, east)).toBeGreaterThan(100);
    frames(CONTENT, 24, move, flight);
    expect(degrees(flight.facing, east)).toBeLessThan(1);
    frames(CONTENT, 4, move, flight);
    expect(flight.facing).toEqual(east);
    stepFlight(CONTENT, 1, move, flight);
    expect(flight.shots.every((s) => fired.has(s.id))).toBe(true);
  });

  it("keeps the current facing when aim is released at rest", () => {
    const flight = empty();
    stepFlight(CONTENT, 0.5, { ...idle, aim: { x: -1, y: 0 } }, flight);
    expect(flight.facing).toEqual({ x: -1, y: 0 });
    stepFlight(CONTENT, 0.5, idle, flight);
    expect(flight.velocity).toEqual({ x: 0, y: 0 });
    expect(flight.facing).toEqual({ x: -1, y: 0 });
  });

  it("matches one 1/30 s frame with two 1/60 s frames and stays close at 144 Hz", () => {
    const input = { ...idle, aim: { x: -1, y: 0 }, move: { x: 0, y: -1 } };
    const single = cruising();
    const split = cruising();
    stepFlight(CONTENT, 1 / 30, input, single);
    stepFlight(CONTENT, 1 / 60, input, split);
    stepFlight(CONTENT, 1 / 60, input, split);
    for (const key of ["velocity", "facing", "player"] as const) {
      expect(split[key].x).toBeCloseTo(single[key].x, 9);
      expect(split[key].y).toBeCloseTo(single[key].y, 9);
    }
    const reference = cruising();
    const fast = cruising();
    stepFlight(CONTENT, 0.25, input, reference);
    for (let i = 0; i < 36; i++) {
      stepFlight(CONTENT, 1 / 144, input, fast);
    }
    expect(degrees(fast.velocity, reference.velocity)).toBeLessThan(0.1);
    expect(Math.abs(speed(fast) - speed(reference))).toBeLessThan(0.5);
    expect(degrees(fast.facing, reference.facing)).toBeLessThan(0.1);
  });

  it("turns movement and aim along the short arc across the angle boundary", () => {
    const flight = cruising();
    const at = (deg: number) => ({
      x: Math.cos((deg * Math.PI) / 180),
      y: Math.sin((deg * Math.PI) / 180),
    });
    const target = at(-179);
    flight.facing = at(179);
    flight.velocity = { x: flight.facing.x * maxSpeed, y: flight.facing.y * maxSpeed };
    stepFlight(CONTENT, 1 / 60, { ...idle, aim: target, move: target }, flight);
    expect(flight.facing.x).toBeLessThan(-0.99);
    expect(flight.velocity.x).toBeLessThan(-0.99 * maxSpeed);
    expect(degrees(flight.facing, target)).toBeLessThan(2);
    expect(degrees(flight.velocity, target)).toBeLessThan(2);
  });

  it("keeps collision blocking and the speed limit while turning toward a rock", () => {
    const flight = empty();
    flight.player = { x: 100, y: 100 };
    flight.velocity = { x: 0, y: -maxSpeed };
    flight.objects.push({ hp: 100, id: "wall", kind: "rock", radius: 30, x: 140, y: 80 });
    for (let i = 0; i < 12; i++) {
      stepFlight(CONTENT, 1 / 60, { ...idle, move: east }, flight);
      expect(speed(flight)).toBeLessThanOrEqual(maxSpeed + 1e-9);
      // Ada's drawn ship stays off the rock's circle at every heading she turns through.
      expect(shipCircleContact(flight.facing, flight.player, { x: 140, y: 80 }, 30)).toBeNull();
    }
    expect(flight.player.y).toBeLessThan(100);
    // 0.2 s of contact is one bump.
    expect(flight.shield).toBe(CONTENT.tuning.shieldMax - BUMP_DAMAGE.amount);
  });

  it("adds no save fields and settles a restored mid-turn flight on the same course", () => {
    const flight = cruising();
    const reference = cruising();
    const input = { ...idle, aim: { x: -1, y: 0 }, move: { x: 0, y: 1 } };
    stepFlight(CONTENT, 0.05, input, flight);
    stepFlight(vectorOnly, 0.05, input, reference);
    expect(Object.keys(flight).sort()).toEqual(Object.keys(reference).sort());
    const restored = JSON.parse(JSON.stringify(flight)) as FlightState;
    stepFlight(CONTENT, 2.5, input, flight);
    stepFlight(CONTENT, 2.5, input, restored);
    expect(degrees(restored.velocity, flight.velocity)).toBeLessThan(0.5);
    expect(restored.facing).toEqual(flight.facing);
  });
});

describe("analog movement speed", () => {
  const maxSpeed = CONTENT.tuning.physics.maxSpeed;
  const speed = (flight: FlightState) => Math.hypot(flight.velocity.x, flight.velocity.y);
  function cruise(move: Vec): FlightState {
    const flight = empty();
    flight.player = { x: 256, y: 256 };
    // Let the level 1 acceleration curve settle to the speed assertions’ precision.
    for (let frame = 0; frame < 270; frame++) {
      stepFlight(CONTENT, 1 / 60, { ...idle, move }, flight);
    }
    return flight;
  }

  it.each([
    [1e-9, 7],
    [0.25, 18],
    [0.5, 49],
    [0.75, 102],
    [1, 175],
  ])("targets Gameplay's rounded base-engine speed at %s deflection", (deflection, expected) => {
    expect(maxSpeed).toBe(175);
    const fraction = movementSpeedFraction(CONTENT.tuning, deflection);
    expect(Math.round(fraction * maxSpeed)).toBe(expected);
  });

  it("settles the ship at the curved speed for partial and full stick deflection", () => {
    for (const deflection of [0.25, 0.5, 1]) {
      const flight = cruise({ x: 0, y: -deflection });
      const target = maxSpeed * movementSpeedFraction(CONTENT.tuning, deflection);
      expect(speed(flight) / target).toBeCloseTo(1, 3);
    }
    expect(speed(cruise({ x: 0, y: -0.25 }))).toBeLessThan(0.11 * maxSpeed);
  });

  it("rises monotonically from the floor to exactly maxSpeed at full deflection", () => {
    let previous = 0;
    for (let step = 1; step <= 100; step++) {
      const fraction = movementSpeedFraction(CONTENT.tuning, step / 100);
      expect(fraction).toBeGreaterThan(previous);
      previous = fraction;
    }
    expect(movementSpeedFraction(CONTENT.tuning, 1)).toBe(1);
    expect(movementSpeedFraction(CONTENT.tuning, 2)).toBe(1);
    expect(movementSpeedFraction(CONTENT.tuning, 1e-9)).toBeCloseTo(
      CONTENT.tuning.minSpeedFraction,
      9,
    );
  });

  it.each([
    [1, 175, 1.2, 7.97],
    [2, 200, 1.1, 6.98],
    [3, 225, 1, 6.2],
    [4, 250, 0.9, 5.58],
    [5, 275, 0.8, 5.07],
  ])(
    "reaches 90%% speed on schedule and coasts about 300 units at engine level %i",
    (level, top, t90, stop) => {
      const dt = SIMULATION_STEP_SECONDS;
      const flight = empty();
      flight.levels.engine = level;
      flight.player = { x: 256, y: 256 };
      const input = { ...idle, move: { x: 1, y: 0 } };
      for (let tick = 0; tick < Math.round(t90 / dt) - 1; tick++) {
        stepFlight(CONTENT, dt, input, flight);
      }
      expect(speed(flight)).toBeLessThan(top * 0.9);
      stepFlight(CONTENT, dt, input, flight);
      expect(speed(flight)).toBeCloseTo(top * 0.9, 8);
      expect(movementSpeedFraction(CONTENT.tuning, 0)).toBe(0);

      // Start the coast at exactly the stated top speed without waiting for an asymptote.
      flight.velocity = { x: top, y: 0 };
      const start = { ...flight.player };
      let ticks = 0;
      let lastSpeed = top;
      while (speed(flight) > 0 && ticks * dt < 9) {
        lastSpeed = speed(flight);
        stepFlight(CONTENT, dt, idle, flight);
        ticks++;
      }
      const distance = flight.player.x - start.x;
      expect(ticks * dt).toBeCloseTo(stop, 1);
      // The 60 Hz step lands slightly short of the continuous coast distance.
      expect(distance).toBeGreaterThanOrEqual(300 * 0.985);
      expect(distance).toBeLessThanOrEqual(300);
      expect(flight.player.y).toBe(start.y);
      expect(lastSpeed).toBeGreaterThanOrEqual(0.01 * top);
      expect(lastSpeed).toBeLessThan(0.011 * top);
      expect(flight.velocity).toEqual({ x: 0, y: 0 });
      const position = { ...flight.player };
      stepFlight(CONTENT, 1, idle, flight);
      expect(flight.player).toEqual(position);
    },
  );

  it.each([
    [1, 0.2, 0.08],
    [2, 0.18, 0.07],
    [3, 0.16, 0.06],
    [4, 0.14, 0.05],
  ])("turns the heading and the aim on schedule at engine level %i", (level, turn, aim) => {
    const dt = SIMULATION_STEP_SECONDS;
    const ticks = 3;
    // Each turn removes the fraction 1 - exp(-t / seconds) of a quarter turn toward +y.
    const seconds = (from: Vec) => {
      const remaining = Math.PI / 2 - Math.atan2(from.y, from.x);
      return (-ticks * dt) / Math.log(remaining / (Math.PI / 2));
    };
    const physics = shipTuning(ECONOMY, CONTENT, { ...noLevels(), engine: level }).physics;
    let motion: ShipMotion = {
      heading: { x: 1, y: 0 },
      velocity: { x: physics.maxSpeed, y: 0 },
    };
    for (let tick = 0; tick < ticks; tick++) {
      motion = stepShipMotion(
        physics,
        dt,
        { maxSpeed: physics.maxSpeed },
        { direction: { x: 0, y: 1 }, speed: physics.maxSpeed },
        motion,
      );
    }
    expect(seconds(motion.heading!)).toBeCloseTo(turn, 9);

    const flight = empty();
    flight.levels.engine = level;
    flight.facing = { x: 1, y: 0 };
    for (let tick = 0; tick < ticks; tick++) {
      stepFlight(CONTENT, dt, { ...idle, aim: { x: 0, y: 1 }, fire: false }, flight);
    }
    expect(seconds(flight.facing)).toBeCloseTo(aim, 9);
  });

  it("keeps keyboard movement, including bounded diagonals, at maxSpeed", () => {
    expect(speed(cruise({ x: 1, y: 0 })) / maxSpeed).toBeCloseTo(1, 3);
    expect(speed(cruise({ x: Math.SQRT1_2, y: Math.SQRT1_2 })) / maxSpeed).toBeCloseTo(1, 3);
  });
});

describe("ship speed fraction", () => {
  it.each([
    [{ x: 0, y: 0 }, 0],
    [{ x: 52.5, y: 70 }, 0.5],
    [{ x: -200, y: 0 }, 1],
    [{ x: 300, y: 400 }, 1],
  ])("reports %j as %s of maxSpeed", (velocity, expected) => {
    expect(shipSpeedFraction(CONTENT, { velocity })).toBeCloseTo(expected, 12);
  });

  it("is zero for a non-positive maxSpeed", () => {
    expect(
      shipSpeedFraction(
        {
          ...CONTENT,
          tuning: { ...CONTENT.tuning, physics: { ...CONTENT.tuning.physics, maxSpeed: 0 } },
        },
        { velocity: { x: 1, y: 0 } },
      ),
    ).toBe(0);
  });

  it("scales jets by Ada's tuned top speed so they do not saturate after engine tuning", () => {
    const levels = { ...noLevels(), engine: 3 };
    // Engine level 3 raises the top speed from 175 to 225.
    expect(shipSpeedFraction(CONTENT, { levels, velocity: { x: 200, y: 0 } })).toBeCloseTo(
      200 / 225,
      12,
    );
    expect(shipSpeedFraction(CONTENT, { levels, velocity: { x: 225, y: 0 } })).toBeCloseTo(1, 12);
    expect(shipSpeedFraction(CONTENT, { levels: noLevels(), velocity: { x: 200, y: 0 } })).toBe(1);
  });
});

describe("engine thrust", () => {
  const ahead: FlightInput = { ...idle, move: { x: 1, y: 0 }, turn: 0 };
  function heading(velocity: Vec): FlightState {
    const flight = empty();
    flight.facing = { x: 1, y: 0 };
    flight.velocity = velocity;
    return flight;
  }

  it("is the full request at the first step of full deflection, before velocity catches up", () => {
    const flight = heading({ x: 0, y: 0 });
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, ahead, flight);
    expect(shipSpeedFraction(CONTENT, flight)).toBeLessThan(0.5);
    expect(engineThrust(flight)).toEqual({ direction: "forward", fraction: 1 });
  });

  it("is the stick's speed curve, or the throttle when one is given", () => {
    const stick = heading({ x: 0, y: 0 });
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, { ...idle, move: { x: 0, y: 0.5 } }, stick);
    expect(engineThrust(stick)?.fraction).toBeCloseTo(
      movementSpeedFraction(CONTENT.tuning, 0.5),
      12,
    );
    const throttle = heading({ x: 0, y: 0 });
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, { ...ahead, throttle: 0.45 }, throttle);
    expect(engineThrust(throttle)?.fraction).toBeCloseTo(0.45, 12);
  });

  it("is off with no movement input while Ada coasts and brakes", () => {
    const flight = heading({ x: 0, y: 0 });
    for (let step = 0; step < 60; step++) {
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, ahead, flight);
    }
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, idle, flight);
    expect(flight.velocity.x).toBeGreaterThan(50);
    expect(engineThrust(flight)).toBeUndefined();
    expect(flight).not.toHaveProperty("thrust");
  });

  it("picks retro jets as soon as the stick reverses while Ada still moves forward", () => {
    const flight = heading({ x: 80, y: 0 });
    stepFlight(CONTENT, 0.01, { ...ahead, move: { x: -1, y: 0 } }, flight);
    expect(flight.facing).toEqual({ x: 1, y: 0 });
    expect(flight.velocity.x).toBeGreaterThan(1);
    expect(engineThrust(flight)).toEqual({ direction: "reverse", fraction: 1 });
  });

  it("keeps a full-deflection tow at the full request below the towed top speed", () => {
    const flight = heading({ x: 0, y: 0 });
    flight.tow = { x: flight.player.x - 40, y: flight.player.y };
    for (let step = 0; step < 420; step++) {
      stepFlight(CONTENT, SIMULATION_STEP_SECONDS, ahead, flight);
    }
    // The tow lowers the top speed to 0.65 of Ada's (gameplay/quests.md "Tow handling").
    expect(shipSpeedFraction(CONTENT, flight)).toBeCloseTo(0.65, 2);
    expect(engineThrust(flight)?.fraction).toBe(1);
  });

  it("clears with a jump arrival", () => {
    const flight = heading({ x: 0, y: 0 });
    stepFlight(CONTENT, SIMULATION_STEP_SECONDS, ahead, flight);
    expect(teleport(CONTENT, { x: flight.player.x + 500, y: flight.player.y }, flight)).toBe(true);
    expect(flight.velocity).toEqual({ x: 0, y: 0 });
    expect(engineThrust(flight)).toBeUndefined();
  });
});

describe("shield in battle", () => {
  type EnemyChange = Partial<NonNullable<FlightState["objects"][number]["enemy"]>>;
  /** A flight with one swarm craft at `offset` from Ada, in the given state. */
  function withEnemy(offset: Vec, change: EnemyChange): FlightState {
    const flight = empty();
    const point = { x: flight.player.x + offset.x, y: flight.player.y + offset.y };
    const enemy = {
      ...createEnemy(
        enemyCatalog.swarm,
        { archetype: "swarm", id: "enemy:battle", packId: null, phase: 0 },
        point,
      ),
      engaged: true,
      ...change,
    };
    flight.objects.push({ ...point, enemy, hp: 2, id: "enemy:battle", kind: "enemy", radius: 9 });
    return flight;
  }

  it("counts an attacker inside the square, 424 from Ada on the 720-wide view", () => {
    expect(720 / 2 + CONTENT.tuning.battleMargin).toBe(424);
    for (const offset of [
      { x: 424, y: 0 },
      { x: -424, y: 424 },
      { x: 0, y: -400 },
    ]) {
      expect(inBattle(CONTENT, 720, withEnemy(offset, {}))).toBe(true);
    }
    for (const offset of [
      { x: 425, y: 0 },
      { x: 0, y: -425 },
    ]) {
      expect(inBattle(CONTENT, 720, withEnemy(offset, {}))).toBe(false);
    }
  });

  it.each([{ engaged: false }, { fleeing: true }, { returning: true }, { disabled: true }])(
    "ignores a ship with %j",
    (change) => {
      expect(inBattle(CONTENT, 720, withEnemy({ x: 100, y: 0 }, change))).toBe(false);
    },
  );

  it("keeps recharging beside an attacker until damage restarts the delay", () => {
    const flight = withEnemy({ x: 300, y: 0 }, {});
    flight.shield = 4;
    flight.cargo = 100;
    flight.sinceDamage = CONTENT.tuning.difficulty.shieldRechargeDelay;
    // Battle alone never holds the recharge: with its shots cleared before they land, the
    // shield refills at 5% per second beside the attacker.
    for (let step = 0; step < 30; step++) {
      flight.shots = [];
      stepFlight(CONTENT, 0.1, idle, flight);
    }
    expect(flight.shield).toBeCloseTo(4 + (10 / 20) * 3, 1);
    // A hit restarts the full delay.
    flight.objects = [];
    flight.shots = [];
    flight.sinceDamage = 0;
    const held = flight.shield;
    stepFlight(CONTENT, CONTENT.tuning.difficulty.shieldRechargeDelay - 0.1, idle, flight);
    expect(flight.shield).toBeCloseTo(held, 3);
    stepFlight(CONTENT, 0.1 + 6, idle, flight);
    expect(flight.shield).toBeCloseTo(held + (10 / 20) * 6, 1);
  });
});

describe("explicit desktop steering and fire", () => {
  it("turns left or right without firing or translating at rest", () => {
    for (const turn of [-1, 1] as const) {
      const flight = empty();
      flight.facing = { x: 1, y: 0 };
      const position = { ...flight.player };
      stepFlight(CONTENT, 0.05, { ...idle, fire: false, turn }, flight);
      expect(Math.sign(flight.facing.y)).toBe(turn);
      expect(flight.player).toEqual(position);
      expect(flight.shots).toEqual([]);
    }
  });

  it("aims without firing when fire is explicitly false", () => {
    const flight = empty();
    flight.facing = { x: 1, y: 0 };
    stepFlight(CONTENT, 0.05, { ...idle, aim: { x: 0, y: 1 }, fire: false, turn: 0 }, flight);
    expect(flight.facing.y).toBeGreaterThan(0);
    expect(flight.shots).toEqual([]);
  });

  it("fires along the current hull with no aim vector, while omitted fire retains aim-to-fire", () => {
    const desktop = empty();
    const touch = empty();
    stepFlight(CONTENT, 1 / 60, { ...idle, fire: true, turn: 0 }, desktop);
    stepFlight(CONTENT, 1 / 60, { ...idle, aim: { x: 1, y: 0 } }, touch);
    expect(desktop.shots.length).toBeGreaterThan(0);
    expect(touch.shots.length).toBeGreaterThan(0);
  });

  it("holds the explicitly steered hull while moving in another direction", () => {
    const flight = empty();
    flight.facing = { x: 1, y: 0 };
    stepFlight(CONTENT, 0.05, { ...idle, fire: false, move: { x: 0, y: 1 }, turn: 0 }, flight);
    expect(flight.velocity.y).toBeGreaterThan(0);
    expect(flight.facing).toEqual({ x: 1, y: 0 });
  });

  it("requests exactly one fifth speed with explicit throttle, preserving touch response", () => {
    const full = empty();
    const slow = empty();
    const touch = empty();
    stepFlight(CONTENT, 0.05, { ...idle, move: { x: 1, y: 0 }, throttle: 1, turn: 0 }, full);
    stepFlight(CONTENT, 0.05, { ...idle, move: { x: 0.2, y: 0 }, throttle: 0.2, turn: 0 }, slow);
    stepFlight(CONTENT, 0.05, { ...idle, move: { x: 0.2, y: 0 } }, touch);
    expect(slow.velocity.x / full.velocity.x).toBeCloseTo(0.2, 9);
    expect(touch.velocity.x / full.velocity.x).toBeCloseTo(
      movementSpeedFraction(CONTENT.tuning, 0.2),
      9,
    );
  });
});
