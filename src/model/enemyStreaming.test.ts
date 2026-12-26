import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { type EnemyArchetype, enemyDefinition } from "../data/enemyCatalog.ts";
import {
  DESTINATION_EXCLUSION_RADIUS,
  enemyPerception,
  PACK_ALERT_RADIUS,
  RESPAWN_RADIUS,
  SIMULATION_RADIUS,
  TALK_RANGE,
} from "../data/ranges.ts";
import { SCREEN } from "../data/screen.ts";
import { SPAWNER_POLICIES } from "../data/spawnerCatalog.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { protectAda } from "../testing/arrivalGrace.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { gameAreaPoint } from "./edgeMarkers.ts";
import { exclusionZoneRadius } from "./exclusionZones.ts";
import {
  createFlight,
  ensureDestinationAt,
  OFFSCREEN_STEP_SECONDS,
  spawnChapterEnemy,
  stepFlight,
  useEncounterRandom,
} from "./flight/index.ts";
import { generate } from "./flight/worldGeneration.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  retainedRouteBlocked,
  worldRecordObjectRemoval,
  worldSyncFlightRegion,
} from "./geography.ts";
import { worldSpawnerStage } from "./spawn/encounters/index.ts";
import type { FlightInput, FlightState, SpaceObject } from "./types.ts";
import {
  flightEncounterSeed,
  flightWorldContext,
  periodicWorldGrid,
  worldCellKey,
  worldCellsNear,
  worldDistance,
} from "./world/index.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** An emptied flight, in Sunflower unless named, with no scenery to block sight. */
function emptyFlight(player: Vec = { x: 0, y: 0 }, galaxy: GalaxyNumber = 1): FlightState {
  const flight = createFlight(CONTENT, galaxy, 7, { known: [] });
  flight.objects = [];
  flight.world = { notables: {}, version: 1 };
  flight.player = player;
  // The chunks around Ada count as generated, so no rock loads there.
  const grid = periodicWorldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
  flight.chunks = [...worldCellsNear(grid, SIMULATION_RADIUS, flight.player)].map((cell) =>
    worldCellKey(grid, cell),
  );
  return flight;
}

/** An ambient enemy, as an encounter roll places it, at `at`. */
function ambient(
  flight: FlightState,
  id: string,
  at: Vec,
  packId: string | null = null,
  archetype: EnemyArchetype = "fighter",
): SpaceObject {
  const definition = enemyDefinition(flight.galaxy, archetype, id);
  const object: SpaceObject = {
    enemy: createEnemy(definition, { archetype, id, packId, phase: 0 }, at),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: 10,
    x: at.x,
    y: at.y,
  };
  if (archetype === "frigate" || archetype === "capital" || archetype === "platform") {
    object.persistent = false;
  }
  flight.objects.push(object);
  if (packId) {
    const combat = (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
    combat.initialPackSizes[packId] = (combat.initialPackSizes[packId] ?? 0) + 1;
  }
  return object;
}

const sync = (flight: FlightState) =>
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
const loaded = (flight: FlightState, id: string) => flight.objects.some((o) => o.id === id);
const identify = (flight: FlightState, ids: readonly string[]) => {
  flight.markerActors = {
    encounterSeed: flightEncounterSeed(flight),
    knowledge: Object.fromEntries(ids.map((id) => [id, "identified" as const])),
  };
};

describe("streaming at the simulation radius", () => {
  it("keeps ambient enemies within a 2560 circle and despawns them beyond it", () => {
    const flight = emptyFlight();
    const diagonal = (distance: number) => ({ x: distance / Math.SQRT2, y: distance / Math.SQRT2 });
    ambient(flight, "inside", diagonal(SIMULATION_RADIUS - 5));
    ambient(flight, "outside", diagonal(SIMULATION_RADIUS + 5));
    // The former 3-chunk square kept both; the circle keeps only the nearer.
    ambient(flight, "east", { x: SIMULATION_RADIUS - 5, y: 0 });
    sync(flight);
    expect(flight.objects.map(({ id }) => id).sort()).toEqual(["east", "inside"]);
    expect(flight.world.notables).toEqual({});
  });

  it("despawns an ambient pack together, with no casualty record or marker knowledge", () => {
    const flight = emptyFlight();
    const near = ambient(flight, "pack:a:0", { x: 2000, y: 0 }, "pack:a");
    const far = ambient(flight, "pack:a:1", { x: 2700, y: 0 }, "pack:a");
    identify(flight, [near.id, far.id]);
    sync(flight);
    expect(loaded(flight, far.id)).toBe(true);
    near.x = 2600;
    sync(flight);
    expect(flight.objects).toEqual([]);
    expect(flight.world.notables).toEqual({});
    expect(flight.markerActors!.knowledge).toEqual({});
    expect(flight.combat!.initialPackSizes).toEqual({});
    expect(flight.combat!.unloadedPackMembers).toBeUndefined();
  });

  it("leaves no tombstone or knowledge for a destroyed ambient enemy, but keeps a guard's", () => {
    const flight = emptyFlight();
    const fighter = ambient(flight, "pack:b:0", { x: 500, y: 0 }, "pack:b");
    const guard = spawnChapterEnemy(CONTENT, "frigate", "guard", { x: 900, y: 0 }, flight, {
      routeId: "quest",
    })!;
    identify(flight, [fighter.id, guard.id]);
    for (const object of [fighter, guard]) {
      object.hp = 0;
      worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, object, flight);
    }
    expect(flight.world.notables).toEqual({ guard: null });
    expect(flight.markerActors!.knowledge).toEqual({ guard: "identified" });
  });

  it("retains guards, bosses, hunting packs, stations, salvage outcomes and their escorts", () => {
    const flight = emptyFlight();
    const at = { x: SIMULATION_RADIUS + 400, y: 0 };
    const guard = spawnChapterEnemy(CONTENT, "frigate", "guard", at, flight, { routeId: "quest" })!;
    const hunter = spawnChapterEnemy(CONTENT, "fighter", "hunter", { x: at.x, y: 300 }, flight, {
      packId: "hunt",
    })!;
    const hulk = ambient(flight, "pack:c:0", { x: at.x, y: 600 }, "pack:c", "frigate");
    hulk.enemy!.disabled = true;
    const escort = ambient(flight, "pack:c:escorts:0", { x: at.x, y: 700 }, "pack:c:escorts");
    escort.enemy!.escortOf = hulk.id;
    const platform = ambient(flight, "platform:ore:1,1", { x: at.x, y: -300 }, null, "platform");
    // The route frigate's own escorts are retained with it.
    const retained = flight.objects
      .filter((object) => object !== platform)
      .map(({ id }) => id)
      .sort();
    expect(retained).toEqual(expect.arrayContaining([escort.id, guard.id, hulk.id, hunter.id]));
    sync(flight);
    expect(flight.objects).toEqual([]);
    expect(Object.keys(flight.world.notables).sort()).toEqual(retained);
    expect(platform.persistent).toBe(false);
    // A retained route guard still blocks its route while it is unloaded.
    expect(retainedRouteBlocked("quest", flight)).toBe(true);
    // They return within the respawn radius, not before.
    flight.player = { x: at.x - RESPAWN_RADIUS - 10, y: 0 };
    sync(flight);
    expect(loaded(flight, guard.id)).toBe(false);
    flight.player = { x: at.x - RESPAWN_RADIUS + 10, y: 0 };
    sync(flight);
    expect(loaded(flight, guard.id)).toBe(true);
  });

  it("stores a ship that streams out mid-chase settled at home", () => {
    const flight = emptyFlight();
    const guard = spawnChapterEnemy(CONTENT, "frigate", "guard", { x: 3000, y: 0 }, flight, {
      home: { x: 6000, y: 0 },
      routeId: "quest",
    })!;
    Object.assign(guard.enemy!, {
      engaged: true,
      foughtAt: 3,
      hitAt: 2.5,
      home: { x: 6000, y: 0 },
      lastSeen: { x: 100, y: 0 },
      lastSeenAge: 2,
      pursuitSeconds: 12,
      returnSeconds: 1,
      returning: true,
      velocity: { x: -90, y: 0 },
    });
    sync(flight);
    const stored = flight.world.notables[guard.id]!;
    expect(stored).toMatchObject({ x: 6000, y: 0 });
    expect(stored.enemy).toMatchObject({
      engaged: false,
      lastSeen: null,
      lastSeenAge: 0,
      position: { x: 6000, y: 0 },
      pursuitSeconds: 0,
      returning: false,
      velocity: { x: 0, y: 0 },
    });
    expect(stored.enemy!.foughtAt).toBeUndefined();
    expect(stored.enemy!.hitAt).toBeUndefined();
    expect(stored.enemy!.returnSeconds).toBe(0);
  });
});

describe("ambient encounter rolls", () => {
  /** A seeded source the test pins in place of entropy. */
  const pinned = (seed: number) => randomStream(seed, "encounters");

  // Sample the same encounter lattice through generation and region sync, without running
  // steering, combat and debris simulation between samples.
  function sampleRegions(flight: FlightState, count: number, inspect: () => void) {
    const start = { ...flight.player };
    for (let index = 0; index < count; index++) {
      flight.player = { x: start.x + index * 200, y: start.y + index * 40 };
      sync(flight);
      generate(CONTENT, flight.player, false, flight);
      inspect();
    }
  }

  const tick = (flight: FlightState) => stepFlight(CONTENT, 1 / 60, idle, flight);

  it("never places a rolled group within Ada's view", () => {
    const flight = createFlight(CONTENT, 5, 23, { known: [] });
    useEncounterRandom(flight, pinned(5));
    // The farthest world point the 720x360 game area shows, by its isometric projection.
    const corner = (x: number, y: number) => {
      const centre = gameAreaPoint({ x: 0, y: 0 }, { x: 0, y: 0 });
      // Inverse of gameAreaPoint: x - y = sx, x + y = 2 sy.
      const sx = x - centre.x;
      const sy = 2 * (y - centre.y);
      return Math.hypot((sx + sy) / 2, (sy - sx) / 2);
    };
    const view = Math.max(
      corner(0, 0),
      corner(SCREEN.width, 0),
      corner(0, SCREEN.height),
      corner(SCREEN.width, SCREEN.height),
    );
    const seen = new Set(flight.objects.map(({ id }) => id));
    let rolled = 0;
    // Inspect each newly rolled pack at the sample that admitted it.
    sampleRegions(flight, 90, () => {
      for (const object of flight.objects) {
        if (object.kind === "enemy" && !seen.has(object.id)) {
          seen.add(object.id);
          rolled++;
          const reach = worldDistance(flightWorldContext(flight), object, flight.player);
          expect(reach).toBeGreaterThan(view + object.radius);
        }
      }
    });
    expect(rolled).toBeGreaterThan(0);
  }, 120_000);

  it("keeps notables and marker knowledge flat over a long flight through many packs", () => {
    const flight = createFlight(CONTENT, 5, 11, { known: [] });
    useEncounterRandom(flight, pinned(11));
    const sizes: number[] = [];
    const ids = new Set<string>();
    sampleRegions(flight, 360, () => {
      // Every loaded enemy is identified, as if it had been drawn on screen.
      const enemies = flight.objects.filter((object) => object.kind === "enemy");
      enemies.forEach(({ id }) => ids.add(id));
      flight.markerActors = {
        encounterSeed: flightEncounterSeed(flight),
        knowledge: {
          ...flight.markerActors?.knowledge,
          ...Object.fromEntries(enemies.map(({ id }) => [id, "identified" as const])),
        },
      };
      sizes.push(Object.keys(flight.world.notables).length);
      // No ambient enemy is ever retained.
      for (const notable of Object.values(flight.world.notables)) {
        expect(notable?.kind !== "enemy" || notable.persistent === true).toBe(true);
      }
      for (const id of Object.keys(flight.markerActors.knowledge)) {
        expect(loaded(flight, id)).toBe(true);
      }
    });
    // Many packs came and went, yet only loaded actors keep knowledge and nothing piles up.
    expect(ids.size).toBeGreaterThan(20);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(10);
    expect(Object.keys(flight.encounterCells ?? {}).length).toBeLessThan(40);
  }, 240_000);

  it("despawns an ambient pack and deterministically re-rolls its cell on return", () => {
    const visit = () => {
      const flight = createFlight(CONTENT, 5, 23, { known: [] });
      // This stream places a pack in cell (10, 3) on both visits.
      useEncounterRandom(flight, pinned(14));
      flight.player = { x: 15_000, y: 3000 };
      tick(flight);
      const [cell, pack] = Object.entries(flight.encounterCells ?? {}).find(
        ([, value]) => value !== null,
      )!;
      expect(pack).toMatch(/^pack:/);
      const home = { ...flight.player };
      flight.player = { x: home.x + 20_000, y: home.y };
      tick(flight);
      expect(flight.encounterCells?.[cell]).toBeUndefined();
      expect(flight.objects.some((object) => object.enemy?.packId === pack)).toBe(false);
      flight.player = home;
      tick(flight);
      expect(flight.encounterCells?.[cell]).toMatch(/^pack:/);
      expect(flight.encounterCells?.[cell]).not.toBe(pack);
      return JSON.stringify(flight);
    };
    expect(visit()).toBe(visit());
  });

  it("round-trips loaded ambient enemies and rolled cells through save and Continue", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    game.startGalaxy(1);
    const saved = game.saveDocument();
    const flight = saved.flight!;
    useEncounterRandom(flight, pinned(4));
    flight.player = { x: 12_000, y: -4000 };
    for (let sample = 0; sample < 32; sample++) {
      tick(flight);
      if (Object.values(flight.encounterCells ?? {}).some((pack) => pack !== null)) {
        break;
      }
      flight.player.x += 400;
    }
    expect(flight.objects.some((object) => object.enemy?.packId?.startsWith("pack:"))).toBe(true);
    expect(Object.values(flight.encounterCells ?? {}).some((pack) => pack !== null)).toBe(true);
    const restored = restoreSave(saved)!;
    expect(restored).toEqual(saved);
    // Continue keeps each loaded group: its cell does not roll again while Ada stays.
    const continued = restored.flight!;
    useEncounterRandom(continued, pinned(99));
    const cells = { ...continued.encounterCells };
    tick(continued);
    for (const [cell, pack] of Object.entries(cells)) {
      if (pack !== null) {
        expect(continued.encounterCells?.[cell]).toBe(pack);
      }
    }
  }, 120_000);
});

describe("sight, packs and off-screen stepping", () => {
  it("checks line of sight at 10 Hz and holds the result between checks", () => {
    const flight = emptyFlight();
    const enemy = ambient(flight, "watcher", { x: 600, y: 0 });
    const lastSeen = () => enemy.enemy!.lastSeen;
    stepFlight(CONTENT, 1 / 60, idle, flight);
    expect(lastSeen()).toEqual(flight.player);
    // A rock now hides Ada, but the held sighting stands until the next check.
    flight.objects.push({
      asteroid: "asteroid-h1",
      hp: 50,
      id: "wall",
      kind: "rock",
      radius: 90,
      x: 300,
      y: 0,
    });
    flight.player = { x: 0, y: 1 };
    stepFlight(CONTENT, 1 / 60, idle, flight);
    expect(lastSeen()).toEqual(flight.player);
    for (let frame = 0; frame < 6; frame++) {
      stepFlight(CONTENT, 1 / 60, idle, flight);
    }
    const held = lastSeen();
    flight.player = { x: 0, y: 2 };
    stepFlight(CONTENT, 1 / 60, idle, flight);
    expect(lastSeen()).toEqual(held);
  });

  it("wakes pack members within 600 of the member that spots Ada", () => {
    const flight = emptyFlight({ x: 20_000, y: 0 });
    const x = flight.player.x + 800;
    const spotter = ambient(flight, "pack:d:0", { x, y: 0 }, "pack:d");
    expect(
      worldSpawnerStage(flightWorldContext(flight), SPAWNER_POLICIES[1], spotter).localCap,
    ).toBe(3);
    // Beyond its own perception, but near the spotter.
    const near = ambient(flight, "pack:d:1", { x: x + PACK_ALERT_RADIUS - 20, y: 0 }, "pack:d");
    const far = ambient(flight, "pack:d:2", { x, y: PACK_ALERT_RADIUS + 50 }, "pack:d");
    expect(worldDistance({}, near, flight.player)).toBeGreaterThan(enemyPerception(1));
    stepFlight(CONTENT, 1 / 60, idle, flight);
    expect(spotter.enemy!.engaged).toBe(true);
    expect(near.enemy!.engaged).toBe(true);
    expect(near.enemy!.lastSeen).toEqual(spotter.enemy!.lastSeen);
    expect(far.enemy!.engaged).toBe(false);
    expect(far.enemy!.lastSeen).toBeNull();
  });

  it("lets a Cartwheel enemy see Ada, stepping each slice, from where a Sunflower enemy cannot", () => {
    const watch = (galaxy: GalaxyNumber) => {
      const flight = emptyFlight({ x: 0, y: 0 }, galaxy);
      const watcher = ambient(flight, "watcher", { x: 1350, y: 0 });
      const ages: number[] = [];
      for (let frame = 0; frame < 12; frame++) {
        stepFlight(CONTENT, 1 / 60, idle, flight);
        ages.push(watcher.enemy!.age);
      }
      return {
        engaged: watcher.enemy!.engaged,
        steps: new Set(ages.filter((age) => age > 0)).size,
      };
    };
    expect(watch(2)).toEqual({ engaged: true, steps: 12 });
    const sunflower = watch(1);
    expect(sunflower.engaged).toBe(false);
    expect(sunflower.steps).toBeLessThanOrEqual(2);
  });

  it("steps enemies beyond perception at 10 Hz with the time they owe", () => {
    expect(OFFSCREEN_STEP_SECONDS).toBe(0.1);
    const flight = emptyFlight();
    const remote = ambient(flight, "remote", { x: 1800, y: 0 });
    const close = ambient(flight, "close", { x: 0, y: 900 });
    protectAda(flight);
    const ages: number[] = [];
    for (let frame = 0; frame < 120; frame++) {
      stepFlight(CONTENT, 1 / 60, idle, flight);
      ages.push(remote.enemy!.age);
    }
    // It steps once each tenth of a second, each step covering that tenth.
    const steps = Math.round(remote.enemy!.age / OFFSCREEN_STEP_SECONDS);
    expect(steps).toBeGreaterThanOrEqual(19);
    expect(steps).toBeLessThanOrEqual(20);
    expect(remote.enemy!.age).toBeCloseTo(steps * OFFSCREEN_STEP_SECONDS, 9);
    expect(new Set(ages.filter((age) => age > 0)).size).toBe(steps);
    expect(close.enemy!.age).toBeCloseTo(2, 6);
    // It moves in collision substeps, so its jump per step stays small and fires nothing.
    expect(flight.shots.filter((shot) => shot.enemy)).toEqual([]);
  });
});

describe("interaction and destination ranges", () => {
  it("discovers and talks within 150, centre to centre, and keeps a 150 no-go zone", () => {
    expect(TALK_RANGE).toBe(150);
    const flight = emptyFlight();
    const place = ensureDestinationAt(CONTENT, "growers", { x: 0, y: 0 }, flight);
    expect(exclusionZoneRadius(CONTENT, place)).toBe(DESTINATION_EXCLUSION_RADIUS);
    expect(DESTINATION_EXCLUSION_RADIUS).toBe(150);
    const discovered = (x: number) => {
      flight.player = { x, y: 0 };
      flight.velocity = { x: 0, y: 0 };
      return stepFlight(CONTENT, 1 / 60, idle, flight).some(
        (event) => event.type === "discovered" && event.id === "growers",
      );
    };
    expect(discovered(151)).toBe(false);
    expect(discovered(149)).toBe(true);
  });
});
