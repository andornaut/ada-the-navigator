import { describe, expect, it } from "vitest";

import { ACTIVE_CHUNK_RADIUS } from "../model/geography.ts";
import { gameplayDoc, markdownTable } from "../testing/markdownTable.ts";
import { CONTENT } from "./content.ts";
import { ECONOMY } from "./economy.ts";
import { enemyCatalog, enemyDefinition, PHANTOM_FLAGSHIP_ID } from "./enemyCatalog.ts";
import { GALAXY_ID, GALAXY_NUMBERS, ROUTE } from "./galaxies.ts";
import { JOB_TUNING } from "./jobs.ts";
import {
  APPROACH_RADIUS,
  CALM_RADIUS,
  DESTINATION_EXCLUSION_RADIUS,
  ENEMY_HOME_RADIUS,
  enemyPerception,
  PREFERRED_RANGES,
  RADAR_LEVEL_COUNT,
  radarRanges,
  SIMULATION_RADIUS,
  STATION_DISCOVERY_RADIUS,
  STATION_EXCLUSION_RADIUS,
  TALK_RANGE,
} from "./ranges.ts";

describe("shared ranges", () => {
  it("takes each galaxy's enemy perception from ships.md", () => {
    const table = markdownTable(
      gameplayDoc("ships.md"),
      "Galaxy",
      "Perception radius (world units)",
    );
    expect(table.rows.map(([name, value]) => [name!.toLowerCase(), value])).toEqual(
      ROUTE.map((galaxy) => [GALAXY_ID[galaxy], String(enemyPerception(galaxy))]),
    );
  });

  it("takes each radar level's ranges from rules.md, one per level Ada can own", () => {
    const { rows } = markdownTable(gameplayDoc("rules.md"), "Radar level");
    expect(
      rows.map(([level]) => {
        const { enemies, places } = radarRanges(Number(level));
        return [level, String(enemies), String(places)];
      }),
    ).toEqual(rows);
    expect(rows).toHaveLength(RADAR_LEVEL_COUNT);
    expect(ECONOMY.trackPrices.radar).toHaveLength(RADAR_LEVEL_COUNT - 1);
    // Ordinary enemies despawn beyond the simulation radius.
    expect(radarRanges(RADAR_LEVEL_COUNT).enemies).toBeLessThan(SIMULATION_RADIUS);
  });

  it("are the values every consumer reads", () => {
    expect(CONTENT.tuning.talkRange).toBe(TALK_RANGE);
    expect(JOB_TUNING.tow.attach).toBe(TALK_RANGE);
    expect(CONTENT.tuning.exclusionRadius).toBe(DESTINATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.exclusionRadius).toBe(STATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.discoveryRadius).toBe(STATION_DISCOVERY_RADIUS);
    expect(CONTENT.tuning.flight.arrivalCalm).toBe(CALM_RADIUS);
    expect(CONTENT.tuning.approachRadius).toBe(APPROACH_RADIUS);
    expect(ACTIVE_CHUNK_RADIUS * CONTENT.tuning.chunkSize).toBe(SIMULATION_RADIUS);
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of Object.keys(enemyCatalog) as (keyof typeof enemyCatalog)[]) {
        const definition = enemyDefinition(galaxy, archetype);
        expect(definition.perception, `${galaxy} ${archetype}`).toBe(enemyPerception(galaxy));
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
      expect(station.perception, `${galaxy}`).toBe(enemyPerception(galaxy));
      expect(station.preferredRange, `${galaxy}`).toBeUndefined();
      expect(station.behaviour, `${galaxy}`).toEqual({ kind: "stationary" });
    }
  });
});
