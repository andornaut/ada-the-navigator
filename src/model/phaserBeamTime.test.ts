import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyDefinition, PHASER_AIM_SECONDS } from "../data/enemyCatalog.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { BEAM } from "../data/weaponCatalog.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { endArrivalGrace, protectAda } from "../testing/arrivalGrace.ts";
import { heavyRoster } from "../testing/heavyRoster.ts";
import { createEnemy, enemyFireLine } from "./ai/index.ts";
import type { EnemyBeam } from "./enemyBeamState.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import {
  activeBeamFlashes,
  activeEnemyBeams,
  activeWeaponImpacts,
  createFlight,
  drawnBeamFlash,
  stepFlight,
  teleport,
} from "./flight/index.ts";
import { nosePoint } from "./nose.ts";
import type { FlightState, SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
const FRAME = 1 / 60;
const frames = (seconds: number) => Math.round(seconds / FRAME);
const HP = 99;

function emptyFlight(galaxy: GalaxyNumber): FlightState {
  const flight = createFlight(CONTENT, galaxy, 173, { known: [] });
  endArrivalGrace(flight);
  flight.objects = [];
  flight.player = { x: 0, y: 0 };
  flight.velocity = { x: 0, y: 0 };
  return flight;
}

function ship(
  galaxy: GalaxyNumber,
  archetype: "capital" | "interceptor" | "retaliator",
  id: string,
  at: Vec,
): SpaceObject {
  const definition = enemyDefinition(galaxy, archetype, id);
  const enemy = createEnemy(definition, { archetype, id, packId: null, phase: 0 }, at);
  const radius = definition.sizeRatio * CONTENT.tuning.flight.shipRadius;
  return { ...at, enemy, hp: enemy.hp, id, kind: "enemy", radius };
}

function place(object: SpaceObject, at: Vec): void {
  Object.assign(object, at);
  if (object.enemy) {
    object.enemy.position = { ...at };
  }
}

describe("Ada's Phaser beam while it shows", () => {
  const AWAY = { x: 150, y: 400 };

  /** Fires right from the origin, with a target that comes onto the beam `enters` s later. */
  function fired(kind: "enemy" | "rock", enters: number) {
    const flight = emptyFlight(1);
    flight.ownedWeapons = ["phaser"];
    flight.weapon = "phaser";
    flight.facing = { x: 1, y: 0 };
    const onBeam = { x: 150, y: nosePoint(flight.facing, flight.player).y };
    const target: SpaceObject =
      kind === "rock"
        ? { ...AWAY, hp: HP, id: "target", kind, radius: 10 }
        : ship(1, "retaliator", "target", AWAY);
    if (target.enemy) {
      target.hp = target.enemy.hp = HP;
    }
    flight.objects = [target];
    const impacts: number[] = [];
    for (let frame = 0; frame < frames(0.6); frame++) {
      place(target, frame >= frames(enters) ? onBeam : AWAY);
      const fire = frame === 0;
      stepFlight(CONTENT, FRAME, { ...idle, aim: fire ? flight.facing : idle.aim, fire }, flight);
      impacts.push(...activeWeaponImpacts(flight).map(({ age }) => age));
    }
    return { impacts, lost: HP - target.hp };
  }

  it.each(["enemy", "rock"] as const)(
    "hits an %s once, whether it is on the beam throughout or comes onto it late",
    (kind) => {
      const damage = fired(kind, 0).lost;
      expect(damage).toBe(4);
      expect(fired(kind, 0.2).lost).toBe(damage);
      expect(fired(kind, BEAM.flashSeconds + FRAME).lost).toBe(0);
    },
  );

  it("plays a late hit's spark from its contact to its end, after the beam", () => {
    const late = fired("rock", BEAM.flashSeconds - 2 * FRAME).impacts;
    expect(late).toEqual(fired("rock", 0).impacts);
    expect(late[0]).toBe(0);
    expect(late.at(-1)!).toBeGreaterThan(BEAM.sparkSeconds - 2 * FRAME);
  });

  it("pops a mine that arms in the beam", () => {
    const flight = emptyFlight(1);
    flight.ownedWeapons = ["phaser"];
    flight.weapon = "phaser";
    flight.facing = { x: 1, y: 0 };
    const { y } = nosePoint(flight.facing, flight.player);
    flight.mines = [{ age: -0.1, damage: 2, id: "mine", ownerId: "layer", x: 120, y }];
    stepFlight(CONTENT, FRAME, { ...idle, aim: flight.facing, fire: true }, flight);
    expect(flight.mines[0]!.end).toBeUndefined();
    stepFlight(CONTENT, 0.15, idle, flight);
    expect(flight.mines[0]!.end?.kind).toBe("pop");
  });

  it("hits along the line it draws from Ada's current nose, not its fire-time line", () => {
    const flight = emptyFlight(1);
    flight.ownedWeapons = ["phaser"];
    flight.weapon = "phaser";
    flight.facing = { x: 1, y: 0 };
    stepFlight(CONTENT, FRAME, { ...idle, aim: flight.facing, fire: true }, flight);
    const flash = activeBeamFlashes(flight)[0]!;
    const quarter = ({ from, to }: { from: Vec; to: Vec }) => ({
      x: from.x + (to.x - from.x) / 4,
      y: from.y + (to.y - from.y) / 4,
    });
    flight.player = { x: 0, y: 80 };
    const rock = (id: string, at: Vec): SpaceObject => ({
      ...at,
      hp: HP,
      id,
      kind: "rock",
      radius: 5,
    });
    flight.objects = [
      rock("drawn", quarter(drawnBeamFlash(flight, flash))),
      rock("fire-time", quarter(flash)),
    ];
    stepFlight(CONTENT, FRAME, idle, flight);
    expect(activeWeaponImpacts(flight).map(({ targetId }) => targetId)).toEqual(["drawn"]);
  });

  it("ends when Ada travels", () => {
    const flight = emptyFlight(1);
    flight.ownedWeapons = ["phaser"];
    flight.weapon = "phaser";
    stepFlight(CONTENT, FRAME, { ...idle, aim: { x: 1, y: 0 }, fire: true }, flight);
    expect(activeBeamFlashes(flight)).toHaveLength(1);
    flight.dangerFor = 0;
    expect(teleport(CONTENT, { x: 3000, y: 0 }, flight)).toBe(true);
    expect(activeBeamFlashes(flight)).toEqual([]);
  });
});

describe("an enemy Phaser beam while it shows", () => {
  const OFF = { x: 0, y: 130 };
  /** A capital that carries a Phaser turret. */
  const [capital] = heavyRoster().flatMap(({ archetype, definition, galaxy, id }) => {
    const turret = definition.hardpoints.find(
      (part) => part.kind === "weapon" && part.fire.weapon === "phaser",
    );
    return archetype === "capital" && turret ? [{ archetype, galaxy, id, mount: turret.id }] : [];
  });
  const SHOOTERS = [
    { archetype: "interceptor", galaxy: 6, id: "phaser-proof", mount: null },
    capital!,
  ] as const;

  /** A shooter at the start of its Phaser's aim line on Ada, its other weapons held. */
  function aiming({ archetype, galaxy, id, mount }: (typeof SHOOTERS)[number]) {
    const flight = emptyFlight(galaxy);
    const shooter = ship(galaxy, archetype, id, { x: 220, y: 0 });
    const enemy = shooter.enemy!;
    enemy.facing = { x: -1, y: 0 };
    enemy.engaged = true;
    enemy.primaryCooldown = 999;
    for (const part of enemy.hardpoints) {
      part.cooldown = part.id === mount ? 0 : 999;
    }
    flight.objects = [shooter];
    let beam: EnemyBeam | undefined;
    for (let frame = 0; frame < frames(4) && !beam; frame++) {
      stepFlight(CONTENT, FRAME, idle, flight);
      flight.player = { x: 0, y: 0 };
      beam = activeEnemyBeams(flight).find(({ kind }) => kind === "phaser");
    }
    expect(beam).toBeDefined();
    flight.shield = CONTENT.tuning.shieldMax;
    shooter.enemy!.secondCooldown = 999;
    return { beam: beam!, flight, shooter };
  }
  const weaponLine = (flight: FlightState, shooter: SpaceObject, beam: EnemyBeam) =>
    enemyFireLine(
      enemyEquipmentDefinition(flight.galaxy, shooter.enemy!),
      CONTENT.tuning.flight.shipRadius * 2,
      beam.hardpointId,
      beam.volley,
      shooter.enemy!,
    )!;
  /**
   * Steps until the beam is gone, with Ada on its line from `enters` to `leaves` s after it fires
   * and protected until `graceEnds` s after.
   */
  function shield(enters: number, leaves: number, graceEnds = 0) {
    const { beam, flight } = aiming(SHOOTERS[0]);
    if (graceEnds) {
      protectAda(flight);
    }
    const sparks: number[] = [];
    let after = 0;
    for (let frame = 0; frame < frames(1.2); frame++) {
      after = beam.fired ? after + 1 : 0;
      if (graceEnds && after === frames(graceEnds)) {
        endArrivalGrace(flight);
      }
      const on = after >= frames(enters) && after < frames(leaves);
      flight.player =
        on && beam.fired
          ? { x: beam.muzzle.x + beam.direction.x * 200, y: beam.muzzle.y + beam.direction.y * 200 }
          : { ...OFF };
      flight.velocity = { x: 0, y: 0 };
      stepFlight(CONTENT, FRAME, idle, flight);
      if (activeEnemyBeams(flight).includes(beam) && beam.impactAge !== undefined) {
        sparks.push(beam.impactAge);
      }
    }
    return { damage: beam.damage, lost: CONTENT.tuning.shieldMax - flight.shield, sparks };
  }

  it("hits Ada once, whether she stays on it or flies into it, and never after it ends", () => {
    const stays = shield(0, 9);
    expect(stays.lost).toBeCloseTo(stays.damage, 9);
    const late = shield(0.2, 9);
    expect(late.lost).toBeCloseTo(late.damage, 9);
    expect(shield(BEAM.flashSeconds + FRAME, 9).lost).toBe(0);
    // A spark that starts late still plays in full.
    const sparks = shield(BEAM.flashSeconds - 2 * FRAME, 9).sparks;
    expect(sparks[0]).toBe(0);
    expect(sparks.at(-1)!).toBeGreaterThan(BEAM.sparkSeconds - 2 * FRAME);
  });

  it("spends its hit on a protected Ada without a spark, also when her grace ends mid-beam", () => {
    expect(shield(0, 9, 0.1)).toMatchObject({ lost: 0, sparks: [] });
    // Off the line until her grace ends, she takes the hit.
    const after = shield(0.15, 9, 0.1);
    expect(after.lost).toBeCloseTo(after.damage, 9);
  });

  it.each(SHOOTERS)(
    "runs from the current muzzle to its fire-time endpoint and misses Ada as $archetype turns",
    (kind) => {
      const { beam, flight, shooter } = aiming(kind);
      const heading = { ...beam.direction };
      const start = { ...beam.muzzle };
      const shieldBefore = flight.shield;
      let turned = 0;
      let drawn = 0;
      let left = 0;
      let held: { end: Vec; muzzle: Vec } | undefined;
      for (let frame = 0; frame < frames(PHASER_AIM_SECONDS + BEAM.flashSeconds); frame++) {
        flight.player = { ...OFF };
        flight.velocity = { x: 0, y: 0 };
        // The shooter is pushed away from her as it aims and fires.
        place(shooter, { x: shooter.x, y: shooter.y - 1 });
        stepFlight(CONTENT, FRAME, idle, flight);
        if (beam.fired && !beam.drawn) {
          break;
        }
        const line = weaponLine(flight, shooter, beam);
        turned = Math.max(
          turned,
          Math.acos(Math.min(1, line.aim.x * heading.x + line.aim.y * heading.y)),
        );
        expect(beam.direction).toEqual(heading);
        expect(beam.muzzle).toEqual(line.origin);
        if (!held) {
          expect(beam.end.x).toBeCloseTo(line.origin.x + heading.x * beam.range, 9);
          expect(beam.end.y).toBeCloseTo(line.origin.y + heading.y * beam.range, 9);
          held = beam.fired ? { end: { ...beam.end }, muzzle: { ...beam.muzzle } } : undefined;
        }
        if (beam.drawn) {
          drawn++;
          expect(beam.drawn).toEqual({ from: line.origin, to: held!.end });
          left = Math.hypot(line.origin.x - held!.muzzle.x, line.origin.y - held!.muzzle.y);
        }
      }
      expect(drawn).toBeGreaterThan(frames(BEAM.flashSeconds) - 3);
      expect(turned).toBeGreaterThan(0.1);
      expect(left).toBeGreaterThan(5);
      expect(Math.hypot(beam.muzzle.x - start.x, beam.muzzle.y - start.y)).toBeGreaterThan(5);
      expect(beam.impact).toBeUndefined();
      expect(flight.shield).toBe(shieldBefore);
    },
  );

  it("hits Ada across the world seam on the line from the moved muzzle to the fixed end", () => {
    const hit = (onLine: boolean) => {
      const { beam, flight, shooter } = aiming(SHOOTERS[0]);
      const side = GALAXY_SIDE;
      flight.topology = { kind: "torus", side, version: 1 };
      const at = { x: side / 2 - 100, y: 0 };
      beam.direction = { x: 1, y: 0 };
      flight.player = { x: -side / 2 + 200, y: 400 };
      while (!beam.fired) {
        flight.velocity = { x: 0, y: 0 };
        place(shooter, at);
        stepFlight(CONTENT, FRAME, idle, flight);
      }
      const end = { ...beam.end };
      // Halfway to the end, the swung line lies half the ship's move off the line it fired along.
      const half = (end.x - at.x) / 2;
      place(shooter, { x: at.x, y: 200 });
      flight.player = { x: at.x + half - side, y: end.y + (onLine ? 100 : 0) };
      stepFlight(CONTENT, FRAME, idle, flight);
      expect(beam.end).toEqual(end);
      return CONTENT.tuning.shieldMax - flight.shield;
    };
    expect(hit(true)).toBeGreaterThan(0);
    expect(hit(false)).toBe(0);
  });

  it.each([
    ["aim line", 0.2],
    ["beam", PHASER_AIM_SECONDS + 0.1],
  ])("ends its %s when its ship is destroyed", (_, seconds) => {
    const { beam, flight, shooter } = aiming(SHOOTERS[0]);
    for (let frame = 0; frame < frames(seconds); frame++) {
      flight.player = { ...OFF };
      stepFlight(CONTENT, FRAME, idle, flight);
    }
    expect(activeEnemyBeams(flight)).toContain(beam);
    shooter.hp = shooter.enemy!.hp = 0;
    stepFlight(CONTENT, FRAME, idle, flight);
    expect(activeEnemyBeams(flight)).toEqual([]);
  });
});
