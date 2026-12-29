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
import { calfStart } from "./calf.ts";
import { chartPrice } from "./chartSales.ts";
import { worldCurrentsNear } from "./currents.ts";
import { familyLead } from "./flight/familyPlacement.ts";
import { layoutContext } from "./galaxyGeography.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/gameModel.ts";
import { planWhirlpoolSong } from "./game/whirlpoolReturn.ts";
import { hostileStationSites } from "./hostileStations/index.ts";
import { stationKeeperPersonalName } from "./keepers.ts";
import { landmarkLabel, landmarkSites, landmarkTotal } from "./landmarks.ts";
import { galaxyLayout } from "./layout/index.ts";
import { worldOreFieldsNear } from "./oreFields.ts";
import { proceduralPoiById, proceduralPoiTotal } from "./proceduralPois.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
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
  return Array.from({ length: SEEDS }, () => ({
    layoutSeed: draw(),
    whole: true as const,
    worldSide: GALAXY_SIDE,
  }));
};
const apart = (a: Vec, b: Vec) => wrappedDistance(GALAXY_SIDE, a, b);
/** The least distance between any two places. */
const closest = (sites: readonly Vec[], far: (a: Vec, b: Vec) => number) =>
  sites.reduce(
    (least, site, index) =>
      sites.slice(index + 1).reduce((near, other) => Math.min(near, far(site, other)), least),
    Infinity,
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

/** The least distance from any of `places` to a point of `paths`, `near` or closer to its middle. */
const nearest = (paths: readonly (readonly Vec[])[], near: number, places: readonly Vec[]) =>
  paths.reduce((least, points) => {
    const middle = points[Math.floor(points.length / 2)]!;
    return places
      .filter((place) => apart(place, middle) <= near)
      .flatMap((place) => points.map((point) => apart(point, place)))
      .reduce((a, b) => Math.min(a, b), least);
  }, Infinity);

it("holds Whirlpool's drawn total of currents, clear of the start, stations and landmarks", () => {
  const [galaxy] = CURRENTS.galaxies as readonly [GalaxyNumber];
  const { max, min } = CURRENTS.perGalaxy;
  const totals = new Set<number>();
  for (const layout of ownLayouts().slice(0, 8)) {
    const currents = worldCurrentsNear(layout, galaxy, GALAXY_SIDE / 2, CENTER);
    totals.add(currents.length);
    expect(currents.length).toBeGreaterThanOrEqual(min);
    expect(currents.length).toBeLessThanOrEqual(max);
    const places = [CENTER, ...allStations(layout, galaxy), ...landmarkSites(layout, galaxy)];
    const least = nearest(
      currents.map(({ points }) => points),
      CURRENTS.cellSize,
      places,
    );
    expect(least).toBeGreaterThanOrEqual(CURRENTS.clearance + CURRENTS.width[0] / 2);
    const area = currents.reduce((sum, { length, width }) => sum + length * width, 0);
    expect(area / GALAXY_SIDE ** 2).toBeGreaterThan(0.08);
    expect(area / GALAXY_SIDE ** 2).toBeLessThan(0.13);
  }
  expect(totals.size).toBeGreaterThan(4);
});

it("holds Cartwheel's drawn total of ore fields, apart and clear of every place", () => {
  const [galaxy] = ORE_FIELDS.galaxies as readonly [GalaxyNumber];
  const { cellSize, clearance, diameter, jitter, perGalaxy } = ORE_FIELDS;
  const totals = new Set<number>();
  for (const layout of ownLayouts().slice(0, 12)) {
    const fields = worldOreFieldsNear(layout, galaxy, GALAXY_SIDE, CENTER);
    totals.add(fields.length);
    expect(fields.length).toBeGreaterThanOrEqual(perGalaxy.min);
    expect(fields.length).toBeLessThanOrEqual(perGalaxy.max);
    expect(closest(fields, apart)).toBeGreaterThanOrEqual(cellSize - jitter);
    const reach = diameter / 2;
    const from = (places: readonly Vec[]) =>
      nearest(
        fields.map((field) => [field]),
        cellSize,
        places,
      );
    expect(from([CENTER, ...allStations(layout, galaxy)])).toBeGreaterThanOrEqual(
      clearance + reach,
    );
    expect(from(landmarkSites(layout, galaxy))).toBeGreaterThanOrEqual(
      LANDMARK_TUNING.placeClearance + reach,
    );
  }
  expect(totals.size).toBeGreaterThan(8);
});

it("draws landmark kinds and names per game, evenly shared and unique in a galaxy", () => {
  const layouts = ownLayouts().slice(0, 12);
  for (const galaxy of GALAXY_NUMBERS) {
    const sixth = new Set<string>();
    for (const layout of layouts) {
      const sites = landmarkSites(layout, galaxy);
      const names = sites.map((site) => landmarkLabel((key) => CONTENT.labels[key], site));
      expect(new Set(names).size).toBe(names.length);
      const circle = sites.slice(0, LANDMARK_TUNING.retained.count);
      expect(new Set(circle.map(({ name }) => name)).size).toBe(circle.length);
      const count = (among: typeof sites) => {
        const kinds = among.map(({ kind }) => kind);
        return [...new Set(kinds)].map((kind) => kinds.filter((other) => other === kind).length);
      };
      expect(count(circle)).toEqual([4, 4, 4]);
      const added = count(sites.slice(circle.length));
      expect(added).toHaveLength(5);
      expect(Math.max(...added) - Math.min(...added)).toBeLessThanOrEqual(2);
      sixth.add(names[20]!);
    }
    expect(sixth.size).toBeGreaterThan(6);
  }
});

it("draws keeper names and chart prices from a whole layout alone", () => {
  const layouts = ownLayouts();
  const keepers = new Set(
    layouts.map((layout) => stationKeeperPersonalName(layout, 1, "station:1,2")),
  );
  const prices = new Set(layouts.map((layout) => chartPrice(layout, 1, "landmark:1:3")));
  expect(keepers.size).toBeGreaterThan(4);
  expect([...prices].sort()).toEqual([20, 25, 30]);
});

it("leaves a seeded layout its fixed currents, ore fields, names and prices", () => {
  const seeded = { layoutSeed: 891, worldSide: GALAXY_SIDE };
  const fixed = { worldSide: GALAXY_SIDE };
  const near = { x: 9000, y: 9000 };
  expect(worldOreFieldsNear(seeded, 2, 20000, near)).toEqual(
    worldOreFieldsNear(fixed, 2, 20000, near),
  );
  // Each layout leaves out the currents near its own stations.
  const kept = new Map(worldCurrentsNear(fixed, 3, 10000, near).map((at) => [at.id, at]));
  const shared = worldCurrentsNear(seeded, 3, 10000, near).filter(({ id }) => kept.has(id));
  expect(shared.length).toBeGreaterThan(20);
  expect(shared).toEqual(shared.map(({ id }) => kept.get(id)));
  const identity = (layout: { layoutSeed?: number; worldSide: number }) =>
    landmarkSites(layout, 1)
      .slice(0, 80)
      .map(({ id, kind, name, nameWords }) => [
        kind,
        name,
        nameWords,
        chartPrice(layout, 1, id),
        stationKeeperPersonalName(layout, 1, id),
      ]);
  expect(identity(seeded)).toEqual(identity(fixed));
  expect(galaxyLayout(seeded, 1)).not.toBe(galaxyLayout({ ...seeded, whole: true }, 1));
});

it("gives the whales' return and the calf a current in any layout", () => {
  const draw = draws();
  for (let launch = 0; launch < LAUNCHES; launch++) {
    const model = new GameModel(CONTENT, draw, SAVE_RESTORE);
    model.state.unlocked = [1, 3];
    model.startGalaxy(3);
    const flight = model.state.flight!;
    const world = flightWorldContext(flight);
    const family = readRequiredRolePlan(flight, "family")!.site;
    const marlo = readRequiredRolePlan(flight, "whale")!.site;
    expect(familyLead(world, marlo, family)).toBeGreaterThan(0);
    expect(planWhirlpoolSong(world, family, marlo)).not.toBeNull();
    expect(calfStart(world, 3, family, launch)).not.toBeNull();
  }
});

it("keeps a seeded layout of a galaxy already entered and makes the others whole", () => {
  const draw = draws();
  const model = new GameModel(CONTENT, draw, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  const { progress } = model.state;
  for (const galaxy of [2, 3] as const) {
    progress[galaxy].geography = { ...fixedGeography(galaxy), layout: "seeded" };
  }
  progress[3].charted = [landmarkSites({ layoutSeed: 3 }, 3)[0]!.id];
  model.startGalaxy(3);
  expect(progress[3].geography!.layout).toBe("seeded");
  expect(flightWorldContext(model.state.flight!)).toEqual({
    layoutSeed: 3,
    worldSide: GALAXY_SIDE,
  });
  const restored = new GameModel(CONTENT, draw, SAVE_RESTORE, model.save());
  expect(restored.state.progress[3].geography).toEqual(progress[3].geography);
  model.returnHome();
  model.startGalaxy(2);
  expect(model.state.progress[2].geography).toEqual({ ...fixedGeography(2), layout: "whole" });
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
  expect(fresh.every((geography) => geography?.layout === "whole")).toBe(true);
  expect(new Set(fresh.map((geography) => geography!.seed)).size).toBe(5);
  expect(resetGalaxy(model.saveDocument(), 42).progress[1].geography).toEqual({
    ...fixedGeography(42),
    layout: "whole",
  });
});
