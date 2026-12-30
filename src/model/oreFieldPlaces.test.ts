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
import { ORE_FIELD_ROLE, oreFieldOfRock, worldOreFieldsNear } from "./oreFields.ts";
import { seededRockOre } from "./rockLoot.ts";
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

it("greys a field with no rock left and drops its edge marker", () => {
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
  expect(marker(model, field.id)).toBeUndefined();

  // Tracked, its pin names it in view alone.
  expect(model.toggleMapTracking(place(model, field.id)!)).toBe(true);
  expect(marker(model, field.id)).toBeUndefined();
  flight.player = { x: field.x, y: field.y };
  expect(marker(model, field.id)).toMatchObject({
    minedOut: true,
    trackedLabel: CARTWHEEL_FIELD_LABELS.minedOut,
  });

  // Its rocks return once its ground loads again.
  flight.chunks = [];
  expect(place(model, field.id)).toMatchObject({ label: CARTWHEEL_FIELD_LABELS.open });
});

it("doubles the ore of a field's rock, for about 26 a field", () => {
  const { flight } = besideField(700);
  for (const rock of flight.objects) {
    const { role, ...plain } = rock;
    expect(role).toBe(ORE_FIELD_ROLE);
    for (let seed = 0; seed < 50; seed++) {
      expect(seededRockOre(seed, rock)).toBe(2 * seededRockOre(seed, plain));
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
  expect(ore / fields.length).toBeGreaterThan(24);
  expect(ore / fields.length).toBeLessThan(28);
});
