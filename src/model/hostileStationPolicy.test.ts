import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { createEnemy } from "./ai/index.ts";
import { createUnpopulatedFlight } from "./flight/index.ts";
import {
  materializeHostileStation,
  type PlannedHostileStation,
  type StationMaterializationContext,
} from "./hostileStations/placement/index.ts";
import { requiredWorldOccupantsPopulation } from "./requiredWorldReservations.ts";
import type { FlightState, SpaceObject } from "./types.ts";

// In the outer region.
const point = { x: 40000, y: 0 };
const plan: PlannedHostileStation = {
  defenders: [
    { id: "station-proof:swarm:0", point: { x: point.x - 400, y: 400 } },
    { id: "station-proof:swarm:1", point: { x: point.x + 400, y: 400 } },
    { id: "station-proof:swarm:2", point: { x: point.x, y: -400 } },
    { id: "station-proof:swarm:3", point: { x: point.x - 550, y: -200 } },
    { id: "station-proof:swarm:4", point: { x: point.x + 550, y: -200 } },
  ],
  id: "station-proof",
  point,
};
function context(flight: FlightState): StationMaterializationContext {
  return {
    canPlace: () => true,
    content: CONTENT,
    create(kind, actor, packId) {
      const definition = enemyActorDefinition(flight.galaxy, kind, actor.id);
      const enemy = createEnemy(
        definition,
        { archetype: kind, id: actor.id, packId, phase: 0 },
        actor.point,
      );
      return {
        ...actor.point,
        enemy,
        hp: enemy.hp,
        id: actor.id,
        kind: "enemy",
        radius: definition.sizeRatio * CONTENT.tuning.flight.shipRadius,
      };
    },
    flight,
  };
}
function occupied(
  flight: FlightState,
  id: string,
  archetype: "fighter" | "frigate" | "swarm" = "fighter",
): SpaceObject {
  return context(flight).create(archetype, { id, point }, "occupied");
}

it("requires a defender count within the galaxy's swarm range at the station", () => {
  // Cartwheel's swarm range is 6 to 8.
  const flight = createUnpopulatedFlight(CONTENT, 2, 173);
  const before = structuredClone(flight);
  const extra = (index: number) => ({
    id: `station-proof:swarm:${index}`,
    point: { x: point.x + 400 * Math.cos(index), y: 400 * Math.sin(index) },
  });
  for (const defenders of [
    plan.defenders,
    [...plan.defenders, extra(5), extra(6), extra(7), extra(8)],
  ]) {
    expect(materializeHostileStation(context(flight), { ...plan, defenders }).status).toBe(
      "rejected",
    );
    expect(flight).toEqual(before);
  }
  const six = { ...plan, defenders: [...plan.defenders, extra(5)] };
  expect(materializeHostileStation(context(flight), six).status).toBe("created");
  expect(flight.objects.filter((actor) => actor.enemy?.archetype === "swarm")).toHaveLength(6);
});

it("counts reserved required occupants once and rejects the entire station without consuming them", () => {
  const flight = createUnpopulatedFlight(CONTENT, 5, 173);
  // Andromeda's limit of three archetypes holds the body beside two others.
  flight.objects.push(occupied(flight, "existing:0"), occupied(flight, "existing:1", "swarm"));
  const control = structuredClone(flight);
  expect(materializeHostileStation(context(control), plan).status).toBe("created");
  const reserved = occupied(flight, "required:reserved", "frigate");
  const population = requiredWorldOccupantsPopulation(flight, [reserved, reserved]);
  expect(population).toHaveLength(3);
  const before = structuredClone(flight);
  expect(materializeHostileStation({ ...context(flight), population }, plan).status).toBe(
    "rejected",
  );
  expect(flight).toEqual(before);
  expect(population.filter(({ id }) => id === reserved.id)).toHaveLength(1);
});
