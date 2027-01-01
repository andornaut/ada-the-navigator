import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import {
  completeCartwheelHubIntroductionFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch } from "../testing/launch.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { oreFieldClear } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { oreFieldOfRock, worldOreFieldsNear } from "./oreFields.ts";
import { flightWorldContext, periodicWorldGrid, worldCellAt, worldCellKey } from "./world/index.ts";

it("offers two independently trackable real fields and drops a depleted choice", () => {
  const model = new GameModel(CONTENT, () => 173, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.state.progress[2].opened = true;
  model.startGalaxy(2);
  visitCartwheelHubFixture(CONTENT, model);
  expect(model.map!.places.filter(({ id }) => id.startsWith("ore:"))).toEqual([]);
  completeCartwheelHubIntroductionFixture(model);
  const flight = model.state.flight!;
  const world = flightWorldContext(flight);
  const before = model.save();
  const fields = model.map!.places.filter(({ id }) => id.startsWith("ore:"));
  expect(fields).toHaveLength(2);
  expect(fields[0]!.id).not.toBe(fields[1]!.id);
  expect(model.save()).toBe(before);
  const seeded = fields.map((place) => {
    expect(place).toMatchObject({ identified: true, label: "Ore field", travel: false });
    const field = worldOreFieldsNear(world, 2, 1, place).find(({ id }) => id === place.id)!;
    expect(field).toBeDefined();
    expect(oreFieldClear(field, flight)).toBe(true);
    return field;
  });

  for (const place of fields) {
    expect(model.toggleMapTracking(place)).toBe(true);
    expect(model.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: place.id, trackedLabel: "Ore field" }),
    );
  }
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.flight?.track).toEqual({
    id: fields[1]!.id,
    kind: "point",
  });
  const restored = resumed.state.flight!;
  // A loaded field with no rock left.
  const grid = periodicWorldGrid(world, CONTENT.tuning.chunkSize);
  restored.chunks.push(worldCellKey(grid, worldCellAt(grid, seeded[1]!)));
  restored.objects = restored.objects.filter((object) => oreFieldOfRock(object) !== seeded[1]!.id);
  const available = resumed.map!.places.filter(({ id }) => id.startsWith("ore:"));
  expect(available.some(({ id }) => id === fields[0]!.id)).toBe(true);
  expect(available.some(({ id }) => id === fields[1]!.id)).toBe(false);
  // The tracked field keeps its marker.
  expect(resumed.targetMarkers(GAME_AREA)).toContainEqual(
    expect.objectContaining({ id: fields[1]!.id, trackedLabel: "Ore field (mined out)" }),
  );
});
