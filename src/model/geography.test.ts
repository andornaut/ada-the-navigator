import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { RESPAWN_RADIUS } from "../data/ranges.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { scenarioStages } from "../testing/stages.ts";
import { createEnemy } from "./ai/index.ts";
import {
  activateRouteEncounter,
  createFlight,
  ensureDestination,
  ensureRouteEncounter,
  ensureStation,
  routeBlocked,
  stepFlight,
  syncFlightRegion,
  teleport,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  activateFlightRegion,
  ACTIVE_CHUNK_RADIUS,
  archivedObjectIds,
  persistentObject,
  worldActivateFlightRegion,
  worldRecordObjectRemoval,
  worldSyncFlightRegion,
} from "./geography.ts";
import { flightStationContext, stationById, worldStationById } from "./stations/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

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
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function empty(): FlightState {
  const flight = createFlight(CONTENT, 1, 173, progress);
  flight.objects = [];
  return flight;
}
function enemy(
  id: string,
  x: number,
  archetype: "swarm" | "frigate" | "capital" = "swarm",
  packId: string | null = null,
): SpaceObject {
  const point = { x, y: 100 };
  const definition = enemyCatalog[archetype];
  return {
    ...point,
    enemy: createEnemy(definition, { archetype, id, packId, phase: 0.2 }, point),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
  };
}
function retained(flight: FlightState): SpaceObject[] {
  return [
    ...flight.objects,
    ...Object.values(flight.world.notables).filter(
      (object): object is SpaceObject => object !== null,
    ),
  ];
}

describe("regenerating ordinary chunks and persistent notables", () => {
  it.each([
    ["station:1,0", false],
    ["station:1,0", true],
  ] as const)(
    "regenerates untouched %s after save/Continue (previous archive=%s)",
    (id, archived) => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.prologueSeen = true;
      model.startGalaxy(1);
      model.state.dialogue = null;
      const flight = model.state.flight!;
      const site = worldStationById(flightStationContext(flight), ECONOMY, 1, id)!;
      flight.player = { x: site.x, y: site.y };
      const station = ensureStation(CONTENT, id, flight)!;
      model.step(1 / 60, idle);
      model.interact();
      expect(model.state.docked).toBe(id);
      const visits = model.state.progress[1].greetings[id];
      const expected = structuredClone(station);
      model.undock();
      flight.player = {
        x: site.x + CONTENT.tuning.chunkSize * (ACTIVE_CHUNK_RADIUS + 2),
        y: site.y,
      };
      worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
      expect(flight.objects.some((object) => object.id === id)).toBe(false);
      expect(flight.world.notables).not.toHaveProperty(id);
      // A prior save can already contain the canonical object from the former archive policy.
      if (archived) {
        flight.world.notables[id] = structuredClone(expected);
      }
      const loaded = relaunch(CONTENT, model.save());
      expect(loaded.state.progress[1].stations).toContain(id);
      expect(loaded.state.progress[1].greetings[id]).toBe(visits);
      expect(ensureStation(CONTENT, id, loaded.state.flight!)).toEqual(expected);
      expect(loaded.state.progress[1].greetings[id]).toBe(visits);
      expect(loaded.state.flight!.world.notables).not.toHaveProperty(id);
      loaded.state.economy.stardust = 50;
      expect(loaded.teleport(id)).toBe(true);
      loaded.interact();
      expect(loaded.state.docked).toBe(id);
      expect(loaded.state.progress[1].greetings[id]).toBe(visits! + 1);
      loaded.undock();
      loaded.state.flight!.player = { ...flight.player };
      worldSyncFlightRegion(
        flightWorldContext(loaded.state.flight!),
        CONTENT,
        loaded.state.flight!,
      );
      expect(loaded.state.flight!.world.notables).not.toHaveProperty(id);
    },
  );

  it("retains an explicitly persistent or modified seeded station", () => {
    for (const modification of [{ persistent: true }, { hp: 2 }]) {
      const flight = empty();
      const site = stationById(ECONOMY, 1, "station:1,0")!;
      const station = ensureStation(CONTENT, site.id, flight)!;
      Object.assign(station, modification);
      flight.player = {
        x: site.x + CONTENT.tuning.chunkSize * (ACTIVE_CHUNK_RADIUS + 2),
        y: site.y,
      };
      syncFlightRegion(CONTENT, flight);
      expect(flight.world.notables[site.id]).toEqual(station);
    }
  });

  describe("bounds ordinary objects, active chunk keys and pack metadata over long travel", () => {
    const stage = scenarioStages();
    let flight: FlightState;
    const sizes: number[] = [];
    const worldSizes: number[] = [];
    // Each stage continues the jumps from where the previous stage stopped.
    const travel = (last: number) => {
      for (let index = sizes.length + 1; index <= last; index++) {
        flight.player = { x: index * 4096, y: 0 };
        stepFlight(CONTENT, 0.001, idle, flight);
        expect(flight.chunks.length).toBeLessThanOrEqual((ACTIVE_CHUNK_RADIUS * 2 + 1) ** 2);
        expect(flight.objects.length).toBeLessThan(250);
        expect(Object.keys(flight.combat?.initialPackSizes ?? {}).length).toBeLessThan(12);
        expect(flight.world.notables).toEqual({});
        expect(flight.shots.every((shot) => shot.life > 0)).toBe(true);
        sizes.push(JSON.stringify(flight).length);
        // Live volleys have independent lifetimes; world-history growth excludes their payload.
        worldSizes.push(JSON.stringify({ ...flight, shots: [] }).length);
      }
      expect(sizes).toHaveLength(last);
    };

    stage("stays bounded over the first 30 jumps", () => {
      flight = empty();
      travel(30);
    });
    stage("stays bounded over jumps 31 to 60", () => travel(60));
    stage("stays bounded over jumps 61 to 90", () => travel(90));
    stage("stays bounded over jumps 91 to 120", () => travel(120));
    stage("stays bounded over jumps 121 to 150 without world-history growth", () => {
      travel(150);
      expect(Math.max(...sizes)).toBeLessThan(100000);
      expect(Math.max(...worldSizes.slice(100))).toBeLessThan(
        Math.max(...worldSizes.slice(0, 50)) + 20000,
      );
      expect(Object.hasOwn(flight, "dormant")).toBe(false);
      expect(Object.hasOwn(flight, "exploredChunks")).toBe(false);
    });
  });

  it("recreates ordinary template scenery and pickups after leaving retention range", () => {
    const flight = createFlight(CONTENT, 1, 173, progress);
    const original = flight.objects.filter(
      (object) => /^(rock|rock-feature|chunk):0,0:/.test(object.id) && !persistentObject(object),
    );
    expect(original.length).toBeGreaterThan(0);
    const ids = new Set(original.map((object) => object.id));
    const expected = structuredClone(original);
    flight.objects = flight.objects.filter((object) => !ids.has(object.id));
    const interrupted = JSON.parse(JSON.stringify(flight)) as FlightState;
    stepFlight(CONTENT, 0.001, idle, interrupted);
    expect(interrupted.objects.some((object) => ids.has(object.id))).toBe(false);
    flight.player = { x: 12000, y: 0 };
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(flight.chunks).not.toContain("0,0");
    expect(flight.world.notables).toEqual({});
    flight.player = { x: 0, y: 0 };
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(flight.objects.filter((object) => ids.has(object.id))).toEqual(expected);
  });

  it("preserves important HP, parts and cooldowns, settling its chase, while discarding far trash", () => {
    const flight = empty();
    const notable = enemy("frigate", 100, "frigate");
    notable.enemy!.hardpoints[0]!.hp = 1;
    notable.enemy!.hardpoints[1]!.cooldown = 0.75;
    notable.enemy!.fleeing = true;
    notable.enemy!.lastSeen = { x: 50, y: 75 };
    notable.enemy!.pursuitSeconds = 1.2;
    const trash = enemy("trash", 100, "swarm");
    flight.objects.push(notable, trash);
    // Streaming out mid-chase stores it settled at home, its damage and clocks kept.
    notable.enemy!.fleeing = false;
    notable.enemy!.engaged = true;
    const expected = structuredClone(notable);
    Object.assign(expected.enemy!, {
      engaged: false,
      heading: null,
      hullRecovery: {
        readyAt: flight.time + CONTENT.tuning.shieldRechargeDelay,
        updatedAt: flight.time,
      },
      lastSeen: null,
      lastSeenAge: 0,
      position: { ...expected.enemy!.home },
      pursuitSeconds: 0,
      velocity: { x: 0, y: 0 },
    });
    Object.assign(expected, expected.enemy!.home);
    flight.player = { x: 12000, y: 0 };
    syncFlightRegion(CONTENT, flight);
    expect(flight.world.notables[notable.id]).toEqual(expected);
    expect(flight.world.notables).not.toHaveProperty(trash.id);
    expect(archivedObjectIds(flight).has(trash.id)).toBe(true);
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(flight.world.notables[notable.id]).toEqual(expected);
    flight.player = { x: 0, y: 0 };
    syncFlightRegion(CONTENT, flight);
    expected.enemy!.hullRecovery!.updatedAt = flight.time;
    expect(flight.objects.find((object) => object.id === notable.id)).toEqual(expected);
    expect(flight.world.notables).not.toHaveProperty(notable.id);
    expect(flight.objects.some((object) => object.id === trash.id)).toBe(false);
  });

  it("records defeated notable tombstones before filtering and never respawns their guards", () => {
    const flight = empty();
    const destination = ensureDestination(CONTENT, "growers", flight);
    // The site admits the complete frigate formation.
    Object.assign(destination, { x: 10000, y: 10000 });
    const guard = ensureRouteEncounter(CONTENT, destination.id, flight)!;
    expect(guard).not.toBeNull();
    flight.player = { x: guard.x, y: guard.y };
    guard.enemy!.hp = 0;
    expect(stepFlight(CONTENT, 0.001, idle, flight)).toContainEqual({
      id: guard.id,
      type: "enemyDestroyed",
    });
    expect(flight.world.notables[guard.id]).toBeNull();
    expect(routeBlocked(destination.id, flight)).toBe(false);
    flight.player = { x: 12000, y: 0 };
    stepFlight(CONTENT, 0.001, idle, flight);
    flight.player = { x: destination.x, y: destination.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(ensureRouteEncounter(CONTENT, destination.id, flight)).toBeNull();
    expect(retained(flight).some((object) => object.id === guard.id)).toBe(false);
    expect(flight.world.notables[guard.id]).toBeNull();
  });

  it("streams an ambient pack out together, never as a combat loss", () => {
    const flight = empty();
    const near = enemy("near", 300, "swarm", "pack");
    const far = enemy("far", 5000, "swarm", "pack");
    flight.objects.push(near, far);
    flight.combat = { initialPackSizes: { pack: 2 }, routeEncounters: [] };
    const events = stepFlight(CONTENT, 0.001, idle, flight);
    expect(events).not.toContainEqual({ id: near.id, type: "enemyDestroyed" });
    expect(events).not.toContainEqual({ id: far.id, type: "enemyDestroyed" });
    expect(near.enemy!.fleeing).toBe(false);
    // The near member keeps its far packmate loaded.
    expect(flight.objects).toContain(far);
    expect(flight.combat.initialPackSizes.pack).toBe(2);
    expect(flight.combat.unloadedPackMembers).toBeUndefined();
    expect(flight.world.notables).not.toHaveProperty(far.id);
    flight.player = { x: 12000, y: 0 };
    syncFlightRegion(CONTENT, flight);
    expect(flight.combat.initialPackSizes).not.toHaveProperty("pack");
  });

  it("keeps projectiles single-owned and finite while ordinary moving debris is discarded", () => {
    const flight = empty();
    const boundary = (ACTIVE_CHUNK_RADIUS + 1) * CONTENT.tuning.chunkSize;
    flight.objects.push({
      hp: 4,
      id: "debris",
      kind: "debris",
      radius: 10,
      velocity: { x: 180, y: 0 },
      x: boundary - 1,
      y: 0,
    });
    flight.shots.push({
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "finite",
      life: 0.05,
      piercing: false,
      velocity: { x: 100, y: 0 },
      x: 9000,
      y: 0,
    });
    stepFlight(CONTENT, 0.01, idle, flight);
    expect(retained(flight).some((object) => object.id === "debris")).toBe(false);
    expect(flight.shots).toHaveLength(1);
    stepFlight(CONTENT, 0.1, idle, flight);
    expect(flight.shots).toHaveLength(0);
    expect(flight.world.notables).toEqual({});
  });

  it("retains quest objects and explicit persistence markers beyond the ordinary window", () => {
    const flight = empty();
    const destination = ensureDestination(CONTENT, "growers", flight);
    // The site admits the complete frigate formation.
    Object.assign(destination, { x: 10000, y: 10000 });
    const guard = ensureRouteEncounter(CONTENT, destination.id, flight)!;
    expect(guard).not.toBeNull();
    guard.enemy!.hardpoints[0]!.hp = 1;
    const npc: SpaceObject = {
      hp: 1,
      id: "interacted",
      kind: "rock",
      persistent: true,
      radius: 10,
      x: 100,
      y: 100,
    };
    const whale: SpaceObject = {
      hp: 2,
      id: "whale-debris:0",
      kind: "debris",
      radius: 10,
      x: 200,
      y: 200,
    };
    flight.objects.push(npc, whale);
    const expected = structuredClone(guard);
    flight.player = { x: 12000, y: 0 };
    syncFlightRegion(CONTENT, flight);
    expect(flight.objects).toContain(destination);
    expect(flight.objects).toContain(whale);
    expect(flight.world.notables[npc.id]).toEqual(npc);
    expect(routeBlocked(destination.id, flight)).toBe(true);
    expect(ensureRouteEncounter(CONTENT, destination.id, flight)).toBeNull();
    activateRouteEncounter(CONTENT, destination.id, flight);
    expect(flight.objects.find((object) => object.id === guard.id)).toEqual(expected);
    syncFlightRegion(CONTENT, flight);
    flight.dangerFor = 0;
    expect(teleport(CONTENT, destination.id, flight)).toBe(true);
    expect(routeBlocked(destination.id, flight)).toBe(true);
    expect(flight.objects.filter((object) => object.id === guard.id)).toHaveLength(1);
    const shield = flight.shield;
    stepFlight(CONTENT, 0.01, idle, flight);
    expect(flight.shield).toBeGreaterThanOrEqual(shield);
    expect(flight.dangerFor).toBe(0);
  });

  it("preserves exact active and notable state through interrupted saves, without a second canonical copy", () => {
    const flight = empty();
    flight.objects.push(enemy("notable", 9000, "capital"), enemy("active", 400));
    syncFlightRegion(CONTENT, flight);
    flight.cargo = 300;
    flight.ownedWeapons = ["rapidMissile"];
    flight.weapon = "rapidMissile";
    const resumed = JSON.parse(JSON.stringify(flight)) as FlightState;
    const input = { ...idle, aim: { x: 1, y: 0 }, move: { x: 0, y: 1 } };
    expect(stepFlight(CONTENT, 0.2, input, resumed)).toEqual(
      stepFlight(CONTENT, 0.2, input, flight),
    );
    expect(resumed).toEqual(flight);
    for (const id of Object.keys(flight.world.notables)) {
      expect(flight.objects.some((object) => object.id === id)).toBe(false);
    }
  });
});

it("wakes every same-route notable before translation without duplicating ownership", () => {
  const flight = empty();
  const guards = [9000, 9300, 15000].map((x, index) => {
    const object = enemy(`guard-${index}`, x, "frigate");
    object.routeId = "growers";
    object.enemy!.hardpoints[0]!.hp = index + 1;
    object.enemy!.hardpoints[1]!.cooldown = index + 0.25;
    return object;
  });
  flight.objects.push(...guards);
  syncFlightRegion(CONTENT, flight);
  const resumed = JSON.parse(JSON.stringify(flight)) as FlightState;
  activateFlightRegion(CONTENT, guards[0]!, resumed);
  expect(resumed.objects.filter((object) => object.routeId === "growers")).toHaveLength(2);
  resumed.objects = resumed.objects.filter((object) => object.routeId !== "growers");
  expect(routeBlocked("growers", resumed)).toBe(true);
  // Restore the complete snapshot for explicit all-guard relocation.
  const relocating = JSON.parse(JSON.stringify(flight)) as FlightState;
  activateRouteEncounter(CONTENT, "growers", relocating);
  expect(relocating.objects.filter((object) => object.routeId === "growers")).toHaveLength(3);
  expect(relocating.world.notables).toEqual({});
  for (const expected of guards) {
    expect(relocating.objects.find((object) => object.id === expected.id)).toEqual(expected);
  }
});

it("keeps mutable returned guards canonical until outer compaction and preserves their latest edits", () => {
  const flight = empty();
  flight.galaxy = 3;
  flight.objects.push({
    hp: 1,
    id: "growers",
    kind: "destination",
    radius: 30,
    x: 10000,
    y: 10000,
  });
  const guard = ensureRouteEncounter(CONTENT, "growers", flight)!;
  expect(flight.objects).toContain(guard);
  guard.enemy!.hardpoints[0]!.hp = 2;
  guard.enemy!.hardpoints[1]!.cooldown = 0.7;
  guard.x += 400;
  guard.enemy!.home.x += 400;
  guard.enemy!.position.x += 400;
  const expected = structuredClone(guard);
  expect(ensureRouteEncounter(CONTENT, "growers", flight)).toBe(guard);
  syncFlightRegion(CONTENT, flight);
  expect(flight.world.notables[guard.id]).toEqual(expected);
  activateRouteEncounter(CONTENT, "growers", flight);
  expect(flight.objects.find((object) => object.id === guard.id)).toEqual(expected);
});

it("retains every encountered notable instead of claiming constant total save size", () => {
  const flight = empty();
  const before = JSON.stringify(flight).length;
  const encounters = Array.from({ length: 8 }, (_, index) =>
    enemy(`notable-${index}`, (index + 20) * 4096, "capital"),
  );
  flight.objects.push(...encounters);
  syncFlightRegion(CONTENT, flight);
  expect(Object.keys(flight.world.notables)).toHaveLength(8);
  for (const object of encounters) {
    expect(flight.world.notables[object.id]).toEqual(object);
  }
  expect(JSON.stringify(flight).length).toBeGreaterThan(before);
  activateFlightRegion(CONTENT, encounters[0]!, flight);
  expect(flight.objects.filter((object) => object.id.startsWith("notable-"))).toHaveLength(1);
  expect(Object.keys(flight.world.notables)).toHaveLength(7);
});

describe("region key cache", () => {
  const notable = (id: string, x: number, y = 0): SpaceObject => ({
    hp: 1,
    id,
    kind: "pickup",
    persistent: true,
    radius: 5,
    x,
    y,
  });

  it("reads replaced dormant state and tombstones within the same cached neighbourhood", () => {
    const flight = empty();
    worldActivateFlightRegion({}, CONTENT, flight.player, flight);
    const actor = notable("new-dormant", 0);
    flight.world = { ...flight.world, notables: { [actor.id]: actor } };
    worldActivateFlightRegion({}, CONTENT, flight.player, flight);
    expect(flight.objects).toEqual([actor]);
    expect(flight.world.notables).toEqual({});
    flight.objects = [];
    worldRecordObjectRemoval({}, CONTENT, actor, flight);
    worldActivateFlightRegion({}, CONTENT, flight.player, flight);
    expect(flight.objects).toEqual([]);
    expect(flight.world.notables).toEqual({ [actor.id]: null });
  });

  it("invalidates keys when the centre cell, pitch or explicit topology changes", () => {
    const flight = empty();
    const size = CONTENT.tuning.chunkSize;
    const far = notable("far", size * 12);
    flight.world = { ...flight.world, notables: { [far.id]: far } };
    worldActivateFlightRegion({}, CONTENT, { x: 0, y: 0 }, flight);
    expect(flight.objects).toEqual([]);
    worldActivateFlightRegion({}, CONTENT, far, flight);
    expect(flight.objects).toEqual([far]);
    flight.objects = [];
    // Retained notables return within the respawn radius, whatever the grid's pitch.
    const edge = notable("edge", RESPAWN_RADIUS + 10);
    flight.world = { ...flight.world, notables: { [edge.id]: edge } };
    worldActivateFlightRegion({}, CONTENT, { x: 0, y: 0 }, flight);
    expect(flight.objects).toEqual([]);
    const wider = { ...CONTENT, tuning: { ...CONTENT.tuning, chunkSize: size * 2 } };
    // New world index matches the changed grid, as after a world restoration.
    flight.world = structuredClone(flight.world);
    worldActivateFlightRegion({}, wider, { x: 0, y: 0 }, flight);
    expect(flight.objects).toEqual([]);
    worldActivateFlightRegion({}, wider, { x: 20, y: 0 }, flight);
    expect(flight.objects).toEqual([edge]);
    flight.objects = [];
    const wrapped = notable("wrapped", size * 15);
    flight.world = { ...flight.world, notables: { [wrapped.id]: wrapped } };
    worldActivateFlightRegion({}, CONTENT, { x: 0, y: 0 }, flight);
    expect(flight.objects).toEqual([]);
    worldActivateFlightRegion({ worldSide: size * 16 }, CONTENT, { x: 0, y: 0 }, flight);
    expect(flight.objects).toEqual([wrapped]);
  });

  it("preserves no-op chunk identity but rejects invalid keys and prunes distant cells", () => {
    const flight = empty();
    flight.chunks = ["0,0", "1,0"];
    const before = flight.chunks;
    worldSyncFlightRegion({}, CONTENT, flight);
    expect(flight.chunks).toBe(before);
    flight.chunks = ["0,0", "01,0", "bad", "100,100", "1,0"];
    const dirty = flight.chunks;
    worldSyncFlightRegion({}, CONTENT, flight);
    expect(flight.chunks).not.toBe(dirty);
    expect(flight.chunks).toEqual(["0,0", "1,0"]);
  });

  it("keeps wrapped key order and first occurrences while normalizing duplicates", () => {
    const flight = empty();
    flight.chunks = ["0,0", "16,0", "-1,0", "15,0"];
    const context = { worldSide: CONTENT.tuning.chunkSize * 16 };
    worldSyncFlightRegion(context, CONTENT, flight);
    expect(flight.chunks).toEqual(["0,0", "-1,0"]);
    const normalized = flight.chunks;
    worldSyncFlightRegion(context, CONTENT, flight);
    expect(flight.chunks).toBe(normalized);
  });
});
