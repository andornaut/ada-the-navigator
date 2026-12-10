import { describe, expect, it } from "vitest";

import { NEEDLE_CADENCE, SUNFLOWER_CAPITAL_BOSS } from "./capitalBosses.ts";
import { ECONOMY } from "./economy.ts";
import { enemyActorAvailable } from "./enemyActors.ts";
import { enemyDefinition, PHANTOM_FLAGSHIP_ID } from "./enemyCatalog.ts";
import {
  ENEMY_ENGINE_LEVEL_TWO_SCALE,
  enemyEngineLevel,
  enemyEnginePhysics,
} from "./enemyEngineLevels.ts";
import { AMBIENT_PACK_PREFIX } from "./enemyIdentity.ts";
import { GALAXY_NUMBERS, ROUTE, ROUTE_POSITION } from "./galaxies.ts";
import { SHIP_PHYSICS, type ShipPhysics } from "./shipPhysics.ts";
import type { GalaxyNumber } from "./types.ts";

const MOBILE = ["swarm", "fighter", "interceptor", "retaliator", "frigate", "capital"] as const;
/** Gameplay's level-two multipliers (gameplay/ships.md "Values"). */
const LEVEL_TWO: Readonly<ShipPhysics> = {
  accelerationSeconds: 0.8 / 0.95,
  aimTurnSeconds: 0.875,
  brakingSeconds: 0.875,
  maxSpeed: 200 / 175,
  turnSeconds: 0.875,
};
const KEYS = Object.keys(LEVEL_TWO) as (keyof ShipPhysics)[];

const physicsOf = (galaxy: GalaxyNumber, archetype: (typeof MOBILE)[number], id = "") =>
  enemyDefinition(galaxy, archetype, id).physics;

describe("enemy engine levels (gameplay/ships.md Values)", () => {
  it("flies engine level 1 in Sunflower and Whirlpool and level 2 from Needle on", () => {
    expect(ROUTE.map((galaxy) => enemyEngineLevel(ROUTE_POSITION[galaxy]))).toEqual([
      1, 1, 2, 2, 2, 2,
    ]);
  });

  it("fixes the level-two multipliers", () => {
    for (const key of KEYS) {
      expect(ENEMY_ENGINE_LEVEL_TWO_SCALE[key], key).toBeCloseTo(LEVEL_TWO[key], 12);
    }
  });

  it.each([
    // Galaxy, archetype, then maxSpeed, acceleration, braking, turn and aim turn seconds.
    [1, "capital", 80, 2.5, 3, 1.2, 0.5],
    [1, "fighter", 150, 0.521153, 1.038961, 0.2, 0.15],
    [1, "frigate", 100, 1.5, 2, 0.8, 0.4],
    [1, "interceptor", 200, 0.7, 1.2, 0.5, 0.2],
    [1, "retaliator", 120, 1.2, 1.5, 0.6, 0.3],
    [1, "swarm", 175, 0.2, 0.25, 0.1, 0.1],
    [4, "capital", 91.428571, 2.105263, 2.625, 1.05, 0.4375],
    [4, "fighter", 171.428571, 0.477724, 0.909091, 0.175, 0.13125],
    [4, "frigate", 114.285714, 1.263158, 1.75, 0.7, 0.35],
    [4, "interceptor", 228.571429, 0.589474, 1.05, 0.4375, 0.175],
    [4, "retaliator", 137.142857, 1.010526, 1.3125, 0.525, 0.2625],
    [4, "swarm", 200, 0.168421, 0.21875, 0.0875, 0.0875],
  ] as const)("pins galaxy %i's %s physics", (galaxy, kind, speed, accel, brake, turn, aim) => {
    const physics = physicsOf(galaxy, kind);
    expect(physics.maxSpeed).toBeCloseTo(speed, 6);
    expect(physics.accelerationSeconds).toBeCloseTo(accel, 6);
    expect(physics.brakingSeconds).toBeCloseTo(brake, 6);
    expect(physics.turnSeconds).toBeCloseTo(turn, 6);
    expect(physics.aimTurnSeconds).toBeCloseTo(aim, 6);
  });

  it("gives fighters Ada's acceleration and braking at the same engine level", () => {
    // Galaxy 1 flies engine level 1 and galaxy 4 engine level 2.
    for (const [galaxy, ada] of [
      [1, SHIP_PHYSICS.ada],
      [
        4,
        {
          accelerationSeconds: ECONOMY.engineLevels.accelerationSeconds[0],
          brakingSeconds: ECONOMY.engineLevels.brakingSeconds[0],
        },
      ],
    ] as const) {
      const fighter = physicsOf(galaxy, "fighter");
      expect(fighter.accelerationSeconds).toBe(ada.accelerationSeconds);
      expect(fighter.brakingSeconds).toBe(ada.brakingSeconds);
    }
  });

  it("keeps every ship's coast distance at both levels, as Ada's engine levels do", () => {
    const coast = (physics: ShipPhysics) => physics.maxSpeed * physics.brakingSeconds;
    expect(coast(SHIP_PHYSICS.ada)).toBeCloseTo(
      ECONOMY.engineLevels.maxSpeed[0] * ECONOMY.engineLevels.brakingSeconds[0],
      9,
    );
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of MOBILE) {
        expect(coast(physicsOf(galaxy, archetype)), `${galaxy} ${archetype}`).toBeCloseTo(
          coast(SHIP_PHYSICS[archetype]),
          9,
        );
      }
    }
  });

  it("matches the swarm to Ada and keeps the interceptor faster than Ada at the same level", () => {
    const [second, third] = ECONOMY.engineLevels.maxSpeed;
    expect(physicsOf(1, "swarm").maxSpeed).toBe(SHIP_PHYSICS.ada.maxSpeed);
    expect(physicsOf(1, "interceptor").maxSpeed).toBeGreaterThan(SHIP_PHYSICS.ada.maxSpeed);
    expect(physicsOf(4, "swarm").maxSpeed).toBeCloseTo(second, 9);
    // From Needle on the interceptor also outruns Ada's engine level 3.
    expect(physicsOf(4, "interceptor").maxSpeed).toBeGreaterThan(third);
  });

  it("raises named bosses, ambient capitals and the finale flagship with their galaxy", () => {
    const capital = (galaxy: GalaxyNumber, id: string) => physicsOf(galaxy, "capital", id);
    expect(capital(1, SUNFLOWER_CAPITAL_BOSS.id)).toBe(SHIP_PHYSICS.capital);
    expect(capital(4, NEEDLE_CADENCE.id).maxSpeed).toBeCloseTo(640 / 7, 9);
    expect(capital(5, `${AMBIENT_PACK_PREFIX}ambient:0`).maxSpeed).toBeCloseTo(640 / 7, 9);
    expect(capital(6, PHANTOM_FLAGSHIP_ID).maxSpeed).toBeCloseTo(640 / 7, 9);
    expect(enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID).behaviour).toEqual({
      kind: "siege",
      speedFraction: 0.25,
    });
  });

  it("leaves stationary platforms and hostile stations unchanged in every galaxy", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      expect(enemyDefinition(galaxy, "platform").physics).toBe(SHIP_PHYSICS.platform);
    }
    const stations = GALAXY_NUMBERS.filter((galaxy) =>
      enemyActorAvailable(galaxy, "hostileStation"),
    );
    expect(stations.some((galaxy) => enemyEngineLevel(ROUTE_POSITION[galaxy]) === 2)).toBe(true);
    for (const galaxy of stations) {
      expect(enemyDefinition(galaxy, "hostileStation").physics).toBe(SHIP_PHYSICS.platform);
    }
    expect(enemyEnginePhysics(6, "platform")).toBe(SHIP_PHYSICS.platform);
  });
});
