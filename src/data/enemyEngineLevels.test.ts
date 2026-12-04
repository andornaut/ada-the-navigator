import { readFileSync } from "node:fs";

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

/** The level-one physics of each ship in the Values table of gameplay/ships.md. */
function valuesTable(): Record<string, ShipPhysics> {
  const markdown = readFileSync(new URL("../../gameplay/ships.md", import.meta.url), "utf8");
  const lines = markdown.split("\n## Values\n")[1]!.split("\n");
  const start = lines.findIndex((line) => line.startsWith("|"));
  const end = lines.findIndex((line, index) => index > start && !line.startsWith("|"));
  return Object.fromEntries(
    lines.slice(start + 2, end).map((line) => {
      const [ship, , maxSpeed, accelerationSeconds, brakingSeconds, turnSeconds, aimTurnSeconds] =
        line
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim());
      return [
        ship!.replaceAll("`", ""),
        {
          accelerationSeconds: Number(accelerationSeconds),
          aimTurnSeconds: Number(aimTurnSeconds),
          brakingSeconds: Number(brakingSeconds),
          maxSpeed: Number(maxSpeed),
          turnSeconds: Number(turnSeconds),
        },
      ];
    }),
  );
}

const physicsOf = (galaxy: GalaxyNumber, archetype: (typeof MOBILE)[number], id = "") =>
  enemyDefinition(galaxy, archetype, id).physics;

describe("enemy engine levels (gameplay/ships.md Values)", () => {
  it("flies engine level 1 in Sunflower and Whirlpool and level 2 from Needle on", () => {
    expect(ROUTE.map((galaxy) => enemyEngineLevel(ROUTE_POSITION[galaxy]))).toEqual([
      1, 1, 2, 2, 2, 2,
    ]);
  });

  it("derives the level-two multipliers from Ada's engine levels 1 and 2", () => {
    for (const key of KEYS) {
      expect(ENEMY_ENGINE_LEVEL_TWO_SCALE[key], key).toBeCloseTo(LEVEL_TWO[key], 12);
      expect(ECONOMY.engineLevels[key][0] / SHIP_PHYSICS.ada[key], key).toBeCloseTo(
        LEVEL_TWO[key],
        12,
      );
    }
  });

  it.each(GALAXY_NUMBERS)(
    "gives galaxy %i's mobile ships the table's values at its level",
    (galaxy) => {
      const table = valuesTable();
      const two = enemyEngineLevel(ROUTE_POSITION[galaxy]) === 2;
      for (const archetype of MOBILE) {
        const physics = physicsOf(galaxy, archetype);
        if (!two) {
          // Level one is the catalog entry itself.
          expect(physics, archetype).toBe(SHIP_PHYSICS[archetype]);
        }
        for (const key of KEYS) {
          expect(physics[key], `${archetype} ${key}`).toBeCloseTo(
            table[archetype]![key] * (two ? LEVEL_TWO[key] : 1),
            12,
          );
        }
      }
    },
  );

  it("matches Gameplay's level-two top speeds from Needle on", () => {
    for (const galaxy of ROUTE.slice(2)) {
      expect(
        Object.fromEntries(
          MOBILE.map((archetype) => [archetype, Math.round(physicsOf(galaxy, archetype).maxSpeed)]),
        ),
        `${galaxy}`,
      ).toEqual({
        capital: 91,
        fighter: 171,
        frigate: 114,
        interceptor: 229,
        retaliator: 137,
        swarm: 200,
      });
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
    expect(enemyEnginePhysics(6, SHIP_PHYSICS.platform)).toBe(SHIP_PHYSICS.platform);
  });
});
