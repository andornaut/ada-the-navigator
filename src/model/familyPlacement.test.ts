import { describe, expect, it } from "vitest";

import { whalesCurrent } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { FAMILY_CURRENT_DISTANCE, STORY_SPACING } from "../data/storyPlaces.ts";
import { CHARTING_RADIUS } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, namedRow } from "../testing/markdownTable.ts";
import { worldNearestOnCurrent } from "./currents.ts";
import { LATER_START_DISTANCE } from "./flight/destinationPlacement.ts";
import { familyLead } from "./flight/familyPlacement.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const SEEDS = 24;

function launch(seed: number): GameModel {
  seedLaunches(seed * 7907);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(3);
  return model;
}

const sites = (model: GameModel) => model.state.progress[3].requiredSites!;

function nextFlight(model: GameModel): void {
  model.state.flight!.dangerFor = 0;
  model.returnHome();
  readStory(model);
  model.startGalaxy(3);
}

/** A save whose family stands beside no current that leads back to Marlo, back on Earth. */
function savedElsewhere() {
  const model = launch(1);
  const world = flightWorldContext(model.state.flight!);
  const { whale } = sites(model);
  model.state.flight!.dangerFor = 0;
  model.returnHome();
  readStory(model);
  // Around Marlo at the middle of the leg range, the first bearing with no lead.
  const reach = (STORY_SPACING.least + STORY_SPACING.longestLeg) / 2;
  const family = Array.from({ length: 24 }, (_, index) => {
    const angle = (index * Math.PI) / 12;
    return { x: whale!.x + Math.cos(angle) * reach, y: whale!.y + Math.sin(angle) * reach };
  }).find((point) => familyLead(world, whale!, point) === 0)!;
  sites(model).family = { ...family };
  return { family, model, progress: model.state.progress[3] };
}

it("takes the family's distance from rules.md", () => {
  const { least, most } = FAMILY_CURRENT_DISTANCE;
  const row = namedRow(
    gameplayDoc("rules.md"),
    "Distance from the family to the centre line of its current",
  );
  expect(row.Value).toBe(`${least} to ${most}`);
});

it("places the family beside the whales' current, which leads back to Marlo, for every seed", () => {
  for (let seed = 1; seed <= SEEDS; seed++) {
    const model = launch(seed);
    const flight = model.state.flight!;
    const world = flightWorldContext(flight);
    const { family, holodisk, whale } = sites(model);
    expect(familyLead(world, whale!, family!), `seed ${seed}`).toBeGreaterThan(0);
    const { distance } = worldNearestOnCurrent(world, whalesCurrent(world, 3, family!)!, family!);
    expect(distance).toBeGreaterThanOrEqual(FAMILY_CURRENT_DISTANCE.least);
    expect(distance).toBeLessThanOrEqual(FAMILY_CURRENT_DISTANCE.most);
    const leg = worldDistance(world, whale!, family!);
    expect(leg).toBeGreaterThanOrEqual(STORY_SPACING.least);
    expect(leg).toBeLessThanOrEqual(STORY_SPACING.longestLeg);
    expect(worldDistance(world, holodisk!, family!)).toBeGreaterThanOrEqual(STORY_SPACING.least);
    expect(Math.hypot(family!.x, family!.y)).toBeGreaterThanOrEqual(LATER_START_DISTANCE);
    expect(Math.hypot(family!.x, family!.y)).toBeLessThanOrEqual(CHARTING_RADIUS);
    const plan = flight.requiredPlans!.family!;
    expect("actors" in plan && worldDistance(world, plan.actors[0]!, family!)).toBeLessThan(400);
  }
});

describe("a save's family", () => {
  it("keeps its site through Continue and later flights", () => {
    const model = launch(4);
    const before = structuredClone(sites(model));
    const resumed = relaunch(CONTENT, model.save());
    expect(sites(resumed)).toEqual(before);
    nextFlight(resumed);
    expect(sites(resumed)).toEqual(before);
  });

  it("moves beside a current while Ada has not found it", () => {
    const { family, model } = savedElsewhere();
    model.startGalaxy(3);
    const world = flightWorldContext(model.state.flight!);
    expect(sites(model).family).not.toEqual(family);
    expect(familyLead(world, sites(model).whale!, sites(model).family!)).toBeGreaterThan(0);
  });

  it.each(["sensed", "identified"] as const)("stays where Ada has %s it", (knowledge) => {
    const { family, model, progress } = savedElsewhere();
    progress.markerKnowledge = { family: knowledge };
    model.startGalaxy(3);
    expect(sites(model).family).toEqual(family);
  });

  it("stays once Marlo's quest has shown Ada where it is", () => {
    const { family, model, progress } = savedElsewhere();
    Object.assign(progress, { introduced: true, known: ["whale"], stage: 1 });
    model.startGalaxy(3);
    expect(sites(model).family).toEqual(family);
  });
});
