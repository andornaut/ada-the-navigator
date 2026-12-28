import { expect, it } from "vitest";

import { NEEDLE_CADENCE } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { asLaterFlight } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { spawnChapterEnemy } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A model in Needle beside Crossbow, whose saved state holds `extra` hardpoints besides its own. */
function besideCrossbow(...extra: string[]): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.state.prologueSeen = true;
  model.startGalaxy(4);
  const flight = model.state.flight!;
  asLaterFlight(flight);
  Object.assign(model.state.progress[4], { introduced: true, opened: true });
  model.state.dialogue = null;
  const site = { x: flight.player.x + 200, y: flight.player.y };
  spawnChapterEnemy(CONTENT, "capital", NEEDLE_CADENCE.id, site, flight, { home: site });
  const { hardpoints } = crossbow(model).enemy!;
  hardpoints.push(...extra.map((id) => ({ ...hardpoints.at(-1)!, id })));
  return model;
}

const crossbow = (model: GameModel) =>
  model.state.flight!.objects.find(({ id }) => id === NEEDLE_CADENCE.id)!;

it("continues a fight saved while Crossbow still had the turret it lost", () => {
  const model = relaunch(CONTENT, besideCrossbow("claw-right").save());
  const { hp } = crossbow(model);
  for (let step = 0; step < 200; step++) {
    model.step(0.05, idle);
    expect(model.state.flight!.enemyBeams?.map((beam) => beam.hardpointId) ?? []).not.toContain(
      "claw-right",
    );
  }
  expect(crossbow(model).hp).toBe(hp);
});

it("refuses a saved hardpoint that the hull does not have, or has twice", () => {
  expect(restoreSave(besideCrossbow().save())).not.toBeNull();
  expect(restoreSave(besideCrossbow("claw-middle").save())).toBeNull();
  expect(restoreSave(besideCrossbow("command").save())).toBeNull();
});
