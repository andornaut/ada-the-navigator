import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createUnpopulatedFlight, populateRequiredChapterFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { initNeedle } from "./needle/runtime/index.ts";

it("initializes authored G4 sites before any optional chunks without changing known sites", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const progress = model.state.progress[4];
  const flight = createUnpopulatedFlight(CONTENT, 4, 173, model.state.economy, 301);
  populateRequiredChapterFlight(CONTENT, progress, flight, () => {
    expect(flight.chunks).toEqual([]);
    initNeedle({ content: CONTENT, flight, progress });
    expect(flight.chunks).toEqual([]);
    expect(flight.objects.length).toBeGreaterThan(0);
    expect(flight.objects.every((object) => object.kind === "destination")).toBe(true);
    expect(progress.known).toEqual([]);
  });
  expect(flight.chunks.length).toBeGreaterThan(0);
  expect(progress.known).toEqual([]);
});

it("keeps actual G4 launch knowledge queries read-only and retains exact chapter actors on Continue", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 3, 4];
  model.state.prologueSeen = true;
  model.state.progress[4].opened = true;
  model.startGalaxy(4);
  const flight = model.state.flight!;
  const before = structuredClone(model.state);
  const known = model.state.progress[4].known;
  expect(known).toEqual([]);
  expect(
    model.map!.places.filter(({ id }) => ["needlePractice", "needleEye", "holodisk"].includes(id)),
  ).toEqual([]);
  expect(
    model
      .targetMarkers(GAME_AREA)
      .filter(({ id }) => ["needlePractice", "needleEye", "holodisk"].includes(id)),
  ).toEqual([]);
  void model.quests;
  void model.contextQuestDetails;
  expect(model.state).toEqual(before);
  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  resumed.continueGame();
  expect(resumed.state.flight).toEqual(flight);
  expect(resumed.state.progress[4].known).toEqual(known);
});
