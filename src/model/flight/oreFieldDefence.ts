/**
 * What defends an ore field (gameplay/ships.md "Ore field defence"): a stable draw per flight, and
 * the places its ships take around the field as it loads.
 */
import { randomInt, randomStream, weightedPick } from "@andornaut/game-kit/runtime/random";

import { type EnemyArchetype, escortTuning } from "../../data/enemyCatalog.ts";
import { classSpacingRadius } from "../../data/enemySpacing.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { ESCORT_KINDS, SPAWNER_POLICIES } from "../../data/spawnerCatalog.ts";
import type { Vec } from "../../data/types.ts";
import { oreDefencePackId } from "../geography.ts";
import type { OreField } from "../oreFields.ts";
import { SPAWN_GAP, worldEscortCount, worldSpawnerStage } from "../spawn/encounters/index.ts";
import { groupFormation, type SpawnPlacement } from "../spawn/planner/index.ts";
import type { FlightState } from "../types.ts";
import { flightEncounterSeed, flightWorldContext } from "../world/index.ts";

/** Places tried around a field at each distance, evenly spaced from a seeded angle. */
const PLACES = 24;

export interface OreFieldDefence {
  readonly archetype: EnemyArchetype;
  readonly count: number;
  /** A frigate's escorts. */
  readonly escorts: number;
}

/** The flight's defence of a field, the same each time the field loads, or null for none. */
export function oreFieldDefence(flight: FlightState, field: OreField): OreFieldDefence | null {
  const next = randomStream(flightEncounterSeed(flight), `ore-defence:${field.id}`);
  const { frigate, group } = ORE_FIELDS.defence;
  const roll = next();
  const world = flightWorldContext(flight);
  if (roll < frigate) {
    const escorts = worldEscortCount(
      world,
      flight.galaxy,
      "frigate",
      field,
      oreDefencePackId(field.id),
    );
    return { archetype: "frigate", count: 1, escorts };
  }
  if (roll >= frigate + group) {
    return null;
  }
  const { roster } = worldSpawnerStage(world, SPAWNER_POLICIES[flight.galaxy], field);
  const kinds = roster.filter(({ archetype }) => ORE_FIELDS.defenders.includes(archetype));
  const { archetype, groupSize } = weightedPick(
    next,
    kinds,
    kinds.map(({ weight }) => weight),
  );
  return { archetype, count: randomInt(next, groupSize[0], groupSize[1] + 1), escorts: 0 };
}

/**
 * The places a defence may take, in the order they are tried: a small group along an arc just
 * outside the field's rocks, or a frigate and its escort ring beside them. Where the edge is taken,
 * they wait farther out.
 */
export function oreFieldDefencePlaces(
  flight: FlightState,
  field: OreField,
  { archetype, count, escorts }: OreFieldDefence,
): SpawnPlacement[][] {
  const position = ROUTE_POSITION[flight.galaxy];
  const packId = oreDefencePackId(field.id);
  const next = randomStream(flightEncounterSeed(flight), `ore-defence-place:${field.id}`);
  const start = next() * 2 * Math.PI;
  const phase = next();
  const radius = classSpacingRadius(position, archetype);
  const spacing = Math.max(SPAWNER_POLICIES[flight.galaxy].memberSpacing, 2 * radius + SPAWN_GAP);
  const edge = ORE_FIELDS.diameter / 2;
  const at = (angle: number, distance: number): Vec => ({
    x: field.x + Math.cos(angle) * distance,
    y: field.y + Math.sin(angle) * distance,
  });
  const formation = (angle: number, out: number): SpawnPlacement[] => {
    if (archetype !== "frigate") {
      const distance = edge + ORE_FIELDS.asteroidMargin / 2 + out;
      return Array.from({ length: count }, (_, index) => ({
        archetype,
        category: "enemy" as const,
        chunk: "",
        group: packId,
        id: `${packId}:${index}`,
        kind: archetype,
        radius,
        ...at(angle + ((index - (count - 1) / 2) * spacing) / distance, distance),
      }));
    }
    const escortRadius = classSpacingRadius(position, ESCORT_KINDS.frigate);
    const escort = {
      archetype: ESCORT_KINDS.frigate,
      groupSize: [escorts, escorts],
      kind: "frigate-escort",
      radius: escortRadius,
      ring: radius + escortTuning.stationGap,
      weight: 1,
    } as const;
    const target = {
      density: 1,
      groupSize: [count, count],
      kind: archetype,
      radius,
      spacing,
      tries: 1,
    } as const;
    const formed = (anchor: Vec) =>
      groupFormation(SPAWN_GAP, "", "", packId, target, escort, escorts, count, anchor, phase);
    // The whole ring stays outside the field's rocks.
    const reach = Math.max(...formed({ x: 0, y: 0 }).map((ship) => Math.hypot(ship.x, ship.y)));
    return formed(at(angle, edge + reach + escortRadius + out));
  };
  return ORE_FIELDS.defenceSteps.flatMap((out) =>
    Array.from({ length: PLACES }, (_, index) =>
      formation(start + (index * 2 * Math.PI) / PLACES, out),
    ),
  );
}
