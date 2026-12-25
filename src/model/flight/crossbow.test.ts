import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { Vec } from "../../data/types.ts";
import { BEAM } from "../../data/weaponCatalog.ts";
import { toScreen } from "../../lib/index.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { endArrivalGrace } from "../../testing/arrivalGrace.ts";
import { segmentNearParts } from "../convex.ts";
import type { CrossbowSector } from "../earlyEncounterPatterns.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { GameModel } from "../game/gameModel.ts";
import { NEEDLE_CADENCE } from "../needle/runtime/index.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";
import { activeCrossbowSector, activeEnemyBeams, spawnChapterEnemy } from "./index.ts";
import { MOUNT_STAGGER } from "./mountStagger.ts";
import { shotRadius } from "./projectileContact.ts";

const STEP = 1 / 60;
const RANGE = 220;
/** Cosine of how far Ada may drift from the middle of the covered side before she is put back. */
const COVERED = Math.cos(0.5);
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const unit = (angle: number): Vec => ({ x: Math.cos(angle), y: Math.sin(angle) });

/** Rendered pixels between a point, seen from the ship, and the nearer edge of its sector. */
function margin(sector: CrossbowSector, at: Vec): number {
  const [first, last] = sector.sector.map((angle) => toScreen(unit(sector.bearing + angle)));
  const beyond = (edge: Vec) => (edge.x * at.y - edge.y * at.x) / Math.hypot(edge.x, edge.y);
  return Math.min(beyond(first!), -beyond(last!));
}

/** Forty seconds of Crossbow alone with Ada, who stays still on the side it covers. */
function fight(seed: number) {
  const model = new GameModel(CONTENT, () => seed, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4];
  model.state.prologueSeen = true;
  model.startGalaxy(4);
  const flight = model.state.flight!;
  model.state.dialogue = null;
  endArrivalGrace(flight);
  const id = NEEDLE_CADENCE.id;
  const world = flightWorldContext(flight);
  const at = { x: flight.player.x + RANGE, y: flight.player.y };
  const boss = spawnChapterEnemy(CONTENT, "capital", id, at, flight, { home: at })!;
  boss.enemy!.engaged = true;
  // The first step starts the ship's cycle.
  model.step(STEP, idle);
  const known = new Set<string>();
  const fired = new Map<string, number>();
  const missiles: number[] = [];
  /** When each mount starts its attacks, in the ship's age. */
  const starts = new Map<string, Set<number>>();
  let busy = 0;
  let steps = 0;
  let closest = Infinity;
  for (; steps < 40 / STEP; steps++) {
    flight.objects = flight.objects.filter(({ id, kind }) => id === boss.id || kind !== "enemy");
    boss.hp = boss.enemy!.hp;
    // Enough that no volley ends the fight.
    flight.shield = 200;
    const before = activeCrossbowSector(flight)!;
    const covered = unit(before.bearing + (before.sector[0] + before.sector[1]) / 2);
    const ada = worldDelta(world, boss, flight.player);
    if (ada.x * covered.x + ada.y * covered.y < Math.hypot(ada.x, ada.y) * COVERED) {
      flight.player = { x: boss.x + covered.x * RANGE, y: boss.y + covered.y * RANGE };
    }
    flight.velocity = { x: 0, y: 0 };
    // Attacks leave the ship as it stands before the step.
    const ship = { x: boss.x, y: boss.y };
    const body = enemyPhysicalBody(ROUTE_POSITION[4], boss.enemy!)!;
    model.step(STEP, idle);
    for (const { firedAt, id } of boss.enemy!.hardpoints) {
      if (firedAt !== undefined) {
        starts.set(id, (starts.get(id) ?? new Set()).add(firedAt));
      }
    }
    model.state.dialogue = null;
    const sector = activeCrossbowSector(flight)!;
    // Follows a new attack to its end and records how near the sector's edge its width comes.
    const follow = (kind: string, from: Vec, travel: Vec, radius: number) => {
      fired.set(kind, (fired.get(kind) ?? 0) + 1);
      expect([before.phase, sector.phase]).toContain("active");
      const start = toScreen(worldDelta(world, ship, from));
      const way = toScreen(travel);
      // Back from the end to the last place where its width still meets the drawn hull.
      for (let part = 100; part >= 0; part--) {
        const point = { x: start.x + (way.x * part) / 100, y: start.y + (way.y * part) / 100 };
        if (segmentNearParts(body, point, point, radius + 1)) {
          break;
        }
        closest = Math.min(closest, margin(sector, point) - radius);
      }
    };
    // A scattershot's later pellets wait with the path they were fired on.
    const waiting = (flight.pendingPellets ?? []).map(({ shot }) => shot);
    for (const shot of [...flight.shots, ...waiting]) {
      if (shot.enemy && !known.has(shot.id)) {
        known.add(shot.id);
        if (shot.projectile === "missile") {
          missiles.push(steps * STEP);
        }
        const { life, velocity } = shot;
        const travel = { x: velocity.x * life, y: velocity.y * life };
        follow(
          shot.projectile ?? "bolt",
          shot,
          travel,
          Math.max(shotRadius(shot), shot.blast ?? 0),
        );
      }
    }
    const beams = activeEnemyBeams(flight);
    for (const beam of beams) {
      const key = `beam:${beam.volley}`;
      if (!known.has(key)) {
        known.add(key);
        const { direction, muzzle, range } = beam;
        const travel = { x: direction.x * range, y: direction.y * range };
        follow(beam.kind, muzzle, travel, BEAM.halfWidth);
      }
    }
    busy += beams.length || flight.shots.some(({ enemy }) => enemy) ? 1 : 0;
  }
  const attacks = (weapon: string) =>
    enemyEquipmentDefinition(4, boss.enemy!).hardpoints.flatMap((part) =>
      part.kind === "weapon" && part.fire.weapon === weapon ? [...(starts.get(part.id) ?? [])] : [],
    );
  return { attacks, closest, fired, missiles, share: busy / steps };
}

describe("Crossbow in a fight", () => {
  const { attacks, closest, fired, missiles, share } = fight(1);

  it("keeps every attack on the covered side, out of the clear lane", () => {
    expect(closest).toBeGreaterThan(0);
  });

  it("fires every weapon and keeps an attack under way for its share of the fight", () => {
    expect([...fired.keys()].sort()).toEqual(["bolt", "dot", "missile", "phaser"]);
    expect(share).toBeGreaterThanOrEqual(0.3);
  });

  it("spaces the missiles of its three mounts by their stagger", () => {
    expect(missiles.length).toBeGreaterThan(5);
    for (const [index, at] of missiles.slice(1).entries()) {
      expect(at - missiles[index]!).toBeGreaterThan(MOUNT_STAGGER.heavyMissile - 1.5 * STEP);
    }
  });

  it("keeps its hardest hits apart, Phasers and Heavy Missiles neither shutting the other out", () => {
    const [phasers, heavies] = [attacks("phaser"), attacks("heavyMissile")];
    const waits = (from: readonly number[], to: readonly number[]) =>
      from.flatMap((one) => to.filter((other) => other >= one).map((other) => other - one));
    const scattershots = attacks("scattershot").toSorted((one, other) => one - other);
    expect(scattershots.length).toBeGreaterThan(5);
    for (const [index, at] of scattershots.slice(1).entries()) {
      expect(at - scattershots[index]!).toBeGreaterThanOrEqual(1 - 1e-9);
    }
    expect(phasers.length).toBeGreaterThan(5);
    expect(heavies.length).toBeGreaterThan(5);
    expect(Math.min(...waits(heavies, phasers))).toBeGreaterThanOrEqual(1.5 - 1e-9);
    expect(Math.min(...waits(phasers, heavies))).toBeGreaterThanOrEqual(0.8 - 1e-9);
  });
});
