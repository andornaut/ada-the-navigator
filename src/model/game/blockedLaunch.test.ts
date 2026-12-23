import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { relaunch } from "../../testing/launch.ts";
import { supportEntropy } from "../../testing/launchSeeds.ts";
import { createUnpopulatedFlight, populateRequiredFlight } from "../flight/index.ts";
import { GameModel } from "./gameModel.ts";

type Sites = Record<string, { x: number; y: number }>;

/** A campaign back at boarding after one Sunflower flight, its undiscovered sites at `sites`. */
function boarding(sites?: Sites): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  model.returnHome();
  if (sites) {
    model.state.progress[1].requiredSites = sites;
  }
  return relaunch(CONTENT, model.save());
}

const sitesOf = (model: GameModel): Sites =>
  structuredClone(model.state.progress[1].requiredSites!);

it("launches Sunflower from a save whose undiscovered sites crowd a guard, at new positions that persist", () => {
  // Three sites on one point leave too little clear ground for every route guard.
  const crowded = { x: 5000, y: 0 };
  const model = boarding({ growers: crowded, salvagers: crowded, workshop: crowded });
  model.startGalaxy(1);
  expect(model.state.mode).toBe("space");
  const sites = sitesOf(model);
  expect(Object.keys(sites).sort()).toEqual(["growers", "salvagers", "workshop"]);
  for (const [id, site] of Object.entries(sites)) {
    expect(site).not.toEqual(crowded);
    // The planned site and its guard stand where the save now remembers them.
    expect(model.state.flight!.requiredPlans![id]).toMatchObject({ site });
  }
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.mode).toBe("space");
  expect(sitesOf(resumed)).toEqual(sites);
  resumed.returnHome();
  const again = relaunch(CONTENT, resumed.save());
  again.startGalaxy(1);
  expect(again.state.mode).toBe("space");
  expect(sitesOf(again)).toEqual(sites);
});

it("keeps a fitting save's remembered sites exactly", () => {
  const model = boarding();
  const sites = sitesOf(model);
  expect(Object.keys(sites).sort()).toEqual(["growers", "salvagers", "workshop"]);
  model.startGalaxy(1);
  expect(model.state.mode).toBe("space");
  expect(sitesOf(model)).toEqual(sites);
});

it("changes nothing when planning at the remembered sites is blocked", () => {
  const crowded = { x: 5000, y: 0 };
  const model = boarding({ growers: crowded, salvagers: crowded, workshop: crowded });
  const progress = model.state.progress[1];
  const before = structuredClone(progress);
  const flight = createUnpopulatedFlight(CONTENT, 1, 173);
  const untouched = structuredClone(flight);
  expect(
    populateRequiredFlight(CONTENT, progress, ["growers", "workshop", "salvagers"], flight),
  ).toMatchObject({ status: "blocked" });
  expect(progress).toEqual(before);
  expect(flight).toEqual(untouched);
});
