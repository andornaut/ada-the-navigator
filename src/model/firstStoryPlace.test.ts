import { beforeEach, describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ENEMY_NAVIGATION } from "../data/enemyCatalog.ts";
import {
  FIRST_STORY_DISTANCE,
  FIRST_STORY_PLACES,
  HOSTILE_STATION_CLEARANCE,
} from "../data/firstStoryPlace.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { CURRENTS } from "../data/galaxyFeatures.ts";
import { enemyPerception, TALK_RANGE } from "../data/ranges.ts";
import { STORY_PLACES } from "../data/storyPlaces.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { readStory, relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, namedRow } from "../testing/markdownTable.ts";
import { worldCurrentsNear, worldInCurrent, worldNearestOnCurrent } from "./currents.ts";
import { recordFlownPath } from "./explored.ts";
import { besideHostileStation, ensureDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { hostileStationSites } from "./hostileStations/index.ts";
import { planHostileStationFormation } from "./hostileStations/schedule.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const DRAWN = GALAXY_NUMBERS;
type Drawn = GalaxyNumber;
/** The galaxies whose launch plans every story place with its route guard. */
const PLANNED: readonly GalaxyNumber[] = [1, 2, 3];
const SEEDS = 8;

function launch(galaxy: Drawn, seed: number): GameModel {
  seedLaunches(seed * 7907);
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  return model;
}

/** The first story place as flown, from the flight's first step. */
function place(model: GameModel): Vec {
  model.step(0.01, IDLE);
  const flight = model.state.flight!;
  const id = FIRST_STORY_PLACES[flight.galaxy];
  const { x, y } = flight.objects.find((object) => object.id === id)!;
  return { x, y };
}

function relaunchFromEarth(model: GameModel, galaxy: Drawn): GameModel {
  model.state.flight!.dangerFor = 0;
  model.returnHome();
  readStory(model);
  model.startGalaxy(galaxy);
  return model;
}

/** A save holding the first place where every flight once placed it. */
function savedAtLaunchSite(galaxy: Drawn) {
  const model = launch(galaxy, 1);
  const id = FIRST_STORY_PLACES[galaxy]!;
  const site = { x: 0, y: -2400 };
  const progress = model.state.progress[galaxy];
  model.state.flight = null;
  model.state.mode = "home";
  progress.requiredSites = { [id]: { ...site } };
  return { id, model, progress, site };
}

beforeEach(() => {
  seedLaunches(839);
});

it("takes the start distance from rules.md", () => {
  const row = namedRow(gameplayDoc("rules.md"), "Drawn places, Phantom's flagship");
  expect(row.Value).toBe(String(FIRST_STORY_DISTANCE.least));
});

describe.each(DRAWN)("galaxy %i's first story place", (galaxy) => {
  it("has a clear site for every seed, its route guard beside it, from the flight's start", () => {
    const sites = Array.from({ length: SEEDS }, (_, index) => {
      const model = launch(galaxy, index + 1);
      const at = place(model);
      const flight = model.state.flight!;
      const world = flightWorldContext(flight);
      const from = Math.hypot(at.x, at.y);
      expect(from).toBeGreaterThanOrEqual(FIRST_STORY_DISTANCE.least);
      expect(from).toBeLessThanOrEqual(FIRST_STORY_DISTANCE.most);
      expect(besideHostileStation(flight, at)).toBe(false);
      if (PLANNED.includes(galaxy)) {
        const guard = [...flight.objects, ...Object.values(flight.world.notables)].find(
          (object) => object?.id === `route:${FIRST_STORY_PLACES[galaxy]}`,
        )!;
        expect(worldDistance(world, guard, at)).toBeLessThan(400);
        expect(Object.keys(model.state.progress[galaxy].requiredSites!).sort()).toEqual(
          [...STORY_PLACES[galaxy]!.places].sort(),
        );
      }
      return at;
    });
    expect(new Set(sites.map(({ x }) => x)).size).toBe(SEEDS);
    // Half the circle's area lies beyond 0.71 of its radius, so sites fall on both sides of it.
    const outer = sites.filter(({ x, y }) => Math.hypot(x, y) > FIRST_STORY_DISTANCE.most * 0.71);
    expect(outer.length).toBeGreaterThan(0);
    expect(outer.length).toBeLessThan(SEEDS);
  });

  it("stays in place through Continue and Earth, and moves on Restart", () => {
    let model = launch(galaxy, 5);
    const at = place(model);
    model = relaunch(CONTENT, model.save());
    expect(place(model)).toEqual(at);
    expect(place(relaunchFromEarth(model, galaxy))).toEqual(at);
    model.backToTitle();
    model.restart();
    model.state.unlocked = [...GALAXY_NUMBERS];
    model.startGalaxy(galaxy);
    expect(place(model)).not.toEqual(at);
  });

  it.each(["sensed", "identified"] as const)("keeps a save's site once %s", (knowledge) => {
    const { id, model, progress, site } = savedAtLaunchSite(galaxy);
    progress.markerKnowledge = { [id]: knowledge };
    model.startGalaxy(galaxy);
    expect(place(model)).toEqual(site);
  });

  it("keeps a save's site once its quest has begun", () => {
    const { id, model, progress, site } = savedAtLaunchSite(galaxy);
    Object.assign(progress, { introduced: true, stage: 1 });
    progress.known.push(id);
    model.startGalaxy(galaxy);
    expect(place(model)).toEqual(site);
  });

  it("keeps a save's site once another of the chapter's places is on its map", () => {
    const { id, model, progress, site } = savedAtLaunchSite(galaxy);
    const other = STORY_PLACES[galaxy]!.places.find((place) => place !== id);
    if (other === undefined) {
      return;
    }
    progress.markerKnowledge = { [other]: "sensed" };
    model.startGalaxy(galaxy);
    expect(place(model)).toEqual(site);
  });

  it("draws a site for a save that never had the place on its map", () => {
    const { model, progress, site } = savedAtLaunchSite(galaxy);
    model.startGalaxy(galaxy);
    const at = place(model);
    expect(at).not.toEqual(site);
    expect(Math.hypot(at.x, at.y)).toBeGreaterThanOrEqual(FIRST_STORY_DISTANCE.least);
    expect(progress.known).toEqual([]);
  });
});

it("keeps the whale of a mostly mapped Whirlpool save that saw it and never visited", () => {
  const { model, progress, site } = savedAtLaunchSite(3);
  progress.markerKnowledge = { whale: "identified" };
  for (let y = -24_000; y <= 24_000; y += 2000) {
    for (let x = -24_000; x <= 24_000; x += 2000) {
      if (Math.hypot(x, y) < 24_000) {
        progress.explored = recordFlownPath(progress.explored, { x, y }, { x, y });
      }
    }
  }
  model.startGalaxy(3);
  const resumed = relaunch(CONTENT, model.save());
  expect(place(resumed)).toEqual(site);
  expect(resumed.map!.mapped).toBeGreaterThan(85);
  expect(resumed.map!.places.find(({ id }) => id === "whale")).toMatchObject({
    identified: true,
    taskCategory: "story",
    ...site,
  });
});

it.each([7])("leaves room for Hammer off the outposts' circuit on seed %i", (seed) => {
  const model = launch(1, seed);
  place(model);
  const progress = model.state.progress[1];
  Object.assign(progress, {
    holodisk: true,
    introduced: true,
    known: [...STORY_PLACES[1]!.places],
    questComplete: true,
    stage: 4,
  });
  relaunchFromEarth(model, 1);
  const { salvagers } = progress.requiredSites!;
  model.state.flight!.player = { x: salvagers!.x, y: salvagers!.y + 200 };
  model.step(0.01, IDLE);
  expect(progress.capitalBoss?.phase).toBe("active");
});

describe("Cartwheel's hub and the hostile stations", () => {
  it("keeps every station's defenders from seeing Ada at the hub and its ships", () => {
    const site = { id: "station", x: 0, y: 0 };
    const formation = planHostileStationFormation(
      { galaxy: 2 },
      { bodyId: "station", defenderIds: ["defender"] },
      site,
    )!;
    const { x, y } = formation.defenders[0]!.point;
    const patrol = 2 * ENEMY_NAVIGATION.patrolRadius[1];
    const berths = Object.values(CARTWHEEL_STORY_SHIPS.destinations).map((at) =>
      Math.hypot(at.x, at.y),
    );
    expect(HOSTILE_STATION_CLEARANCE).toBeGreaterThanOrEqual(
      Math.hypot(x, y) + patrol + enemyPerception(2) + Math.max(...berths) + TALK_RANGE,
    );
  });

  // Seeds whose first clear position is 201 to 1545 from a station's site.
  it.each([291, 1841])("stand apart on seed %i", (seed) => {
    const model = launch(2, seed);
    const at = place(model);
    const flight = model.state.flight!;
    const world = flightWorldContext(flight);
    const reach = 3000;
    const sites = hostileStationSites(
      { ...world, galaxy: 2, geographySeed: flight.seed },
      { height: 2 * reach, width: 2 * reach, x: at.x - reach, y: at.y - reach },
    );
    for (const site of sites) {
      expect(worldDistance(world, site, at)).toBeGreaterThanOrEqual(HOSTILE_STATION_CLEARANCE);
    }
  });
});

it("moves Cartwheel's miner and visitors with the hub", () => {
  const model = launch(2, 3);
  const hub = place(model);
  const flight = model.state.flight!;
  for (const [id, offset] of Object.entries(CARTWHEEL_STORY_SHIPS.destinations)) {
    const at = ensureDestination(CONTENT, id, flight);
    expect(at.x).toBeCloseTo(hub.x + offset.x);
    expect(at.y).toBeCloseTo(hub.y + offset.y);
  }
});

describe("Marlo", () => {
  it("is on the centre line of a current without a debris river, clear of its fades", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const model = launch(3, seed);
      const at = place(model);
      const world = flightWorldContext(model.state.flight!);
      const [current] = worldCurrentsNear(world, 3, 0, at);
      const { arc, distance } = worldNearestOnCurrent(world, current!, at);
      expect(distance).toBeLessThan(0.01);
      expect(current!.debris).toBe(false);
      expect(arc).toBeGreaterThanOrEqual(CURRENTS.fade);
      expect(arc).toBeLessThanOrEqual(current!.length - CURRENTS.fade);
    }
  });

  it("and the rocks around hold still while the flow carries Ada", () => {
    const model = launch(3, 2);
    const at = place(model);
    const flight = model.state.flight!;
    const trapped = () =>
      flight.objects
        .filter(({ id }) => id === "whale" || id.startsWith("whale-debris:"))
        .map(({ id, x, y }) => ({ id, x, y }));
    const before = trapped();
    expect(before).toHaveLength(1 + CONTENT.tuning.whaleDebris.length);
    const world = flightWorldContext(flight);
    const [current] = worldCurrentsNear(world, 3, 0, at);
    const { tangent } = worldNearestOnCurrent(world, current!, at);
    const spot = { x: at.x + tangent.x * 200, y: at.y + tangent.y * 200 };
    expect(worldInCurrent(world, 3, 0, spot)).toBe(true);
    flight.player = { ...spot };
    for (let step = 0; step < 30; step++) {
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      model.step(0.05, IDLE);
    }
    expect(trapped()).toEqual(before);
    expect(Math.hypot(flight.player.x - spot.x, flight.player.y - spot.y)).toBeGreaterThan(5);
  });
});
