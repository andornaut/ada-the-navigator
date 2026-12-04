import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { retaliatorVariant } from "../data/enemyIdentity.ts";
import { ORE_FIELDS, PLATFORM_GUARDS } from "../data/galaxyFeatures.ts";
import { SIMULATION_RADIUS } from "../data/ranges.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createEnemy } from "./ai/index.ts";
import {
  createFlight,
  explorationWreckId,
  platformEscortIds,
  sitePlatformId,
  stepFlight,
  useEncounterRandom,
} from "./flight/index.ts";
import { encounterOf } from "./geography.ts";
import { oreFieldInCell } from "./oreFields.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject, Vec } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const SITE = "poi:platform-test";
const WRECK = explorationWreckId(SITE);
const PLATFORM = sitePlatformId(SITE);
/** A wreck point clear of the launch point, its calm radius and the Needle channels. */
const AT: Vec = { x: 9000, y: -9000 };

/** A flight with one disabled exploration wreck loaded at AT and Ada beside it. */
function wreckFlight(galaxy: GalaxyNumber, draw: () => number): FlightState {
  const flight = createFlight(CONTENT, galaxy, 7, { known: [] });
  useEncounterRandom(flight, draw);
  const definition = enemyActorDefinition(galaxy, "frigate", WRECK, 1);
  const enemy = createEnemy(
    definition,
    { archetype: "frigate", id: WRECK, packId: null, phase: 0, weaponLevel: 1 },
    AT,
  );
  enemy.disabled = true;
  flight.objects.push({
    ...AT,
    enemy,
    hp: definition.hp,
    id: WRECK,
    kind: "enemy",
    radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
  });
  flight.player = { x: AT.x + 600, y: AT.y };
  stepFlight(CONTENT, 0.001, idle, flight);
  return flight;
}
const object = (flight: FlightState, id: string): SpaceObject | undefined =>
  flight.objects.find((entry) => entry.id === id);
/** Takes Ada beyond the simulation radius, so the site streams out, then back beside it. */
function reload(flight: FlightState, at: Vec): void {
  flight.player = { x: at.x + 3 * SIMULATION_RADIUS, y: at.y };
  stepFlight(CONTENT, 0.001, idle, flight);
  flight.player = { x: at.x + 600, y: at.y };
  stepFlight(CONTENT, 0.001, idle, flight);
}

describe("platform guards", () => {
  it("guards Needle's wrecks 40% of loads from the pinned source, with a Cargo Hauler", () => {
    expect(PLATFORM_GUARDS.chance).toBe(0.4);
    expect(
      object(
        wreckFlight(4, () => 0.5),
        PLATFORM,
      ),
    ).toBeUndefined();
    const flight = wreckFlight(4, () => 0.39);
    const platform = object(flight, PLATFORM)!;
    expect(platform.enemy!.archetype).toBe("platform");
    expect(Math.hypot(platform.x - AT.x, platform.y - AT.y)).toBeGreaterThan(
      PLATFORM_GUARDS.wreckGap,
    );
    const [workerId] = platformEscortIds(4, PLATFORM);
    const worker = object(flight, workerId!)!;
    expect(worker.enemy!.archetype).toBe("retaliator");
    expect(retaliatorVariant(worker.enemy!)).toBe("retaliatorCargoHauler");
    // A worker patrols its site rather than keeping station on the platform.
    expect(worker.enemy!.escortOf).toBeNull();
    expect(encounterOf(worker.enemy!.packId!)).toBe(platform.enemy!.packId);
    // Needle's platform arms port and starboard.
    // A platform's hardpoints are its turrets.
    const turrets = platform.enemy!.hardpoints;
    expect(turrets.map((part) => part.id)).toEqual(["port", "starboard"]);
  });

  it("is deterministic per load and rolls afresh each time the wreck loads", () => {
    const placed = (draws: readonly number[]) => {
      let index = 0;
      const flight = wreckFlight(4, () => draws[Math.min(index, draws.length - 1)]!);
      const seen = [Boolean(object(flight, PLATFORM))];
      index++;
      reload(flight, AT);
      seen.push(Boolean(object(flight, PLATFORM)));
      return seen;
    };
    expect(placed([0.9, 0.1])).toEqual([false, true]);
    expect(placed([0.9, 0.1])).toEqual([false, true]);
    expect(placed([0.1, 0.9])).toEqual([true, false]);
  });

  it("gives Phantom's wreck platforms three turrets and two drones, no retaliator", () => {
    const flight = wreckFlight(6, () => 0.1);
    const platform = object(flight, PLATFORM)!;
    // A platform's hardpoints are its turrets.
    const turrets = platform.enemy!.hardpoints;
    expect(turrets.map((part) => part.id)).toEqual(["port", "starboard", "aft"]);
    const drones = platformEscortIds(6, PLATFORM).map((id) => object(flight, id)!);
    expect(drones).toHaveLength(2);
    for (const drone of drones) {
      expect(drone.enemy!.archetype).toBe("swarm");
      expect(drone.enemy!.escortOf).toBe(PLATFORM);
    }
    expect(flight.objects.some((entry) => entry.enemy?.archetype === "retaliator")).toBe(false);
  });

  it("gives Cartwheel's ore-field platforms a Mining Freighter", () => {
    const field = Array.from({ length: 81 }, (_, index) =>
      oreFieldInCell(2, { x: (index % 9) - 4, y: Math.floor(index / 9) - 4 }),
    ).find(
      (entry) =>
        entry !== null &&
        Math.hypot(entry.x, entry.y) > 6000 &&
        stationsNear(ECONOMY, 2, ORE_FIELDS.clearance + ORE_FIELDS.diameter, entry).length === 0,
    )!;
    const flight = createFlight(CONTENT, 2, 7, { known: [] });
    useEncounterRandom(flight, () => 0.1);
    flight.player = { x: field.x + 700, y: field.y };
    stepFlight(CONTENT, 0.001, idle, flight);
    const id = sitePlatformId(field.id);
    const [workerId] = platformEscortIds(2, id);
    const worker = object(flight, workerId!)!;
    expect(retaliatorVariant(worker.enemy!)).toBe("retaliatorMiningFreighter");
    expect(encounterOf(worker.enemy!.packId!)).toBe(object(flight, id)!.enemy!.packId);
  });

  it("streams a platform and its worker out together and never replaces a lost worker", () => {
    const flight = wreckFlight(4, () => 0.1);
    const [workerId] = platformEscortIds(4, PLATFORM);
    const platform = object(flight, PLATFORM)!;
    const worker = object(flight, workerId!)!;
    // The worker within range keeps the platform loaded beyond it, and the platform the worker.
    const far = { x: flight.player.x + 2 * SIMULATION_RADIUS, y: flight.player.y };
    for (const moved of [platform, worker]) {
      const home = { x: moved.x, y: moved.y };
      Object.assign(moved, far);
      moved.enemy!.position = { ...far };
      stepFlight(CONTENT, 0.001, idle, flight);
      expect(object(flight, PLATFORM)).toBeDefined();
      expect(object(flight, workerId!)).toBeDefined();
      Object.assign(moved, home);
      moved.enemy!.position = { ...home };
    }
    // Both out of range: both stream out, with no record left of either.
    for (const moved of [platform, worker]) {
      Object.assign(moved, far);
      moved.enemy!.position = { ...far };
    }
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(object(flight, PLATFORM)).toBeUndefined();
    expect(object(flight, workerId!)).toBeUndefined();
    expect(Object.hasOwn(flight.world.notables, workerId!)).toBe(false);
    // Reloaded, the site places both again; a worker destroyed this flight is not replaced.
    reload(flight, AT);
    const again = object(flight, workerId!)!;
    expect(object(flight, PLATFORM)).toBeDefined();
    again.hp = 0;
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(flight.world.notables[workerId!]).toBeNull();
    reload(flight, AT);
    expect(object(flight, PLATFORM)).toBeDefined();
    expect(object(flight, workerId!)).toBeUndefined();
  });
});
