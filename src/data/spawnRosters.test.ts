import { describe, expect, it } from "vitest";

import { encounterTable, enemyDefinition } from "./enemyCatalog.ts";
import {
  AMBIENT_PACK_PREFIX,
  ambientCapitalHull,
  ambientCapitalHulls,
  capitalHullPosition,
  HULL_DESIGNS,
  hullDesign,
} from "./enemyIdentity.ts";
import { namedCapitalBoss } from "./enemySignatures.ts";
import {
  GALAXY_ID,
  GALAXY_NUMBERS,
  galaxyAt,
  ROUTE_POSITION,
  type RoutePosition,
} from "./galaxies.ts";
import { escortRange, SPAWNER_POLICIES } from "./spawnerCatalog.ts";
import { ENEMY_GROUP_SHARES } from "./spawnTargets.ts";

describe("ambient rosters (gameplay/ships.md rosters)", () => {
  it("flies no retaliators in Phantom", () => {
    expect(encounterTable(6).some(({ archetype }) => archetype === "retaliator")).toBe(false);
  });

  it("adds ambient capitals at unchanged roster weights from Needle on", () => {
    const shares: Record<number, number> = {};
    for (const galaxy of GALAXY_NUMBERS) {
      const roster = encounterTable(galaxy);
      const capital = roster.find(({ archetype }) => archetype === "capital");
      if (ROUTE_POSITION[galaxy] < 3) {
        expect(
          SPAWNER_POLICIES[galaxy].stages.some((stage) =>
            stage.roster.some(({ archetype }) => archetype === "capital"),
          ),
          `${galaxy}`,
        ).toBe(false);
        continue;
      }
      const total = roster.reduce((sum, { weight }) => sum + weight, 0);
      shares[ROUTE_POSITION[galaxy]] = capital!.weight / total;
    }
    // 4% of Needle's groups, 3% of Andromeda's, 4% of Cartwheel's and 5% of Phantom's.
    expect(Object.values(shares).map((share) => Math.round(share * 100))).toEqual([4, 3, 4, 5]);
  });

  it("draws each ambient capital's hull with equal weight from the earlier bosses' hulls", () => {
    expect(ambientCapitalHulls("needle")).toEqual(["capital", "capitalManta"]);
    expect(ambientCapitalHulls("andromeda")).toEqual([
      "capital",
      "capitalManta",
      "capitalCrossbow",
    ]);
    expect(ambientCapitalHulls("cartwheel")).toEqual([
      "capital",
      "capitalManta",
      "capitalCrossbow",
      "capitalBroad",
    ]);
    // Phantom adds the Outrigger carrier and its own Forked fortress.
    expect(ambientCapitalHulls("phantom")).toEqual([
      "capital",
      "capitalManta",
      "capitalCrossbow",
      "capitalBroad",
      "capitalOutrigger",
      "capitalForked",
    ]);
    // Before Needle they fly only once the galaxy's own boss is beaten.
    expect(ambientCapitalHulls("sunflower")).toEqual(["capital"]);
    expect(ambientCapitalHulls("whirlpool")).toEqual(["capital", "capitalManta"]);
    for (const position of [2, 3, 4, 5, 6] as const) {
      const galaxyId = GALAXY_ID[galaxyAt(position)];
      const hulls = ambientCapitalHulls(galaxyId);
      const drawn = new Map<string, number>();
      for (let index = 0; index < 600 * hulls.length; index++) {
        const id = `${AMBIENT_PACK_PREFIX}${index},0#1:0`;
        const hull = ambientCapitalHull({ archetype: "capital", id }, galaxyId)!;
        drawn.set(hull, (drawn.get(hull) ?? 0) + 1);
        // Stable per ship.
        expect(ambientCapitalHull({ archetype: "capital", id }, galaxyId)).toBe(hull);
      }
      expect([...drawn.keys()].sort()).toEqual([...hulls].sort());
      for (const count of drawn.values()) {
        expect(count / 600).toBeGreaterThan(0.85);
        expect(count / 600).toBeLessThan(1.15);
      }
    }
  });

  it("gives an ambient capital its hull's galaxy's capital HP and weapon count", () => {
    // Hammer to Forked fortress: positions 1 to 6, HP and turrets from the Difficulty table.
    const stats = [
      ["capital", 90, 4],
      ["capitalManta", 95, 4],
      ["capitalCrossbow", 100, 6],
      ["capitalBroad", 105, 6],
      ["capitalOutrigger", 110, 6],
      ["capitalForked", 115, 6],
    ] as const;
    const phantom = GALAXY_ID[6];
    for (const [hull, hp, turrets] of stats) {
      const id = Array.from(
        { length: 400 },
        (_, index) => `${AMBIENT_PACK_PREFIX}${index},0#1:0`,
      ).find(
        (candidate) =>
          ambientCapitalHull({ archetype: "capital", id: candidate }, phantom) === hull,
      )!;
      expect(capitalHullPosition(hull)).toBe(stats.findIndex(([key]) => key === hull) + 1);
      const ambient = enemyDefinition(6, "capital", id);
      expect(ambient.assetKey, hull).toBe(hull);
      expect(ambient.hp, hull).toBe(hp);
      expect(ambient.behaviour.kind).toBe("siege");
      expect(namedCapitalBoss(6, id)).toBe(false);
      const guns = ambient.hardpoints.filter((part) => part.kind === "weapon" && !part.fixed);
      expect(guns, hull).toHaveLength(turrets);
      // Its Lasers fire at Phantom's weapon level and fire rate.
      const laser = enemyDefinition(6, "capital", "capital:0").hardpoints.find(
        (part) => part.kind === "weapon" && part.fire.weapon === "laser",
      );
      for (const gun of guns) {
        if (gun.kind === "weapon" && gun.fire.weapon === "laser" && laser?.kind === "weapon") {
          expect(gun.fire.level).toBe(laser.fire.level);
          expect(gun.fire.interval).toBe(laser.fire.interval);
        }
      }
    }
    // Each earlier boss's own hull is the one its galaxy's capitals fly.
    expect(HULL_DESIGNS.capital[GALAXY_ID[galaxyAt(2 as RoutePosition)]]).toBe("capitalManta");
    expect(hullDesign({ archetype: "capital", id: "capital:0" }, GALAXY_ID[galaxyAt(1)])).toBe(
      undefined,
    );
  });
});

describe("group shares (gameplay/rules.md Spawn targets)", () => {
  it.each(GALAXY_NUMBERS)("shares galaxy %i's groups among its roster's kinds", (galaxy) => {
    const shares = Object.entries(ENEMY_GROUP_SHARES[galaxy]);
    expect(shares.reduce((sum, [, share]) => sum + share, 0)).toBeCloseTo(1, 12);
    for (const { roster } of SPAWNER_POLICIES[galaxy].stages) {
      expect(roster.map(({ archetype }) => archetype).sort()).toEqual(
        shares
          .filter(([, share]) => share > 0)
          .map(([kind]) => kind)
          .sort(),
      );
    }
  });
});

describe("escort counts (gameplay/ships.md Escort counts)", () => {
  // Swarm and fighter ranges by galaxy number, inner, middle and outer region.
  type Ranges = readonly (readonly [number, number])[];
  const same = (range: readonly [number, number]): Ranges => [range, range, range];
  const ESCORT_RANGES: Readonly<Record<number, { fighter: Ranges; swarm: Ranges }>> = {
    1: { fighter: same([1, 2]), swarm: same([3, 5]) },
    2: { fighter: same([3, 4]), swarm: same([6, 8]) },
    3: { fighter: same([1, 3]), swarm: same([4, 6]) },
    4: { fighter: same([2, 3]), swarm: same([5, 7]) },
    5: { fighter: same([2, 4]), swarm: same([5, 8]) },
    6: { fighter: same([4, 4]), swarm: same([8, 8]) },
  };

  // Every minimum is at least one, so every heavy, platform and station has an escort.
  it("draws each formation's escorts from its region's roster group range", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      SPAWNER_POLICIES[galaxy].stages.forEach((stage, region) => {
        const { fighter, swarm } = ESCORT_RANGES[galaxy]!;
        expect(escortRange(stage, "frigate"), `${galaxy} ${region}`).toEqual(fighter[region]);
        expect(escortRange(stage, "hostileStation"), `${galaxy} ${region}`).toEqual(swarm[region]);
        expect(escortRange(stage, "platform"), `${galaxy} ${region}`).toEqual(swarm[region]);
      });
    }
  });
});
