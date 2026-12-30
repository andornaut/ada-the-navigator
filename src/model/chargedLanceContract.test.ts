import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyDefinition, heavyLoadout, LANCE_TELL } from "../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { SCREEN } from "../data/screen.ts";
import { LANCE_HIT_RADIUS, weaponAt } from "../data/weaponCatalog.ts";
import { createEnemy } from "./ai/index.ts";
import { ASTEROID_SHAPES, sceneryBlocksSegment } from "./asteroids.ts";
import type { EnemyBeam } from "./enemyBeamState.ts";
import { frameOf } from "./flight/flightShared.ts";
import { activeEnemyBeams, createFlight, stepFlight } from "./flight/index.ts";
import type { SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };

/** Use a valid seeded loadout, without injecting a weapon or changing its canonical profile. */
function fixture() {
  for (const archetype of ["capital", "frigate"] as const) {
    for (let index = 0; index < 128; index++) {
      const id = `lance-proof:${index}`;
      const loadout = heavyLoadout(archetype, ROUTE_POSITION[2], id)!;
      const mount = [...loadout].find(([, weapon]) => weapon === "chargedLance")?.[0];
      if (!mount) {
        continue;
      }
      const definition = enemyDefinition(2, archetype, id);
      const position = { x: 200, y: 0 };
      const enemy = createEnemy(definition, { archetype, id, packId: null, phase: 0 }, position);
      for (const part of enemy.hardpoints) {
        part.cooldown = part.id === mount ? 0 : 999;
      }
      const target: SpaceObject = {
        ...position,
        enemy,
        hp: definition.hp,
        id,
        kind: "enemy",
        radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
      };
      const flight = createFlight(CONTENT, 2, 173, { known: [] });
      flight.objects = [target];
      flight.player = { x: 0, y: 0 };
      stepFlight(CONTENT, 1 / 60, idle, flight);
      const tell = activeEnemyBeams(flight).find((beam) => beam.kind === "lance");
      expect(tell).toBeDefined();
      if (!tell) {
        throw new Error("Valid lance loadout did not start its tell");
      }
      return { flight, mount, target, tell };
    }
  }
  throw new Error("No valid charged-lance loadout in bounded fixture search");
}
/** A lance line's end when nothing stops it. */
const far = ({ direction, muzzle, range }: EnemyBeam) => ({
  x: muzzle.x + direction.x * range,
  y: muzzle.y + direction.y * range,
});
const tellSeconds = LANCE_TELL.trackSeconds + LANCE_TELL.lockSeconds;

describe("charged lance contract", () => {
  it("tracks for 0.7 seconds and locks for 0.3 before firing", () => {
    expect(LANCE_TELL).toEqual({ lockSeconds: 0.3, trackSeconds: 0.7 });
    const { flight, tell } = fixture();
    flight.player = { x: 0, y: 60 };
    stepFlight(CONTENT, 0.3, idle, flight);
    const toward = { x: flight.player.x - tell.muzzle.x, y: flight.player.y - tell.muzzle.y };
    const length = Math.hypot(toward.x, toward.y);
    expect(tell.direction.x).toBeCloseTo(toward.x / length, 6);
    expect(tell.direction.y).toBeCloseTo(toward.y / length, 6);
    stepFlight(CONTENT, 0.45, idle, flight);
    const locked = { ...tell.direction };
    flight.player = { x: 0, y: 120 };
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(tell.direction).toEqual(locked);
    expect(tell.fired).toBe(false);
  });

  it("starts Cartwheel's next warning three seconds after the first warning starts", () => {
    const { flight, mount, target, tell } = fixture();
    const remaining = target.enemy!.hardpoints.find((part) => part.id === mount)!.cooldown;
    expect(remaining + 1 / 60).toBeCloseTo(3, 9);
    stepFlight(CONTENT, remaining - 0.01, idle, flight);
    expect(tell.fired).toBe(true);
    expect(activeEnemyBeams(flight).filter((beam) => beam.kind === "lance")).toEqual([]);
    stepFlight(CONTENT, 0.02, idle, flight);
    expect(activeEnemyBeams(flight).find((beam) => beam.kind === "lance")?.fired).toBe(false);
  });

  it("deals the Phaser's damage at Cartwheel's level once, rather than once per displayed frame", () => {
    const { flight, tell } = fixture();
    const before = flight.shield;
    stepFlight(CONTENT, tellSeconds + 0.05, idle, flight);
    expect(tell.fired).toBe(true);
    expect(flight.shield).toBeCloseTo(
      before - weaponAt("phaser", 3).damageRatio * CONTENT.tuning.flight.playerShotDamage,
    );
    const after = flight.shield;
    for (let frame = 0; frame < 12; frame++) {
      stepFlight(CONTENT, 1 / 60, idle, flight);
    }
    expect(flight.shield).toBe(after);
  });

  it("keeps both ends of its beam where it fired as its ship moves", () => {
    const { flight, target, tell } = fixture();
    stepFlight(CONTENT, tellSeconds, idle, flight);
    expect(tell.fired).toBe(true);
    const line = structuredClone({ end: tell.end, muzzle: tell.muzzle });
    target.x += 60;
    target.y += 60;
    target.enemy!.position = { x: target.x, y: target.y };
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(activeEnemyBeams(flight)).toContain(tell);
    expect({ end: tell.end, muzzle: tell.muzzle }).toEqual(line);
  });

  it("misses Ada after she leaves the locked line and keeps its existing game-area range", () => {
    const { flight, tell } = fixture();
    stepFlight(CONTENT, 0.8, idle, flight);
    flight.player = { x: 0, y: -150 };
    const before = flight.shield;
    stepFlight(CONTENT, 0.25, idle, flight);
    expect(tell).toMatchObject({ fired: true, stopped: false });
    expect(flight.shield).toBe(before);
    const along = { x: tell.end.x - tell.muzzle.x, y: tell.end.y - tell.muzzle.y };
    expect(Math.hypot(along.x - along.y, (along.x + along.y) / 2)).toBeCloseTo(SCREEN.width, 6);
  });

  it("stops at an obstacle before Ada without applying damage through it", () => {
    const { flight, tell } = fixture();
    stepFlight(CONTENT, 0.8, idle, flight);
    const gap = Math.hypot(flight.player.x - tell.muzzle.x, flight.player.y - tell.muzzle.y);
    flight.objects.push({
      hp: 100,
      id: "lance-block",
      kind: "rock",
      radius: 15,
      x: tell.muzzle.x + (tell.direction.x * gap) / 2,
      y: tell.muzzle.y + (tell.direction.y * gap) / 2,
    });
    const before = flight.shield;
    stepFlight(CONTENT, 0.25, idle, flight);
    expect(tell).toMatchObject({ fired: true, stopped: true });
    expect(flight.shield).toBe(before);
    expect(Math.hypot(tell.end.x - tell.muzzle.x, tell.end.y - tell.muzzle.y)).toBeLessThan(gap);
  });

  it("passes every rock drawn farther from its line than its hit radius", () => {
    for (const ahead of [0, Math.PI / 4, Math.PI / 2]) {
      const { flight, tell } = fixture();
      flight.player = {
        x: tell.muzzle.x + 300 * Math.cos(ahead),
        y: tell.muzzle.y + 300 * Math.sin(ahead),
      };
      stepFlight(CONTENT, 0.8, idle, flight);
      const side = { x: -tell.direction.y, y: tell.direction.x };
      const rock: SpaceObject = {
        asteroid: [...ASTEROID_SHAPES.keys()][0]!,
        hp: 100,
        id: "beside-the-line",
        kind: "rock",
        radius: 15,
        x: 0,
        y: 0,
      };
      flight.objects.push(rock);
      let farthest = 0;
      for (let offset = 0; offset < 120; offset += 0.5) {
        rock.x = tell.muzzle.x + tell.direction.x * 150 + side.x * offset;
        rock.y = tell.muzzle.y + tell.direction.y * 150 + side.y * offset;
        stepFlight(CONTENT, 1e-6, idle, flight);
        if (tell.stopped) {
          const frame = frameOf(flight, rock);
          let clear = 0;
          while (clear < 40 && !sceneryBlocksSegment(rock, tell.muzzle, far(tell), clear, frame)) {
            clear += 0.1;
          }
          farthest = Math.max(farthest, clear);
        }
      }
      expect(farthest).toBeGreaterThan(LANCE_HIT_RADIUS - 1);
      expect(farthest).toBeLessThan(LANCE_HIT_RADIUS + 0.2);
    }
  });

  it("continues a pending tell with legacy mount damage and disabled state", () => {
    const { flight, mount, target, tell } = fixture();
    target.enemy!.hardpoints.find((part) => part.id === mount)!.hp = 0;
    target.enemy!.disabled = true;
    const before = flight.shield;
    stepFlight(CONTENT, tellSeconds + 0.1, idle, flight);
    expect(tell.fired).toBe(true);
    expect(flight.shield).toBe(
      before - weaponAt("phaser", 3).damageRatio * CONTENT.tuning.flight.playerShotDamage,
    );
  });

  it.each(["defeated", "salvaged", "removed"] as const)(
    "cancels before firing when its %s becomes unavailable",
    (reason) => {
      const { flight, target } = fixture();
      if (reason === "defeated") {
        target.hp = target.enemy!.hp = 0;
      }
      if (reason === "salvaged") {
        target.enemy!.salvaged = true;
      }
      if (reason === "removed") {
        flight.objects = [];
      }
      const before = flight.shield;
      stepFlight(CONTENT, 1 / 60, idle, flight);
      expect(activeEnemyBeams(flight)).toEqual([]);
      stepFlight(CONTENT, tellSeconds + 0.1, idle, flight);
      expect(flight.shield).toBe(before);
    },
  );
});
