import { describe, expect, it } from "vitest";

import { gameplayDoc, markdownTable, namedRow, tableRecords } from "../testing/markdownTable.ts";
import { scatterRowCounts } from "../testing/scatterRows.ts";
import { enemyFire } from "./enemyCatalog.ts";
import { FINAL_UPGRADE_LEVEL } from "./upgradeLevels.ts";
import { definitionSpeed, PELLET_VARIATION, WEAPON_CATALOG, weaponAt } from "./weaponCatalog.ts";

const RULES = gameplayDoc("rules.md");
const LEVELS = Array.from({ length: FINAL_UPGRADE_LEVEL }, (_, index) => index + 1);
/** The weapon table's rows by weapon name. */
const DESIGN = new Map(
  tableRecords(markdownTable(RULES, "Weapon", "Fire interval, levels 1 to 5 (s)")).map((row) => [
    row.Weapon,
    row,
  ]),
);
/** The numbers in `text`, one per level; a lone number holds at every level. */
function perLevel(text: string): number[] {
  const values = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  return values.length === 1 ? LEVELS.map(() => values[0]!) : values;
}

describe("weapon levels", () => {
  it.each([
    ["heavyMissile", "Heavy Missile"],
    ["laser", "Laser"],
    ["multiLaser", "Multi-Laser"],
    ["phaser", "Phaser"],
    ["rapidMissile", "Rapid Missile"],
    ["scattershot", "Scattershot"],
  ] as const)(
    "takes %s's values at every level from the weapon table in rules.md",
    (weapon, name) => {
      const levels = WEAPON_CATALOG[weapon];
      const row = DESIGN.get(name)!;
      const shape = row["Shape and size"]!;
      const counts = /^([\d, ]+) (?:bolts|pellets)/.exec(shape)?.[1] ?? "1";
      const blasts = /Blast radius ([\d, ]+)/.exec(shape)?.[1];
      expect(levels).toHaveLength(FINAL_UPGRADE_LEVEL);
      expect(levels.map((level) => level.intervalSeconds)).toEqual(
        perLevel(row["Fire interval, levels 1 to 5 (s)"]!),
      );
      expect(levels.map((level) => level.damageRatio)).toEqual(
        perLevel(row["Damage per hit, levels 1 to 5"]!),
      );
      expect(levels.map((level) => level.anglesDegrees.length)).toEqual(perLevel(counts));
      expect(levels.map((level) => level.blastRadius)).toEqual(
        blasts === undefined ? LEVELS.map(() => null) : perLevel(blasts),
      );
      if (weapon === "phaser") {
        return;
      }
      const speeds = perLevel(row["Projectile speed, levels 1 to 5"]!);
      expect(speeds).toHaveLength(FINAL_UPGRADE_LEVEL);
      for (const [index, level] of levels.entries()) {
        expect(definitionSpeed(level)).toBeCloseTo(speeds[index]!, 9);
      }
      // Enemies fly the same table's shots at the shared speed multiplier.
      for (const level of [1, 2, 3] as const) {
        const enemy = enemyFire({ level, weapon });
        expect(enemy.level).toBe(level);
        expect(enemy.projectileSpeed).toBeCloseTo(speeds[level - 1]! * 0.75, 9);
      }
    },
  );

  it.each(LEVELS)("takes Scattershot's three rows at level %i from rules.md", (level) => {
    const row = namedRow(RULES, `Pellets in rows one to three at level ${level}`);
    expect(scatterRowCounts(level).join(" / ")).toBe(row.Value);
    const gap = namedRow(RULES, "Gap between the three rows of a volley").Value;
    const delays = [...new Set(weaponAt("scattershot", level).pelletDelays)];
    expect(delays.map((delay) => `${delay * 1000} ms`)).toEqual(["0 ms", gap, "60 ms"]);
  });

  it("takes a pellet's random change from rules.md", () => {
    expect(`±${PELLET_VARIATION.degrees}°`).toBe(
      namedRow(RULES, "Random change to each pellet's angle").Value,
    );
    expect(`±${PELLET_VARIATION.speedShare * 100}%`).toBe(
      namedRow(RULES, "Random change to each pellet's speed").Value,
    );
  });

  it.each([
    ["heavyMissile", "missile", 250, null, null],
    ["scattershot", "dot", 150, 0.65, null],
    ["phaser", "beam", null, null, 350],
  ] as const)(
    "keeps %s's shape, reach and fade at every level",
    (weapon, projectileKind, rangeWorld, fadeStartFraction, beamRange) => {
      for (const level of WEAPON_CATALOG[weapon]) {
        expect(level).toMatchObject({
          beamRange,
          fadeStartFraction,
          projectileKind,
          rangeWorld,
        });
      }
    },
  );

  it("clamps levels outside the supported combat catalogue", () => {
    expect(weaponAt("laser", 0)).toBe(WEAPON_CATALOG.laser[0]);
    expect(weaponAt("laser", FINAL_UPGRADE_LEVEL + 1)).toBe(WEAPON_CATALOG.laser.at(-1));
  });
});
