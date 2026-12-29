import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyActorAvailable } from "../data/enemyActors.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { CURRENTS, ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { LANDMARK_TUNING } from "../data/jobs.ts";
import { PROCEDURAL_POIS } from "../data/proceduralPois.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { fixedGeography } from "../testing/fixedLayouts.ts";
import { worldCurrentsNear, worldNearestOnCurrent } from "./currents.ts";
import { layoutContext } from "./galaxyGeography.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { hostileStationSites } from "./hostileStations/index.ts";
import { landmarkSites, landmarkTotal } from "./landmarks.ts";
import { worldOreFieldsNear } from "./oreFields.ts";
import { proceduralPoiById, proceduralPoiTotal } from "./proceduralPois.ts";
import {
  flightStationContext,
  retainedSettlementWithin,
  worldStationsNear,
} from "./stations/index.ts";
import { flightWorldContext, wrappedDistance } from "./world/index.ts";

const CENTER = { x: 0, y: 0 };
const STARTER_ID = "station:0,0";
const SEEDS = 30;
const LAUNCHES = 4;
const draws = () => {
  const next = randomStream(883, "own-layouts");
  return () => Math.floor(next() * 0x100000000);
};
const ownLayouts = () => {
  const draw = draws();
  return Array.from({ length: SEEDS }, () => ({ layoutSeed: draw(), worldSide: GALAXY_SIDE }));
};
const apart = (a: Vec, b: Vec) => wrappedDistance(GALAXY_SIDE, a, b);
/** The least distance between any two places. */
const closest = (sites: readonly Vec[], far: (a: Vec, b: Vec) => number) =>
  Math.min(
    ...sites.map((site, index) =>
      sites.slice(index + 1).reduce((least, other) => Math.min(least, far(site, other)), Infinity),
    ),
  );
const allStations = (layout: { layoutSeed: number; worldSide: number }, galaxy: GalaxyNumber) =>
  worldStationsNear(layout, ECONOMY, galaxy, GALAXY_SIDE, CENTER);

function allUnnamedSites(layout: { layoutSeed: number; worldSide: number }, galaxy: GalaxyNumber) {
  const cells = Array.from({ length: 15 }, (_, index) => index - 7);
  const opportunityEligibility = { jobTemplates: [], none: true, salvage: true };
  return cells.flatMap((x) =>
    cells.flatMap(
      (y) =>
        proceduralPoiById(
          { ...layout, opportunityEligibility },
          galaxy,
          layout.layoutSeed,
          `poi:${galaxy}:${x},${y}:0`,
        ) ?? [],
    ),
  );
}

describe.each(GALAXY_NUMBERS)("galaxy %i's layouts of its own", (galaxy) => {
  it("hold 30 to 40 stations, the hub included, apart from each other", () => {
    const totals = new Set<number>();
    for (const layout of ownLayouts()) {
      const stations = allStations(layout, galaxy);
      const total = stations.length + (galaxy === 2 ? 1 : 0);
      totals.add(total);
      expect(total).toBeGreaterThanOrEqual(30);
      expect(total).toBeLessThanOrEqual(40);
      expect(closest(stations, apart)).toBeGreaterThanOrEqual(ECONOMY.station.minimumSpacing);
    }
    expect(totals.size).toBeGreaterThan(4);
  });

  it("start with a station Penny senses and a shop on each colour of the checkerboard", () => {
    const { nearStartShops, starterDistance } = ECONOMY.station.density;
    for (const layout of ownLayouts()) {
      const near = allStations(layout, galaxy).filter(
        (site) => apart(CENTER, site) <= nearStartShops,
      );
      const starter = near.find(({ id }) => id === STARTER_ID)!;
      expect(starter, `${layout.layoutSeed}`).toBeDefined();
      expect(apart(CENTER, starter)).toBeGreaterThanOrEqual(starterDistance.min);
      expect(apart(CENTER, starter)).toBeLessThan(starterDistance.max);
      const colours = near.map(({ id }) => {
        const [x, y] = id.slice("station:".length).split(",").map(Number);
        return Math.abs(x! + y!) % 2;
      });
      expect(new Set(colours).size, `${layout.layoutSeed}`).toBe(2);
    }
  });

  it("hold their whole draw of 80 to 120 landmarks, clear of each other and every place", () => {
    const { placeClearance, retained, spacing } = LANDMARK_TUNING;
    const totals = new Set<number>();
    for (const layout of ownLayouts()) {
      const sites = landmarkSites(layout, galaxy);
      totals.add(sites.length);
      expect(sites).toHaveLength(landmarkTotal(layout, galaxy));
      expect(sites.length).toBeGreaterThanOrEqual(80);
      expect(sites.length).toBeLessThanOrEqual(120);
      const flat = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
      expect(closest(sites, flat)).toBeGreaterThanOrEqual(spacing);
      const first = sites.slice(0, retained.count);
      expect(first.every((site) => flat(CENTER, site) <= retained.radius)).toBe(true);
      for (const site of sites.slice(retained.count)) {
        expect(worldStationsNear(layout, ECONOMY, galaxy, placeClearance, site)).toEqual([]);
        expect(
          worldOreFieldsNear(layout, galaxy, ORE_FIELDS.diameter / 2 + placeClearance, site),
        ).toEqual([]);
        if (galaxy === 5) {
          expect(retainedSettlementWithin(layout, ECONOMY, placeClearance, site)).toBe(false);
        }
      }
    }
    expect(totals.size).toBeGreaterThan(10);
  });

  it("hold their whole draw of 160 to 210 unnamed sites, clear of landmarks and stations", () => {
    const totals = new Set<number>();
    for (const layout of ownLayouts().slice(0, 12)) {
      const sites = allUnnamedSites(layout, galaxy);
      const landmarks = landmarkSites(layout, galaxy);
      totals.add(sites.length);
      expect(sites).toHaveLength(proceduralPoiTotal(layout.layoutSeed));
      expect(sites.length).toBeGreaterThanOrEqual(160);
      expect(sites.length).toBeLessThanOrEqual(210);
      const least = Math.min(
        closest(sites, apart),
        ...sites.flatMap((site) => landmarks.map((other) => apart(site, other))),
      );
      expect(least).toBeGreaterThanOrEqual(PROCEDURAL_POIS.spacing - 0.001);
      for (const site of sites) {
        expect(
          worldStationsNear(layout, ECONOMY, galaxy, PROCEDURAL_POIS.placeClearance, site),
        ).toEqual([]);
      }
    }
    expect(totals.size).toBeGreaterThan(4);
  });

  it("launch with room for every required place, hostile stations and a save that restores", () => {
    const draw = draws();
    for (let launch = 0; launch < LAUNCHES; launch++) {
      const model = new GameModel(CONTENT, draw, SAVE_RESTORE);
      model.state.unlocked = [...GALAXY_NUMBERS];
      model.startGalaxy(galaxy);
      const flight = model.state.flight!;
      expect(flight.layoutSeed).toBe(flight.seed);
      const reach = GALAXY_SIDE / 2;
      const hostile = hostileStationSites(
        { ...flightWorldContext(flight), galaxy, geographySeed: flight.seed },
        { height: GALAXY_SIDE, width: GALAXY_SIDE, x: -reach, y: -reach },
      );
      for (const site of hostile) {
        expect(
          worldStationsNear(
            flightStationContext(flight),
            ECONOMY,
            galaxy,
            ECONOMY.station.exclusionRadius,
            site,
          ),
        ).toEqual([]);
      }
      expect(hostile.length > 0).toBe(enemyActorAvailable(galaxy, "hostileStation"));
      const saved = model.save();
      const restored = new GameModel(CONTENT, draw, SAVE_RESTORE, saved);
      restored.continueGame();
      expect(restored.state.flight?.layoutSeed).toBe(flight.layoutSeed);
      expect(restored.state.progress).toEqual(model.state.progress);
    }
  });
});

it("keeps Whirlpool's currents clear of its own stations", () => {
  const [galaxy] = CURRENTS.galaxies as readonly [GalaxyNumber];
  let kept = 0;
  for (const layout of ownLayouts().slice(0, 6)) {
    const stations = allStations(layout, galaxy);
    const currents = worldCurrentsNear(layout, galaxy, GALAXY_SIDE / 2, CENTER);
    kept += currents.length;
    for (const current of currents) {
      for (const station of [CENTER, ...stations]) {
        expect(worldNearestOnCurrent(layout, current, station).distance).toBeGreaterThanOrEqual(
          CURRENTS.clearance,
        );
      }
    }
  }
  expect(kept).toBeGreaterThan(6);
});

it("keeps the fixed layout of a galaxy already entered and draws the others and a reset one", () => {
  const draw = draws();
  const begun = new GameModel(CONTENT, draw, SAVE_RESTORE);
  begun.startGalaxy(1);
  const save = begun.saveDocument();
  // A save from before layouts were drawn per game: one galaxy entered, the others without a record.
  save.flight = null;
  save.mode = "home";
  save.progress[1].geography = fixedGeography(173);
  for (const galaxy of [2, 3, 4, 5, 6] as const) {
    delete save.progress[galaxy].geography;
  }
  const model = new GameModel(CONTENT, draw, SAVE_RESTORE, save);
  model.startGalaxy(1);
  const { flight, progress } = model.state;
  expect(progress[1].geography).toEqual(fixedGeography(173));
  expect(flight!.layoutSeed).toBeUndefined();
  expect(landmarkSites(layoutContext(progress[1].geography), 1)).toEqual(landmarkSites({}, 1));
  const fresh = GALAXY_NUMBERS.slice(1).map((galaxy) => progress[galaxy].geography);
  expect(fresh.every((geography) => geography?.layout === "seeded")).toBe(true);
  expect(new Set(fresh.map((geography) => geography!.seed)).size).toBe(5);
  expect(resetGalaxy(model.saveDocument(), 42).progress[1].geography).toEqual({
    ...fixedGeography(42),
    layout: "seeded",
  });
});
