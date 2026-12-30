import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { escortRange, spawnerStage } from "../data/spawnerCatalog.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { holdCartwheelClaimField, oreFieldClear, stepFlight } from "./flight/index.ts";
import { type OreFieldDefence, oreFieldDefence } from "./flight/oreFieldDefence.ts";
import { actorFootprint } from "./flight/placement.ts";
import { generateChunks } from "./flight/worldGeneration.ts";
import { GameModel } from "./game/index.ts";
import { encounterOf, oreDefencePackId, worldSyncFlightRegion } from "./geography.ts";
import { recordMinedOre } from "./minedOre.ts";
import { type OreField, oreFieldOfRock, worldOreFieldsNear } from "./oreFields.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function launch(seed: number) {
  seedLaunches(seed * 7907);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  model.state.dialogue = null;
  return { flight: model.state.flight!, model };
}
const fieldsOf = (flight: FlightState, radius: number) =>
  worldOreFieldsNear(flightWorldContext(flight), 2, radius, { x: 0, y: 0 }).filter((field) =>
    oreFieldClear(field, flight),
  );

/** Moves Ada `offset` from a field and loads the world round her. */
function visit(flight: FlightState, field: OreField, offset = 1000): void {
  Object.assign(flight.player, { x: field.x + offset, y: field.y });
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  generateChunks(CONTENT, flight.player, flight);
}
const defendersOf = (flight: FlightState, { id }: OreField) =>
  flight.objects.filter(
    ({ enemy }) => enemy?.packId && encounterOf(enemy.packId) === oreDefencePackId(id),
  );

/** A flight beside a field that `wanted` defends, with its defence loaded. */
function defended(wanted: (defence: OreFieldDefence) => boolean) {
  const { flight, model } = launch(1);
  for (const field of fieldsOf(flight, 40000)) {
    const defence = oreFieldDefence(flight, field);
    if (!defence || !wanted(defence)) {
      continue;
    }
    visit(flight, field);
    if (defendersOf(flight, field).length) {
      return { defence, field, flight, model };
    }
  }
  throw new Error("No such field");
}

describe("ore field defence", () => {
  it("draws a group for one field in five and a frigate for one in twenty", () => {
    const { flight } = launch(1);
    const fields = fieldsOf(flight, 20000);
    const counts: Record<string, number> = {};
    let drawn = 0;
    for (let seed = 1; seed <= 60; seed++) {
      flight.encounterSeed = seed;
      for (const field of fields) {
        const kind = oreFieldDefence(flight, field)?.archetype ?? "none";
        counts[kind] = (counts[kind] ?? 0) + 1;
        drawn++;
      }
    }
    expect(drawn).toBeGreaterThan(2000);
    expect(Object.keys(counts).sort()).toEqual([
      "fighter",
      "frigate",
      "interceptor",
      "none",
      "swarm",
    ]);
    expect(counts.frigate! / drawn).toBeGreaterThan(0.035);
    expect(counts.frigate! / drawn).toBeLessThan(0.065);
    expect((counts.fighter! + counts.interceptor! + counts.swarm!) / drawn).toBeGreaterThan(0.17);
    expect((counts.fighter! + counts.interceptor! + counts.swarm!) / drawn).toBeLessThan(0.23);
    expect(counts.fighter).toBeGreaterThan(counts.swarm!);
    expect(counts.swarm).toBeGreaterThan(counts.interceptor!);
  });

  it("places nearly every drawn defence out of view, clear of the rocks and the platform", () => {
    let drawn = 0;
    let placed = 0;
    for (const seed of [1, 2, 3]) {
      const { flight } = launch(seed);
      const world = flightWorldContext(flight);
      for (const field of fieldsOf(flight, 30000).slice(0, 80)) {
        const defence = oreFieldDefence(flight, field);
        if (!defence) {
          continue;
        }
        drawn++;
        visit(flight, field);
        const ships = defendersOf(flight, field);
        if (!ships.length) {
          continue;
        }
        placed++;
        expect(ships).toHaveLength(defence.count + defence.escorts);
        const platform = flight.objects.find(({ id }) => id === `platform:${field.id}`);
        for (const ship of ships) {
          const reach = actorFootprint(flight, ship);
          expect(worldDistance(world, ship, flight.player)).toBeGreaterThan(1000);
          expect(worldDistance(world, ship, field)).toBeLessThan(
            ORE_FIELDS.diameter + ORE_FIELDS.defenceSteps.at(-1)!,
          );
          for (const other of [
            ...flight.objects.filter((rock) => oreFieldOfRock(rock) === field.id),
            ...(platform ? [platform] : []),
          ]) {
            expect(worldDistance(world, ship, other)).toBeGreaterThanOrEqual(
              reach + actorFootprint(flight, other),
            );
          }
        }
      }
    }
    expect(drawn).toBeGreaterThan(40);
    expect(placed / drawn).toBeGreaterThan(0.97);
  });

  it("gives a frigate its ordinary escorts, and a save holding them loads", () => {
    const { defence, field, flight, model } = defended(({ archetype }) => archetype === "frigate");
    const [least, most] = escortRange(spawnerStage(2, Math.hypot(field.x, field.y)), "frigate");
    expect(defence.escorts).toBeGreaterThanOrEqual(least);
    expect(defence.escorts).toBeLessThanOrEqual(most);
    const ids = defendersOf(flight, field).map(({ id }) => id);
    const resumed = relaunch(CONTENT, model.save()).state.flight!;
    expect(defendersOf(resumed, field).map(({ id }) => id)).toEqual(ids);
  });

  it("places the same defence again, without the ships defeated this flight", () => {
    const { field, flight } = defended(({ archetype }) => archetype !== "frigate");
    const ids = defendersOf(flight, field).map(({ id }) => id);
    const reload = () => {
      visit(flight, field, 9000);
      expect(defendersOf(flight, field)).toEqual([]);
      visit(flight, field);
      return defendersOf(flight, field).map(({ id }) => id);
    };
    expect(reload()).toEqual(ids);
    defendersOf(flight, field)[0]!.hp = 0;
    stepFlight(CONTENT, 0.001, idle, flight);
    expect(reload()).toEqual(ids.slice(1));
  });

  it.each([
    [
      "mined out",
      ({ flight }: ReturnType<typeof defended>, field: OreField) => {
        flight.objects = flight.objects.filter((object) => oreFieldOfRock(object) !== field.id);
        recordMinedOre(
          flight,
          field.rocks.map((_, index) => `${field.id}:${index}`),
        );
      },
    ],
    [
      "Captain Claim's",
      ({ flight }: ReturnType<typeof defended>, field: OreField) => {
        holdCartwheelClaimField(flight, field.id);
      },
    ],
    [
      "the mining patrol's",
      ({ flight }: ReturnType<typeof defended>, field: OreField) => {
        flight.cartwheelMiningPatrol = {
          actors: [],
          plan: { bypass: [{ x: field.x, y: field.y + 5000 }], fieldId: field.id },
        } as unknown as NonNullable<FlightState["cartwheelMiningPatrol"]>;
      },
    ],
  ])("leaves a field that is %s undefended", (_, claim) => {
    const at = defended(() => true);
    visit(at.flight, at.field, 9000);
    claim(at, at.field);
    visit(at.flight, at.field);
    expect(defendersOf(at.flight, at.field)).toEqual([]);
  });
});
