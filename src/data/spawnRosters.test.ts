import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CAPITAL_ESCORT_COUNT, encounterTable, enemyDefinition } from "./enemyCatalog.ts";
import { AMBIENT_PACK_PREFIX, HULL_DESIGNS,hullDesign } from "./enemyIdentity.ts";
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

  it("flies each ambient capital on its galaxy's capital hull HP and the previous boss's hull", () => {
    const hulls = [
      [3, "capitalManta"],
      [4, "capitalCrossbow"],
      [5, "capitalBroad"],
      [6, "capitalForked"],
    ] as const;
    const id = `${AMBIENT_PACK_PREFIX}1,2#3:0`;
    for (const [position, design] of hulls) {
      const galaxy = galaxyAt(position);
      expect(hullDesign({ archetype: "capital", id }, GALAXY_ID[galaxy])).toBe(design);
      const ambient = enemyDefinition(galaxy, "capital", id);
      const ordinary = enemyDefinition(galaxy, "capital", "capital:0");
      expect(ambient.assetKey).toBe(design);
      expect(ambient.hp).toBe(ordinary.hp);
      expect(ambient.behaviour.kind).toBe("siege");
      expect(namedCapitalBoss(position, id)).toBe(false);
      // The previous galaxy's own boss hull, except Phantom's own Forked fortress.
      const previous = galaxyAt(position === 6 ? 6 : ((position - 1) as RoutePosition));
      expect(HULL_DESIGNS.capital[GALAXY_ID[previous]]).toBe(design);
    }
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
