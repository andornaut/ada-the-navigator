import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CAPITAL_ESCORT_COUNT, encounterTable, enemyDefinition } from "./enemyCatalog.ts";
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
  ROUTE,
  ROUTE_POSITION,
  type RoutePosition,
} from "./galaxies.ts";
import { SPAWNER_POLICIES } from "./spawnerCatalog.ts";
import { SPAWN_TARGETS } from "./spawnTargets.ts";
import type { GalaxyNumber } from "./types.ts";

const doc = (name: string) =>
  readFileSync(new URL(`../../gameplay/${name}`, import.meta.url), "utf8");
const name = (galaxy: GalaxyNumber) =>
  GALAXY_ID[galaxy][0]!.toUpperCase() + GALAXY_ID[galaxy].slice(1);
/** The body rows of the first table under the heading line `heading`, as trimmed cells. */
function table(markdown: string, heading: string): string[][] {
  const lines = markdown.split(`\n${heading}\n`)[1]!.split("\n");
  const start = lines.findIndex((line) => line.startsWith("|"));
  const end = lines.findIndex((line, index) => index > start && !line.startsWith("|"));
  // The header row and its separator come first.
  return lines.slice(start + 2, end).map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}

describe("ambient rosters (gameplay/ships.md rosters)", () => {
  const later = ROUTE.slice(1);

  it.each(later)("weights galaxy %i's roster as its table does, with no heavy share", (galaxy) => {
    const rows = table(doc("ships.md"), `## ${name(galaxy)} roster`).filter(
      ([, , , weight]) => weight !== "–",
    );
    expect(
      encounterTable(galaxy).map(({ archetype, weight }) => [`\`${archetype}\``, weight]),
    ).toEqual(rows.map(([archetype, , , weight]) => [archetype, Number(weight)]));
  });

  it("ramps frigates through 12, 14, 16, 18 and 20% of groups, Whirlpool to Phantom", () => {
    const shares = later.map((galaxy) => {
      // The inner region's roster, which has no capitals.
      const roster = SPAWNER_POLICIES[galaxy].stages[0]!.roster;
      const total = roster.reduce((sum, { weight }) => sum + weight, 0);
      return roster.find(({ archetype }) => archetype === "frigate")!.weight / total;
    });
    shares.forEach((share, index) => expect(share).toBeCloseTo(0.12 + 0.02 * index, 2));
    // Cartwheel's frigates come solo or as a pair.
    const cartwheel = encounterTable(2).find(({ archetype }) => archetype === "frigate")!;
    expect(cartwheel.groupSize).toEqual([1, 2]);
  });

  it("flies no retaliators in Phantom", () => {
    expect(encounterTable(6).some(({ archetype }) => archetype === "retaliator")).toBe(false);
    for (const targets of SPAWN_TARGETS[6]) {
      expect(targets.enemies.retaliator).toBe(0);
    }
  });

  it("adds ambient capitals with three interceptors to the outer region from Needle on", () => {
    const shares: Record<number, number> = {};
    for (const galaxy of GALAXY_NUMBERS) {
      const stages = SPAWNER_POLICIES[galaxy].stages;
      const capital = (index: number) =>
        stages[index]!.roster.find(({ archetype }) => archetype === "capital");
      expect(capital(0), `${galaxy} inner`).toBeUndefined();
      expect(capital(1), `${galaxy} middle`).toBeUndefined();
      const outer = capital(2);
      if (ROUTE_POSITION[galaxy] < 3) {
        expect(outer, `${galaxy} outer`).toBeUndefined();
        continue;
      }
      expect(outer!.escorts).toEqual({ archetype: "interceptor", count: CAPITAL_ESCORT_COUNT });
      expect(CAPITAL_ESCORT_COUNT).toBe(3);
      const total = stages[2]!.roster.reduce((sum, { weight }) => sum + weight, 0);
      shares[ROUTE_POSITION[galaxy]] = outer!.weight / total;
    }
    // 3% of Needle's and Andromeda's outer groups, 4% of Cartwheel's and 5% of Phantom's.
    expect(Object.values(shares).map((share) => Math.round(share * 100))).toEqual([3, 3, 4, 5]);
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
    expect(ambientCapitalHulls("whirlpool")).toEqual([]);
    for (const position of [3, 4, 5, 6] as const) {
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
      ["capital", 100, 4],
      ["capitalManta", 120, 4],
      ["capitalCrossbow", 140, 6],
      ["capitalBroad", 160, 6],
      ["capitalOutrigger", 180, 8],
      ["capitalForked", 200, 8],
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

describe("spawn targets (gameplay/rules.md)", () => {
  it("match every row of the Spawn targets table", () => {
    const rows = table(doc("rules.md"), "### Spawn targets");
    const columns = ["swarm", "fighter", "interceptor", "retaliator", "frigate", "capital"];
    let galaxy: GalaxyNumber | undefined;
    const regions = ["inner", "middle", "outer"];
    expect(rows).toHaveLength(18);
    for (const [label, region, features, ...enemies] of rows) {
      if (label) {
        galaxy = GALAXY_NUMBERS.find((id) => name(id) === label);
      }
      const targets = SPAWN_TARGETS[galaxy!][regions.indexOf(region!)]!;
      expect(targets.features, `${label} ${region}`).toBe(Number(features));
      expect(
        Object.fromEntries(columns.map((kind) => [kind, targets.enemies[kind as "swarm"]])),
      ).toEqual(Object.fromEntries(columns.map((kind, index) => [kind, Number(enemies[index])])));
    }
  });

  it("request capitals only in the outer region from Needle on", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const [inner, middle, outer] = SPAWN_TARGETS[galaxy];
      expect(inner.enemies.capital + middle.enemies.capital).toBe(0);
      expect(outer.enemies.capital > 0).toBe(ROUTE_POSITION[galaxy] >= 3);
    }
  });
});
