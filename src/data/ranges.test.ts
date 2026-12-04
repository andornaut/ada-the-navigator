import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ACTIVE_CHUNK_RADIUS } from "../model/geography.ts";
import { CONTENT } from "./content.ts";
import { ECONOMY } from "./economy.ts";
import { EDGE_MARKERS } from "./edgeMarkers.ts";
import { enemyCatalog, enemyDefinition } from "./enemyCatalog.ts";
import { GALAXY_NUMBERS, ROUTE } from "./galaxies.ts";
import { JOB_TUNING } from "./jobs.ts";
import {
  DESTINATION_EXCLUSION_RADIUS,
  ENEMY_ENGAGEMENT,
  ENEMY_HOME_RADIUS,
  ENEMY_PERCEPTION,
  HOSTILE_STATION_ENGAGEMENT,
  RANGE_TABLE,
  SIMULATION_RADIUS,
  STATION_EXCLUSION_RADIUS,
  TALK_RANGE,
  TARGET_MARKER_RANGE,
} from "./ranges.ts";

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

describe("shared ranges", () => {
  it("match every row of the rules' Ranges table, and only those rows", () => {
    const table = rangesTable();
    expect(table.size).toBeGreaterThan(10);
    expect(Object.fromEntries(table)).toEqual(RANGE_TABLE);
  });

  it("match the ships rules for perception, engagement and the home radius", () => {
    const ships = doc("ships.md").replace(/\s+/g, " ");
    expect(ships).toContain(`Perception is ${ENEMY_PERCEPTION} world units for every enemy`);
    expect(ships).toContain(`no enemy sees or tracks Ada beyond ${ENEMY_PERCEPTION}`);
    expect(ships).toContain(
      `Engagement range is ${ENEMY_ENGAGEMENT} for every enemy except a hostile station, ` +
        `which fights from ${HOSTILE_STATION_ENGAGEMENT}`,
    );
    expect(ships).toContain(`The home radius is ${ENEMY_HOME_RADIUS} units for every mobile enemy`);
  });

  it("are the values every consumer reads", () => {
    expect(CONTENT.tuning.talkRange).toBe(TALK_RANGE);
    expect(JOB_TUNING.tow.attach).toBe(TALK_RANGE);
    expect(CONTENT.tuning.exclusionRadius).toBe(DESTINATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.exclusionRadius).toBe(STATION_EXCLUSION_RADIUS);
    expect(EDGE_MARKERS.range).toBe(TARGET_MARKER_RANGE);
    expect(ACTIVE_CHUNK_RADIUS * CONTENT.tuning.chunkSize).toBe(SIMULATION_RADIUS);
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of Object.keys(enemyCatalog) as (keyof typeof enemyCatalog)[]) {
        const definition = enemyDefinition(galaxy, archetype);
        expect(definition.perception, `${galaxy} ${archetype}`).toBe(ENEMY_PERCEPTION);
        expect(definition.engagement, `${galaxy} ${archetype}`).toBe(ENEMY_ENGAGEMENT);
        expect(definition.pursuit.homeRadius, `${galaxy} ${archetype}`).toBe(ENEMY_HOME_RADIUS);
      }
    }
    // A hostile station fights from its own range in each of the last three galaxies.
    for (const galaxy of ROUTE.slice(3)) {
      expect(enemyDefinition(galaxy, "hostileStation").engagement, `${galaxy}`).toBe(
        HOSTILE_STATION_ENGAGEMENT,
      );
    }
  });
});
