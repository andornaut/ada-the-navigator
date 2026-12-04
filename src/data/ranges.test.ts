import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { EXPLORED_RADIUS } from "../model/explored.ts";
import { ACTIVE_CHUNK_RADIUS } from "../model/geography.ts";
import { CONTENT } from "./content.ts";
import { CONVERSATION_TUNING } from "./conversations.ts";
import { ECONOMY } from "./economy.ts";
import { EDGE_MARKERS } from "./edgeMarkers.ts";
import { enemyCatalog, enemyDefinition, PHANTOM_FLAGSHIP_ID } from "./enemyCatalog.ts";
import { GALAXY_NUMBERS, ROUTE } from "./galaxies.ts";
import { JOB_TUNING } from "./jobs.ts";
import {
  DESTINATION_EXCLUSION_RADIUS,
  ENEMY_HOME_RADIUS,
  ENEMY_PERCEPTION,
  PREFERRED_RANGES,
  RANGE_TABLE,
  SIMULATION_RADIUS,
  STATION_EXCLUSION_RADIUS,
  TALK_RANGE,
  TARGET_MARKER_RANGE,
} from "./ranges.ts";
import { WEAPON_REACH } from "./weaponCatalog.ts";

const doc = (name: string) =>
  readFileSync(new URL(`../../gameplay/${name}`, import.meta.url), "utf8");

/** The rows of gameplay/rules.md "Ranges": each range's name and value. */
function rangesTable(): Map<string, number> {
  const section = doc("rules.md")
    .split(/^## Ranges$/m)[1]!
    .split(/^## /m)[0]!;
  const rows = new Map<string, number>();
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells.length > 3 && /^\d+$/.test(cells[2]!)) {
      rows.set(cells[1]!, Number(cells[2]));
    }
  }
  return rows;
}

/** A Markdown table's body rows after the header row that starts with `header`, as cells. */
function tableRows(text: string, header: string): string[][] {
  const lines = text.split("\n").map((line) => line.trim());
  const start = lines.findIndex((line) => line.startsWith(header));
  const rows: string[][] = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith("|")) {
      break;
    }
    rows.push(
      line
        .split("|")
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
  }
  return rows;
}

describe("shared ranges", () => {
  it("match every row of the rules' Ranges table, and only those rows", () => {
    const table = rangesTable();
    expect(table.size).toBeGreaterThan(10);
    expect(Object.fromEntries(table)).toEqual(RANGE_TABLE);
  });

  it("match the ships rules for perception, the fighting range and the home radius", () => {
    const ships = doc("ships.md").replace(/\s+/g, " ");
    expect(ships).toContain(`Perception is ${ENEMY_PERCEPTION} world units for every enemy`);
    expect(ships).toContain(`no enemy sees or tracks Ada beyond ${ENEMY_PERCEPTION}`);
    expect(ships).toContain(
      "A ship's fighting range is the reach of its longest-reaching weapon with a fixed reach " +
        "([Flight and combat](rules.md#flight-and-combat)), " +
        `${WEAPON_REACH.enemy.laser} for every current enemy.`,
    );
    expect(ships).toContain(`The home radius is ${ENEMY_HOME_RADIUS} units for every mobile enemy`);
  });

  it("match every row of the ships rules' preferred range table", () => {
    const rows = tableRows(doc("ships.md"), "| Archetype                   | Preferred range");
    const ranges = Object.fromEntries(
      rows.flatMap(([archetype, cell]) => {
        const match = /^(\d+)–(\d+)/.exec(cell!);
        const name = /^`(\w+)`/.exec(archetype!)![1]!;
        return match ? [[name, { max: Number(match[2]), min: Number(match[1]) }]] : [];
      }),
    );
    expect(ranges).toEqual(PREFERRED_RANGES);
    expect(rows.find(([archetype]) => archetype!.startsWith("`platform`"))?.[1]).toBe("Stationary");
  });

  it("match every row of the rules' weapon reach table", () => {
    const rows = tableRows(doc("rules.md"), "| Weapon        | Ada | Enemy");
    const names: Record<string, keyof typeof WEAPON_REACH.enemy> = {
      "Heavy Missile": "heavyMissile",
      Laser: "laser",
      "Multi-Laser": "multiLaser",
      Phaser: "phaser",
      "Rapid Missile": "rapidMissile",
      "Ring burst": "ringBurst",
      Scattershot: "scattershot",
    };
    const ada: Record<string, number> = {};
    const enemy: Record<string, number> = {};
    for (const [weapon, adaCell, enemyCell] of rows) {
      const key = names[weapon!];
      if (key === undefined) {
        continue;
      }
      if (/^\d+$/.test(adaCell!)) {
        ada[key] = Number(adaCell);
      }
      enemy[key] = Number(enemyCell);
    }
    expect(ada).toEqual(WEAPON_REACH.ada);
    expect(enemy).toEqual(WEAPON_REACH.enemy);
    // Every other row is a weapon without a fixed reach.
    expect(
      rows.filter(([weapon]) => names[weapon!] === undefined).map(([weapon]) => weapon),
    ).toEqual(["Charged Lance", "Mine layer"]);
  });

  it("are the values every consumer reads", () => {
    expect(CONTENT.tuning.talkRange).toBe(TALK_RANGE);
    expect(JOB_TUNING.tow.attach).toBe(TALK_RANGE);
    expect(CONTENT.tuning.exclusionRadius).toBe(DESTINATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.exclusionRadius).toBe(STATION_EXCLUSION_RADIUS);
    expect(EDGE_MARKERS.range).toBe(TARGET_MARKER_RANGE);
    // One shared range: sensing, the map's reveal, markers and the station indicator.
    expect(CONVERSATION_TUNING.pennyRange).toBe(TARGET_MARKER_RANGE);
    expect(JOB_TUNING.hunt.penny).toBe(TARGET_MARKER_RANGE);
    expect(EXPLORED_RADIUS).toBe(TARGET_MARKER_RANGE);
    expect(ECONOMY.station.indicatorRange).toBe(TARGET_MARKER_RANGE);
    expect(ACTIVE_CHUNK_RADIUS * CONTENT.tuning.chunkSize).toBe(SIMULATION_RADIUS);
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of Object.keys(enemyCatalog) as (keyof typeof enemyCatalog)[]) {
        const definition = enemyDefinition(galaxy, archetype);
        expect(definition.perception, `${galaxy} ${archetype}`).toBe(ENEMY_PERCEPTION);
        expect(definition.pursuit.homeRadius, `${galaxy} ${archetype}`).toBe(ENEMY_HOME_RADIUS);
        expect(definition.preferredRange, `${galaxy} ${archetype}`).toEqual(
          archetype === "platform" ? undefined : PREFERRED_RANGES[archetype],
        );
      }
    }
    // Named bosses and the flagship hold the capital's range; hostile stations are stationary.
    expect(enemyDefinition(6, "capital", PHANTOM_FLAGSHIP_ID).preferredRange).toEqual(
      PREFERRED_RANGES.capital,
    );
    for (const galaxy of ROUTE.slice(3)) {
      const station = enemyDefinition(galaxy, "hostileStation");
      expect(station.preferredRange, `${galaxy}`).toBeUndefined();
      expect(station.behaviour, `${galaxy}`).toEqual({ kind: "stationary" });
    }
  });
});
