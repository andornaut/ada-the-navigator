import { describe, expect, it } from "vitest";

import { ASTEROID_ART } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { seedLaunches, supportEntropy } from "../testing/launch.ts";
import { asteroidSize } from "./asteroids.ts";
import { drawnOreFields, oreFieldPlacesNear } from "./cartwheel/fields/index.ts";
import { holdingFields } from "./flight/index.ts";
import { generateChunks } from "./flight/worldGeneration.ts";
import { GameModel } from "./game/index.ts";
import { worldRecordObjectRemoval, worldSyncFlightRegion } from "./geography.ts";
import { type OreField, oreFieldOfRock } from "./oreFields.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDelta, worldDistance } from "./world/index.ts";

function launch(seed: number) {
  seedLaunches(seed * 7907);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  model.state.dialogue = null;
  return { flight: model.state.flight!, model };
}

/** Flies Ada's place to a point and loads the world round it. */
function visit(flight: FlightState, { x, y }: { x: number; y: number }): void {
  Object.assign(flight.player, { x, y });
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  generateChunks(CONTENT, flight.player, flight);
}

const rocksOf = (flight: FlightState, { id }: OreField) =>
  flight.objects.filter((object) => object.kind === "rock" && oreFieldOfRock(object) === id);

const footprint = new Map<string | undefined, number>(
  ASTEROID_ART.asteroids.map((shape) => [shape.id, shape.footprintRadius]),
);

const SEEDS = Array.from({ length: 12 }, (_, index) => index + 1);

describe("Cartwheel's holding points", () => {
  it.each(SEEDS)("have 5 to 7 ore rocks clear of the middle and the lane, seed %i", (seed) => {
    const { flight } = launch(seed);
    const world = flightWorldContext(flight);
    const fields = holdingFields(flight);
    expect(fields.map(({ id }) => id)).toEqual(["holding:miner", "holding:visitors"]);
    const [miner, visitors] = fields as [OreField, OreField];
    // The hub stands midway between them.
    const across = worldDelta(world, miner, visitors);
    const hub = { x: miner.x + across.x / 2, y: miner.y + across.y / 2 };
    for (const field of fields) {
      expect(worldDistance(world, hub, field)).toBeCloseTo(900, 6);
      // Off to the side, so that Ada's own clearance keeps no rock out.
      visit(flight, { x: field.x + 700, y: field.y + 700 });
      const rocks = rocksOf(flight, field);
      expect(rocks).toHaveLength(field.rocks.length);
      expect(rocks.length).toBeGreaterThanOrEqual(5);
      expect(rocks.length).toBeLessThanOrEqual(7);
      expect(rocks.filter((rock) => asteroidSize(rock) === "large")).toHaveLength(2);
      const toHub = worldDelta(world, field, hub);
      for (const rock of rocks) {
        expect(rock.crystals).toBe(ASTEROID_ART.crystals.selection.oreField);
        const reach = footprint.get(rock.asteroid)!;
        const at = worldDelta(world, field, rock);
        const distance = Math.hypot(at.x, at.y);
        expect(distance - reach).toBeGreaterThanOrEqual(200);
        expect(distance + reach).toBeLessThanOrEqual(ORE_FIELDS.diameter / 2);
        const along = (at.x * toHub.x + at.y * toHub.y) / 900;
        const aside = Math.abs(at.x * toHub.y - at.y * toHub.x) / 900;
        if (along > 0) {
          expect(aside - reach).toBeGreaterThanOrEqual(120);
        }
      }
      // Nothing guards it, and no other rock stands among them.
      expect(flight.objects.some(({ id }) => id === `platform:${field.id}`)).toBe(false);
      for (const other of flight.objects) {
        if (other.kind === "rock" && oreFieldOfRock(other) !== field.id) {
          expect(worldDistance(world, field, other)).toBeGreaterThan(ORE_FIELDS.diameter / 2);
        }
      }
    }
  });

  it("draw the scenery of an ore field and are no place of their own", () => {
    const { flight, model } = launch(3);
    const field = holdingFields(flight)[0]!;
    visit(flight, field);
    exploreAround(model.state.progress[2], [flight.player]);
    expect(drawnOreFields(flight, 2000).map(({ id }) => id)).toContain(field.id);
    const places = oreFieldPlacesNear(flight, model.state.progress[2], 2000, () => true);
    expect(places.map(({ id }) => id)).not.toContain(field.id);
  });

  it("keep a mined rock gone for the flight, through a save, until the next flight", () => {
    const { flight, model } = launch(3);
    const field = holdingFields(flight)[0]!;
    const beside = { x: field.x + 700, y: field.y + 700 };
    visit(flight, beside);
    const [mined, struck] = rocksOf(flight, field) as [
      FlightState["objects"][number],
      FlightState["objects"][number],
    ];
    const total = field.rocks.length;
    worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, mined, flight);
    flight.objects = flight.objects.filter((object) => object !== mined);
    struck.hp = 1;
    visit(flight, { x: field.x + 9000, y: field.y });
    expect(rocksOf(flight, field)).toEqual([]);

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    const again = resumed.state.flight!;
    expect(again.player.x).toBe(flight.player.x);
    visit(again, beside);
    const rocks = rocksOf(again, field);
    expect(rocks).toHaveLength(total - 1);
    expect(rocks.some(({ id }) => id === mined.id)).toBe(false);
    expect(rocks.find(({ id }) => id === struck.id)!.hp).toBe(1);

    resumed.returnHome();
    resumed.state.dialogue = null;
    resumed.startGalaxy(2);
    const next = resumed.state.flight!;
    expect(next).not.toBe(again);
    visit(next, beside);
    expect(rocksOf(next, holdingFields(next)[0]!)).toHaveLength(total);
  });
});
