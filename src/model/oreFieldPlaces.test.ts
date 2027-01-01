import { expect, it } from "vitest";

import { CARTWHEEL_FIELD_LABELS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { oreFieldClear } from "./flight/index.ts";
import { generateChunks } from "./flight/worldGeneration.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { recordMinedOre } from "./minedOre.ts";
import { ORE_FIELD_ROLE, type OreField, oreFieldOfRock, worldOreFieldsNear } from "./oreFields.ts";
import { seededRockOre } from "./rockLoot.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

/** Ada parked `offset` from the open field nearest the flight's start, with it loaded. */
function besideField(offset: number) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const field = worldOreFieldsNear(flightWorldContext(flight), 2, 12000, flight.player).find((at) =>
    oreFieldClear(at, flight),
  )!;
  flight.player = { x: field.x + offset, y: field.y };
  exploreAround(model.state.progress[2], [flight.player]);
  generateChunks(CONTENT, field, flight);
  // Nothing but the field's rocks, so no other target or fight takes part.
  flight.objects = flight.objects.filter((object) => oreFieldOfRock(object) === field.id);
  expect(flight.objects.length).toBeGreaterThanOrEqual(6);
  return { field, flight, model };
}
const place = (model: GameModel, id: string) => model.map!.places.find((at) => at.id === id);
const marker = (model: GameModel, id: string) =>
  model.targetMarkers(GAME_AREA).find((at) => at.id === id);
const step = (model: GameModel) =>
  model.step(1 / 60, { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false });

it("finds an ore field by sensing it, names it in view and keeps it across flights", () => {
  const { field, model } = besideField(700);
  expect(place(model, field.id)).toBeUndefined();
  step(model);
  expect(place(model, field.id)).toMatchObject({ identified: false, label: "" });
  expect(marker(model, field.id)).toMatchObject({ identified: false });
  expect(model.conversation?.key ?? "").not.toContain(field.id);

  model.markerTargetDisplayed(field.id);
  expect(place(model, field.id)).toMatchObject({
    identified: true,
    label: CARTWHEEL_FIELD_LABELS.open,
    symbol: "destination",
  });
  expect(marker(model, field.id)).toMatchObject({ identified: true, symbol: "destination" });

  const resumed = relaunch(CONTENT, model.save());
  resumed.startGalaxy(2);
  expect(place(resumed, field.id)).toMatchObject({ label: CARTWHEEL_FIELD_LABELS.open });
});

it("greys a field with no rock left and keeps its marker, on screen and at the edge", () => {
  const { field, flight, model } = besideField(700);
  step(model);
  model.markerTargetDisplayed(field.id);
  const [last] = flight.objects.filter((object) => oreFieldOfRock(object) === field.id);
  flight.objects = [last!];
  expect(place(model, field.id)).not.toHaveProperty("minedOut");

  flight.objects = [];
  expect(place(model, field.id)).toMatchObject({
    label: CARTWHEEL_FIELD_LABELS.minedOut,
    minedOut: true,
  });
  const minedOut = { minedOut: true, zoneLabel: CARTWHEEL_FIELD_LABELS.minedOut };
  expect(marker(model, field.id)).toMatchObject({ ...minedOut, onScreen: false });
  flight.player = { x: field.x, y: field.y };
  expect(marker(model, field.id)).toMatchObject({ ...minedOut, onScreen: true });
  flight.objects = [last!];
  expect(marker(model, field.id)).toMatchObject({
    onScreen: true,
    zoneLabel: CARTWHEEL_FIELD_LABELS.open,
  });

  flight.objects = [];
  expect(model.toggleMapTracking(place(model, field.id)!)).toBe(true);
  expect(marker(model, field.id)).not.toHaveProperty("zoneLabel");
  expect(marker(model, field.id)).toMatchObject({
    minedOut: true,
    trackedLabel: CARTWHEEL_FIELD_LABELS.minedOut,
  });
});

const standing = (flight: FlightState, field: OreField) =>
  flight.objects.filter((object) => oreFieldOfRock(object) === field.id);
/** Loads the ground at the field with Ada beside it, after she was far from it. */
function visit(flight: FlightState, field: OreField) {
  for (const away of [9000, 700]) {
    Object.assign(flight.player, { x: field.x + away, y: field.y });
    worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  }
  generateChunks(CONTENT, field, flight);
  flight.objects = flight.objects.filter((object) => object.kind !== "enemy");
  return standing(flight, field);
}
/** Mines rocks of the field, one by one. */
function mine(model: GameModel, field: OreField, count = Infinity) {
  const flight = model.state.flight!;
  for (const rock of standing(flight, field).slice(0, count)) {
    rock.hp = 0;
    recordMinedOre(
      Object.assign(flight, { objects: flight.objects.filter((object) => object !== rock) }),
      [rock.id],
    );
  }
}

it("keeps mined rocks gone through leaving, a save and a new flight", () => {
  const { field, flight, model } = besideField(700);
  step(model);
  model.markerTargetDisplayed(field.id);
  const total = visit(flight, field).length;
  mine(model, field, 1);
  expect(visit(flight, field)).toHaveLength(total - 1);
  expect(place(model, field.id)).not.toHaveProperty("minedOut");
  mine(model, field);
  expect(visit(flight, field)).toEqual([]);
  Object.assign(flight.player, { x: field.x + 9000, y: field.y });
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  expect(place(model, field.id)).toMatchObject({ minedOut: true });

  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  resumed.continueGame();
  expect(visit(resumed.state.flight!, field)).toEqual([]);
  resumed.returnHome();
  resumed.state.dialogue = null;
  resumed.startGalaxy(2);
  expect(resumed.state.flight).not.toBe(flight);
  expect(visit(resumed.state.flight!, field)).toEqual([]);
  expect(place(resumed, field.id)).toMatchObject({ minedOut: true });
});

it("refills the first field when the sixth is mined out", () => {
  const { flight, model } = besideField(700);
  const fields = worldOreFieldsNear(flightWorldContext(flight), 2, 40000, flight.player)
    .filter((at) => oreFieldClear(at, flight))
    .slice(0, 6);
  for (const field of fields.slice(0, 5)) {
    expect(visit(flight, field).length).toBeGreaterThan(0);
    mine(model, field);
  }
  for (const field of fields.slice(0, 5)) {
    expect(visit(flight, field), field.id).toEqual([]);
  }
  visit(flight, fields[5]!);
  mine(model, fields[5]!);
  expect(visit(flight, fields[0]!).length).toBeGreaterThan(0);
  for (const field of fields.slice(1)) {
    expect(visit(flight, field), field.id).toEqual([]);
  }
});

it("records the rocks a step destroys", () => {
  const { field, flight, model } = besideField(700);
  const rock = standing(flight, field)[0]!;
  rock.hp = 0.001;
  flight.player = { x: rock.x + 60, y: rock.y };
  flight.objects = [rock];
  for (let frame = 0; frame < 240 && flight.objects.includes(rock); frame++) {
    model.step(1 / 60, { aim: { x: -1, y: 0 }, fire: true, move: { x: 0, y: 0 }, use: false });
  }
  expect(model.state.progress[2].minedOre).toEqual([
    { exhausted: true, id: field.id, others: 0, rocks: [Number(rock.id.split(":")[2])] },
  ]);
});

it("triples the ore of a field's rock, for about 64 a field", () => {
  const { flight } = besideField(700);
  for (const rock of flight.objects) {
    const { role, ...plain } = rock;
    expect(role).toBe(ORE_FIELD_ROLE);
    for (let seed = 0; seed < 50; seed++) {
      expect(seededRockOre(seed, rock)).toBe(3 * seededRockOre(seed, plain));
    }
  }
  const fields = worldOreFieldsNear(flightWorldContext(flight), 2, 40000, flight.player);
  let ore = 0;
  for (const field of fields) {
    for (const [index, rock] of field.rocks.entries()) {
      ore += seededRockOre(1, {
        ...rock,
        crystals: "crystals",
        hp: 1,
        id: `${field.id}:${index}`,
        kind: "rock",
        radius: 1,
        role: ORE_FIELD_ROLE,
      } as never);
    }
  }
  expect(fields.length).toBeGreaterThan(100);
  expect(ore / fields.length).toBeGreaterThan(60);
  expect(ore / fields.length).toBeLessThan(68);
});
