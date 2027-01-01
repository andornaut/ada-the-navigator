/**
 * Every boss's escorts (gameplay/ships.md "Boss escorts"): the opening group placed with it, the
 * waves it launches as its hull falls, and the survivors that leave and return with it.
 */
import { randomStream } from "@andornaut/game-kit/runtime/random";

import {
  BOSS_ESCORT_INTERCEPTORS,
  BOSS_ESCORT_KINDS,
  BOSS_ESCORTS,
  BOSS_WAVE_GRACE_SECONDS,
} from "../../data/bossEscorts.ts";
import { encounterTable } from "../../data/enemyCatalog.ts";
import { spacingRadius } from "../../data/enemySpacing.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { type EnemyState, holdHullFire, inBossMove } from "../ai/index.ts";
import { placementRadius } from "../asteroids.ts";
import { bossFights, inFormation } from "../bossPursuit.ts";
import { type Contact, hull, type Parts, partsReach, unionContact, worldParts } from "../convex.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { capHull, rebaseHullRecovery } from "../enemyHullRecovery.ts";
import { exclusionZoneRadius } from "../exclusionZones.ts";
import { frigateEscortStation, requiredFrigateEscortId } from "../frigateEscorts.ts";
import { liveEnemy, worldSyncFlightRegion } from "../geography.ts";
import { stationPopulationObjects } from "../hostileStations/index.ts";
import { stationFormationClear } from "../stations/formation/index.ts";
import type { FlightEvent, FlightState, SpaceObject } from "../types.ts";
import {
  flightEncounterSeed,
  flightWorldContext,
  worldDelta,
  worldDistance,
} from "../world/index.ts";
import { bossPlacementContext, combat, SCENERY } from "./flightShared.ts";
import { canonicalObject, clearOfExclusionZones, spawnEnemy } from "./placement.ts";

type EscortKind = (typeof BOSS_ESCORT_KINDS)[number];

/** The kinds of group `group` of a boss: 0 for its opening group, then its waves. */
function drawKinds(flight: FlightState, boss: string, group: number, count: number): EscortKind[] {
  const next = randomStream(flightEncounterSeed(flight), `boss-escorts:${boss}:${group}`);
  const table = encounterTable(flight.galaxy);
  const drawn: EscortKind[] = [];
  while (drawn.length < count) {
    const full = drawn.filter((kind) => kind === "interceptor").length >= BOSS_ESCORT_INTERCEPTORS;
    const rows = BOSS_ESCORT_KINDS.filter((kind) => !(full && kind === "interceptor")).map(
      (kind) => ({ kind, weight: table.find((row) => row.archetype === kind)?.weight ?? 0 }),
    );
    let roll = next() * rows.reduce((sum, { weight }) => sum + weight, 0);
    drawn.push(rows.find(({ weight }) => (roll -= weight) < 0)!.kind);
  }
  return drawn;
}

/** An escort shares its boss's home and has no pack, so losses never make it flee. */
function createEscort(
  content: GameContent,
  flight: FlightState,
  boss: SpaceObject,
  index: number,
  kind: EscortKind,
  point: Vec,
  phase: number,
): SpaceObject {
  const id = requiredFrigateEscortId(boss.id, index);
  const escort = spawnEnemy(content, flight, kind, id, point, null, phase, boss.id);
  escort.enemy!.home = { ...boss.enemy!.home };
  escort.persistent = true;
  canonicalObject(flight, escort);
  return escort;
}

/** A boss's whole opening group on its escort stations. */
export function openingEscorts(
  content: GameContent,
  flight: FlightState,
  boss: SpaceObject,
): SpaceObject[] {
  const { initial } = BOSS_ESCORTS.get(boss.id)!;
  return drawKinds(flight, boss.id, 0, initial).map((kind, index) => {
    const phase = Math.PI / 2 + (2 * Math.PI * index) / initial;
    const station = frigateEscortStation(ROUTE_POSITION[flight.galaxy], boss, phase);
    return createEscort(content, flight, boss, index, kind, station, phase);
  });
}

/** Brings ships into the flight, with the pack counts of those that fly in one. */
export function enterFlight(
  content: GameContent,
  ships: readonly SpaceObject[],
  flight: FlightState,
): void {
  const sizes = combat(flight).initialPackSizes;
  for (const ship of ships) {
    // A boss carried from an earlier flight may come from an older save.
    capHull(flight.galaxy, ship);
    const { enemy } = ship;
    if (enemy?.packId) {
      sizes[enemy.packId] = (sizes[enemy.packId] ?? 0) + 1;
    }
  }
  flight.objects.push(...ships);
  worldSyncFlightRegion(flightWorldContext(flight), content, flight);
}

/** The opening escorts that fit round a boss where it stands. */
export function fittingEscorts(
  content: GameContent,
  flight: FlightState,
  boss: SpaceObject,
): SpaceObject[] {
  const placement = bossPlacementContext(content, flight);
  return openingEscorts(content, flight, boss).filter(
    (escort) =>
      clearOfExclusionZones(content, escort, flight) && stationFormationClear(placement, [escort]),
  );
}

/** Brings a newly placed boss into the flight with the opening escorts that fit round it. */
export function enterBoss(content: GameContent, boss: SpaceObject, flight: FlightState): void {
  enterFlight(content, [boss, ...fittingEscorts(content, flight, boss)], flight);
}

/** A living boss and its surviving escorts, ready to return in a later flight. */
export function leavingFormation(
  content: GameContent,
  flight: FlightState,
  id: string,
): { readonly actor: SpaceObject; readonly escorts: readonly SpaceObject[] } | null {
  const ships = stationPopulationObjects(flight).filter(
    (ship) => inFormation(id, ship) && liveEnemy(ship),
  );
  for (const ship of ships) {
    rebaseHullRecovery(content, flight, ship);
  }
  const actor = ships.find((ship) => ship.id === id);
  return actor ? { actor, escorts: ships.filter((ship) => ship !== actor) } : null;
}

/** Each drawn hull's convex outline on the world plane. Without hollows, no escort is caught in it. */
const ENVELOPES = new WeakMap<Parts, Parts>();

function envelopeOf(drawn: Parts): Parts {
  let envelope = ENVELOPES.get(drawn);
  if (!envelope) {
    envelope = [hull(worldParts(drawn).flat())];
    ENVELOPES.set(drawn, envelope);
  }
  return envelope;
}

/** Whether `other` is the boss `ship` escorts. */
export function escortsBoss(ship: SpaceObject, other: SpaceObject): boolean {
  return BOSS_ESCORTS.has(other.id) && ship.enemy?.escortOf === other.id;
}

/** An escort at `point` within `margin` of its boss's drawn hull: the contact pushes the escort. */
export function bossHullContact(
  flight: FlightState,
  boss: SpaceObject,
  escort: SpaceObject,
  point: Vec,
  margin = 0,
): Contact | null {
  const position = ROUTE_POSITION[flight.galaxy];
  const drawn = enemyPhysicalBody(position, boss.enemy!);
  const own = enemyPhysicalBody(position, escort.enemy!);
  if (!drawn || !own) {
    return null;
  }
  const radius = partsReach(worldParts(own)) + margin;
  const offset = worldDelta(flightWorldContext(flight), boss, point);
  if (Math.hypot(offset.x, offset.y) >= partsReach(worldParts(drawn)) + radius) {
    return null;
  }
  return unionContact(envelopeOf(drawn), offset, radius);
}

/** World units between a launching ship and the boss's hull. */
const LAUNCH_GAP = 1;
/** The places round the hull a ship tries when its own is blocked. */
const LAUNCH_BEARINGS = 24;

/**
 * Launches the boss's next wave once its hull has fallen to that wave's threshold. It waits while
 * a ship of the wave before is left, or the boss is off screen or not fighting.
 */
export function launchBossWave(
  content: GameContent,
  onScreen: (boss: EnemyState) => boolean,
  flight: FlightState,
  events: FlightEvent[],
): void {
  const boss = flight.objects.find(({ id }) => BOSS_ESCORTS.has(id));
  if (
    !boss?.enemy ||
    !liveEnemy(boss) ||
    boss.enemy.disabled ||
    !bossFights(boss) ||
    inBossMove(boss.enemy)
  ) {
    return;
  }
  const { enemy } = boss;
  const { initial, waves } = BOSS_ESCORTS.get(boss.id)!;
  const released = enemy.wavesReleased ?? 0;
  const wave = waves[released];
  if (
    !wave ||
    enemy.hp > wave.hull * enemyEquipmentDefinition(flight.galaxy, enemy).hp ||
    !onScreen(enemy)
  ) {
    return;
  }
  const first = waves.slice(0, released).reduce((sum, { ships }) => sum + ships, initial);
  // A save with a larger opening group can hold a live ship under one of this wave's own ids.
  const held = new Set(
    Array.from({ length: first + wave.ships - initial }, (_, index) =>
      requiredFrigateEscortId(boss.id, initial + index),
    ),
  );
  if (stationPopulationObjects(flight).some((ship) => held.has(ship.id) && liveEnemy(ship))) {
    return;
  }
  const position = ROUTE_POSITION[flight.galaxy];
  const world = flightWorldContext(flight);
  const { memberSpacing } = SPAWNER_POLICIES[flight.galaxy];
  const away = worldDelta(world, flight.player, boss);
  const bearing = Math.atan2(away.y, away.x);
  const kinds = drawKinds(flight, boss.id, released + 1, wave.ships);
  const launched = new Set<SpaceObject>();
  for (const [index, kind] of kinds.entries()) {
    const reach = spacingRadius(position, { archetype: kind });
    const range = spacingRadius(position, enemy) + reach + LAUNCH_GAP;
    const escort = createEscort(content, flight, boss, first + index, kind, boss, bearing);
    /** A place round the boss, moved out past any drawn hull that reaches beyond its range. */
    const at = (angle: number, across = 0): Vec => {
      const point = {
        x: boss.x + Math.cos(angle) * range - Math.sin(angle) * across,
        y: boss.y + Math.sin(angle) * range + Math.cos(angle) * across,
      };
      const contact = bossHullContact(flight, boss, escort, point, LAUNCH_GAP);
      return contact
        ? {
            x: point.x + contact.normal.x * contact.depth,
            y: point.y + contact.normal.y * contact.depth,
          }
        : point;
    };
    const clear = (point: Vec) =>
      worldDistance(world, flight.player, point) >= reach + 2 * content.tuning.flight.shipRadius &&
      flight.objects.every((object) => {
        const radius = object.enemy
          ? spacingRadius(position, object.enemy)
          : SCENERY.includes(object.kind)
            ? placementRadius(object)
            : exclusionZoneRadius(content, object);
        if (radius === null || object.hp <= 0) {
          return true;
        }
        // The ships of a wave may stand as close as the galaxy's member spacing.
        const gap = launched.has(object)
          ? Math.min(radius + reach, memberSpacing - LAUNCH_GAP)
          : radius + reach;
        return worldDistance(world, object, point) >= gap;
      });
    const place = at(bearing, (index - (kinds.length - 1) / 2) * memberSpacing);
    const edge = Array.from({ length: LAUNCH_BEARINGS }, (_, step) =>
      at(bearing + (step * 2 * Math.PI) / LAUNCH_BEARINGS),
    ).sort((a, b) => worldDistance(world, a, place) - worldDistance(world, b, place));
    const start = [place, ...edge].find(clear) ?? place;
    Object.assign(escort, start);
    escort.enemy!.position = { ...start };
    canonicalObject(flight, escort);
    holdHullFire(
      enemyEquipmentDefinition(flight.galaxy, escort.enemy!),
      BOSS_WAVE_GRACE_SECONDS,
      escort.enemy!,
    );
    launched.add(escort);
    flight.objects.push(escort);
  }
  enemy.wavesReleased = released + 1;
  events.push({ id: boss.id, type: "bossWaveLaunched", wave: released + 1 });
}
