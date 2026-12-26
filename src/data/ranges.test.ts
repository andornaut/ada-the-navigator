import { describe, expect, it } from "vitest";

import { EXPLORED_RADIUS } from "../model/explored.ts";
import { ACTIVE_CHUNK_RADIUS } from "../model/geography.ts";
import { gameplayDoc, markdownTable } from "../testing/markdownTable.ts";
import { CONTENT } from "./content.ts";
import { CONVERSATION_TUNING } from "./conversations.ts";
import { ECONOMY } from "./economy.ts";
import { EDGE_MARKERS } from "./edgeMarkers.ts";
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
  SIMULATION_RADIUS,
  STATION_DISCOVERY_RADIUS,
  STATION_EXCLUSION_RADIUS,
  TALK_RANGE,
  TARGET_MARKER_RANGE,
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

  it("are the values every consumer reads", () => {
    expect(CONTENT.tuning.talkRange).toBe(TALK_RANGE);
    expect(JOB_TUNING.tow.attach).toBe(TALK_RANGE);
    expect(CONTENT.tuning.exclusionRadius).toBe(DESTINATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.exclusionRadius).toBe(STATION_EXCLUSION_RADIUS);
    expect(ECONOMY.station.discoveryRadius).toBe(STATION_DISCOVERY_RADIUS);
    expect(CONTENT.tuning.flight.arrivalCalm).toBe(CALM_RADIUS);
    expect(CONTENT.tuning.approachRadius).toBe(APPROACH_RADIUS);
    expect(EDGE_MARKERS.range).toBe(TARGET_MARKER_RANGE);
    // One shared range: sensing, the map's reveal, markers and the station indicator.
    expect(CONVERSATION_TUNING.pennyRange).toBe(TARGET_MARKER_RANGE);
    expect(EXPLORED_RADIUS).toBe(TARGET_MARKER_RANGE);
    expect(ECONOMY.station.indicatorRange).toBe(TARGET_MARKER_RANGE);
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
