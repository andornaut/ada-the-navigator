import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { galaxyEncounters } from "../data/enemyCatalog.ts";
import { BUILT, byPosition, GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, supportEntropy } from "../testing/launch.ts";
import { currentInCell } from "./currents.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { oreFieldInCell } from "./oreFields.ts";
import { stationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";

const PLACEHOLDERS = [4, 5, 6] as const satisfies readonly GalaxyNumber[];
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

// Every object a flight loads across a wide spread of its galaxy.
function flown(galaxy: GalaxyNumber): SpaceObject[] {
  const flight = createFlight(CONTENT, galaxy, 7, { known: [] });
  const seen = new Map<string, SpaceObject>();
  for (let x = -12000; x <= 12000; x += 4000) {
    for (let y = -12000; y <= 12000; y += 4000) {
      flight.player = { x, y };
      stepFlight(CONTENT, 0.001, idle, flight);
      for (const object of flight.objects) {
        seen.set(object.id, object);
      }
    }
  }
  return [...seen.values()];
}

// Reads story pages, the second choice on choice pages, until the unlocked galaxies change.
function readToUnlock(model: GameModel): void {
  const before = model.state.unlocked.length;
  for (let turn = 0; turn < 60 && model.state.unlocked.length === before; turn++) {
    const page = model.storyView?.page;
    if (!page) {
      return;
    }
    if (page.choices) {
      model.storyChoose(Math.min(1, page.choices.length - 1));
    } else {
      model.storyNext();
    }
  }
}

// A galaxy's quest done and its holodisk in, flown, so returning home plays its resolution.
function questDone(galaxy: GalaxyNumber, unlocked: GalaxyNumber[]): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked });
  for (const id of GALAXY_NUMBERS) {
    model.state.progress[id].opened = true;
  }
  model.startGalaxy(galaxy);
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    introduced: true,
    questComplete: true,
    stage: galaxy === 1 ? 4 : 5,
  });
  return model;
}

describe("placeholder galaxies under an explicit incomplete-roster fixture", () => {
  const productionRoster = [...BUILT];
  const acceptedCatalogs = new Map(
    PLACEHOLDERS.map((galaxy) => [galaxy, [...landmarkSites(galaxy)]]),
  );
  const built = BUILT as Set<GalaxyNumber>;
  beforeEach(() => {
    for (const galaxy of PLACEHOLDERS) {
      built.delete(galaxy);
    }
  });
  afterEach(() => {
    built.clear();
    for (const galaxy of productionRoster) {
      built.add(galaxy);
    }
    expect([...BUILT]).toEqual(productionRoster);
  });
  it.each(PLACEHOLDERS)(
    "galaxy %i flies with generic enemies, rocks and its stations",
    (galaxy) => {
      const objects = flown(galaxy);
      const kinds = new Set(objects.map(({ kind }) => kind));
      expect(kinds.has("enemy")).toBe(true);
      expect(kinds.has("rock")).toBe(true);
      // No story destinations or current debris; ore fields are checked below.
      expect(kinds.has("destination")).toBe(false);
      expect(objects.some((object) => object.river)).toBe(false);
      // Enemies come from the tuning table it reads, the built galaxy before it on the route.
      const roster = new Set<string>(
        byPosition(galaxyEncounters, galaxy).map(({ archetype }) => archetype),
      );
      for (const object of objects.filter(({ kind }) => kind === "enemy")) {
        expect(roster.has(object.enemy!.archetype), object.enemy!.archetype).toBe(true);
      }
      // Seeded stations retain their spacing and the accepted landmark catalog survives the fixture.
      const stations = stationsNear(ECONOMY, galaxy, 40000, { x: 0, y: 0 });
      expect(stations.length).toBeGreaterThan(0);
      expect(Number.isFinite(ECONOMY.station.minimumSpacing)).toBe(true);
      expect(ECONOMY.station.minimumSpacing).toBeGreaterThan(0);
      for (const [index, a] of stations.entries()) {
        for (const b of stations.slice(index + 1)) {
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(
            ECONOMY.station.minimumSpacing,
          );
        }
      }
      expect(acceptedCatalogs.get(galaxy)!.length).toBeGreaterThan(0);
      expect(landmarkSites(galaxy)).toEqual(acceptedCatalogs.get(galaxy));
      for (let x = -4; x <= 4; x++) {
        for (let y = -4; y <= 4; y++) {
          expect(currentInCell(galaxy, { x, y })).toBeNull();
          expect(oreFieldInCell(galaxy, { x, y })).toBeNull();
        }
      }
    },
  );

  it.each(PLACEHOLDERS)("galaxy %i has no story, holodisk or objective", (galaxy) => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    Object.assign(model.state, {
      prologueSeen: true,
      started: true,
      unlocked: [...GALAXY_NUMBERS],
    });
    model.startGalaxy(galaxy);
    expect(model.state.flight?.galaxy).toBe(galaxy);
    expect(model.objective).toBe("");
    for (let step = 0; step < 200; step++) {
      model.step(0.05, { ...idle, move: { x: 1, y: 0 } });
      // Rocks and enemies play no part in the story state, and stepping them dominates the cost,
      // including those generated as Ada enters new chunks.
      const flight = model.state.flight!;
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy" && kind !== "rock");
    }
    expect(model.state.progress[galaxy]).toMatchObject({ holodisk: false, known: [], stage: 0 });
    expect(model.state.flight!.objects.some(({ kind }) => kind === "destination")).toBe(false);
    expect(model.state.flight!.phantom).toBeUndefined();
    expect(model.state.progress[galaxy].phantom).toBeUndefined();
  });
});

describe("unlocking along the route", () => {
  it("unlocks Whirlpool after Sunflower", () => {
    const model = questDone(1, [1]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3]);
    // The route map flies the ship from Sunflower to Whirlpool, then rests there.
    expect(model.routeFlight).toEqual({ from: 1, opened: [2], to: 2 });
    model.finishRouteFlight();
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.selectedPosition).toBe(2);
  });

  it("unlocks only Needle after Whirlpool and selects its mounted story", () => {
    const model = questDone(3, [1, 3]);
    model.returnHome();
    readStory(model, 1);
    expect(model.state.unlocked).toEqual([1, 3, 4]);
    // The route animation advances exactly one mounted chapter.
    expect(model.routeFlight).toEqual({ from: 2, opened: [3], to: 3 });
    expect(model.galaxyMapSelection).toBe(3);
    model.finishRouteFlight();
    // Needle's mounted story becomes the next selected chapter.
    expect(model.galaxyMapSelection).toBe(4);
    expect(model.selectedPosition).toBe(3);
    // Selection can return to Whirlpool and launch its existing chapter.
    model.stepGalaxy(-1);
    expect(model.galaxyMapSelection).toBe(3);
    expect(model.jump()).toBe(true);
    expect(model.state.flight?.galaxy).toBe(3);
  });

  it("announces a new galaxy only when one with a built story unlocks", () => {
    // Whirlpool unlocks the mounted Needle chapter.
    const whirlpool = questDone(3, [1, 3]);
    whirlpool.returnHome();
    readToUnlock(whirlpool);
    expect(whirlpool.state.unlocked).toEqual([1, 3, 4]);
    expect(whirlpool.state.announceGalaxy).toBe(true);
    // Cartwheel unlocks the mounted Phantom chapter and announces it.
    const cartwheel = questDone(2, [1, 3, 4, 5, 2]);
    cartwheel.returnHome();
    readToUnlock(cartwheel);
    expect(cartwheel.state.unlocked).toEqual([1, 3, 4, 5, 2, 6]);
    expect(cartwheel.state.announceGalaxy).toBe(true);
    readStory(cartwheel, 1);
    cartwheel.finishRouteFlight();
    expect(cartwheel.galaxyMapSelection).toBe(6);
    expect(cartwheel.selectedPosition).toBe(6);
  });
});
