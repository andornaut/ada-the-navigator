import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { toScreen } from "../lib/index.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import * as asteroidLoot from "./asteroidLoot.ts";
import { isDiscoveryCache } from "./drops.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { discoveryCacheReach, orePickupSize, stardustPickupSize } from "./pickupBody.ts";
import { pickupSpacingRadius, stardustDropOffsets } from "./stardustPlacement.ts";
import type { SpaceObject } from "./types.ts";
import { collectWeapon } from "./weapons.ts";

const cacheContent = {
  ...CONTENT,
  tuning: {
    ...CONTENT.tuning,
    flight: {
      ...CONTENT.tuning.flight,
      spawnWeights: { enemy: 0, pickup: 1, rock: 0 },
    },
  },
};

const idle = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
describe("ordinary Stardust placement", () => {
  it("places one discovery cache pickup worth the cache's Stardust at each chunk cache", () => {
    const flight = createFlight(cacheContent, 1, 173, { known: [] });
    const caches = (objects: readonly SpaceObject[]) => objects.filter(isDiscoveryCache);
    const placed = caches(flight.objects);
    expect(placed.length).toBeGreaterThan(0);
    expect(ECONOMY.discoveryStardust).toBe(10);
    for (const cache of placed) {
      expect(cache.id).toMatch(/^chunk:-?\d+,-?\d+:\d+$/u);
      expect(cache).toMatchObject({
        amount: ECONOMY.discoveryStardust,
        hp: 1,
        kind: "pickup",
        radius: discoveryCacheReach(ECONOMY.stardustPickupRadius),
        role: "discovery",
      });
    }
    // The same seed places the same caches.
    expect(caches(createFlight(cacheContent, 1, 173, { known: [] }).objects)).toEqual(placed);
  });

  it("updates only uncollected legacy discovery caches when restoring a flight", () => {
    const model = new GameModel(CONTENT, () => 5, SAVE_RESTORE);
    model.startGalaxy(1);
    model.state.economy.stardust = 30;
    const saved = model.saveDocument();
    const flight = saved.flight!;
    const cache = flight.objects.find(isDiscoveryCache)!;
    expect(cache).toBeDefined();
    cache.amount = 4;
    const retained = { ...cache, id: "chunk:99,99:0", persistent: true, x: cache.x + 10_000 };
    const collected = "chunk:99,99:1";
    const custom = { ...cache, amount: 3, id: "chunk:99,99:2" };
    const ordinary = { ...cache, amount: 5, id: "drop:27", role: "stardust" } as const;
    flight.world.notables[retained.id] = retained;
    flight.world.notables[collected] = null;
    flight.objects.push(custom, ordinary);

    const restored = restoreSave(saved)!;
    expect(restored.economy.stardust).toBe(30);
    const live = restored.flight!;
    expect(live.world.notables[retained.id]?.amount).toBe(10);
    expect(live.world.notables[collected]).toBeNull();
    const amount = (id: string) => live.objects.find((object) => object.id === id)?.amount;
    expect(amount(cache.id)).toBe(10);
    expect(amount(custom.id)).toBe(3);
    expect(amount(ordinary.id)).toBe(5);
    expect(cache.amount).toBe(4);

    const active = live.objects.find((object) => object.id === cache.id)!;
    live.objects = [active];
    live.player = { x: active.x, y: active.y };
    const pickup = () =>
      stepFlight(CONTENT, 0.001, idle, live).filter(({ type }) => type === "stardust");
    expect(pickup()).toEqual([{ amount: 10, type: "stardust" }]);
    expect(pickup()).toEqual([]);
  });

  it("preserves distant random drop candidates and separates close candidates without extra randomness", () => {
    const candidates = [
      { radius: pickupSpacingRadius(stardustPickupSize(5)), x: 0, y: 0 },
      { radius: pickupSpacingRadius(stardustPickupSize(1)), x: 0, y: 0 },
      { radius: pickupSpacingRadius(stardustPickupSize(5)), x: -2, y: 1 },
      { radius: pickupSpacingRadius(stardustPickupSize(1)), x: 100, y: 100 },
    ];
    const before = JSON.stringify(candidates);
    const placed = stardustDropOffsets(ECONOMY, candidates);
    expect(placed[0]).toMatchObject({ x: 0, y: 0 });
    expect(placed[3]).toMatchObject({ x: 100, y: 100 });
    expect(JSON.stringify(candidates)).toBe(before);
    for (const [index, first] of placed.entries()) {
      for (const [other, second] of placed.entries()) {
        if (other <= index) {
          continue;
        }
        const minimum =
          candidates[index]!.radius + candidates[other]!.radius + ECONOMY.stardustPickupGap;
        expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThanOrEqual(minimum);
      }
    }
    expect(stardustDropOffsets(ECONOMY, candidates)).toEqual(placed);
  });

  it("keeps crowded Stardust clear of fixed ore obstacles without moving those obstacles", () => {
    const obstacles = [
      { radius: pickupSpacingRadius(orePickupSize(5)), x: 0, y: 0 },
      { radius: pickupSpacingRadius(orePickupSize(1)), x: 25, y: 0 },
    ];
    const before = structuredClone(obstacles);
    const context = { ...ECONOMY, obstacles };
    const radius = pickupSpacingRadius(stardustPickupSize(5));
    const candidates = [
      { radius, x: 0, y: 0 },
      { radius, x: 0, y: 0 },
    ];
    const placed = stardustDropOffsets(context, candidates);
    for (const point of placed) {
      for (const obstacle of obstacles) {
        expect(Math.hypot(point.x - obstacle.x, point.y - obstacle.y)).toBeGreaterThanOrEqual(
          radius + obstacle.radius + ECONOMY.stardustPickupGap,
        );
      }
    }
    expect(obstacles).toEqual(before);
    expect(stardustDropOffsets(context, candidates)).toEqual(placed);
  });

  it("separates the actual rock-release path without changing its five-unit reward", () => {
    const loot = vi
      .spyOn(asteroidLoot, "rollAsteroidLoot")
      .mockReturnValue({ ore: 5, stardust: 12 });
    try {
      const flight = createFlight(CONTENT, 1, 173, { known: [] });
      flight.objects = [
        {
          asteroid: "asteroid-s1",
          hp: 1,
          id: "ordinary-drop",
          kind: "rock",
          radius: 10,
          x: 100,
          y: 0,
        },
      ];
      collectWeapon("phaser", flight);
      flight.weapon = "phaser";
      flight.facing = { x: 1, y: 0 };
      stepFlight(CONTENT, 0.001, { ...idle, aim: { x: 1, y: 0 }, fire: true }, flight);
      const pickups = flight.objects.filter(
        (object) => object.role === "stardust" && object.release,
      );
      expect(pickups.map(({ amount }) => amount)).toEqual([5, 5, 1, 1]);
      expect(loot).toHaveBeenCalledTimes(1);
      const ore = flight.objects.find((object) => object.role === "cargo")!;
      expect(ore.amount).toBe(5);
      const placed = [ore, ...pickups].map((pickup) => ({
        ...toScreen(pickup),
        radius: pickupSpacingRadius(
          (pickup.role === "cargo" ? orePickupSize : stardustPickupSize)(pickup.amount),
        ),
      }));
      for (const [index, first] of placed.entries()) {
        for (const second of placed.slice(index + 1)) {
          expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThanOrEqual(
            first.radius + second.radius + ECONOMY.stardustPickupGap - 1e-9,
          );
        }
      }
    } finally {
      loot.mockRestore();
    }
  });

  it("collects a cache as one event paying the cache's Stardust", () => {
    const flight = createFlight(cacheContent, 1, 173, { known: [] });
    const cache = flight.objects.find(isDiscoveryCache)!;
    expect(cache).toBeDefined();
    flight.objects = [cache];
    flight.player = { x: cache.x, y: cache.y };
    const events = stepFlight(cacheContent, 0.001, idle, flight);
    expect(events.filter(({ type }) => type === "stardust")).toEqual([
      { amount: ECONOMY.discoveryStardust, type: "stardust" },
    ]);
    expect(events.flatMap((event) => (event.type === "collected" ? [event.id] : []))).toEqual([
      cache.id,
    ]);
    expect(flight.objects.find(({ id }) => id === cache.id)).toBeUndefined();
    expect(
      stepFlight(cacheContent, 0.001, idle, flight).some(({ type }) => type === "stardust"),
    ).toBe(false);
  });
});
