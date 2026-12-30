import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_REWARDS } from "../data/jobs.ts";
import { radarRanges } from "../data/ranges.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch } from "../testing/launch.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { settlementById, settlementsNear } from "./andromeda/places/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { densityStationContext } from "./stations/density.ts";
import {
  flightStationContext,
  layoutStation,
  namesSavedStation,
  retainedSettlementsNear,
  stationById,
  type StationSite,
  stationsNear,
  worldSettlementsNear,
  worldStationById,
  worldStationInCell,
  worldStationIndicatorTarget,
  worldStationsNear,
} from "./stations/index.ts";
import { GALAXY_SEEDS, seededStationInCell } from "./stations/primary/index.ts";
import {
  periodicWorldGrid,
  worldCellAt,
  worldCellCenter,
  worldCellsNear,
  wrappedDistance,
} from "./world/index.ts";

const CENTER = { x: 0, y: 0 };
/** The flight start's own cell in the wrapped galaxy, which holds the starter station. */
const STARTER_ID = "station:0,0";
const GALAXIES = [1, 2, 3, 4, 5, 6] as const;
/** Gameplay's expected stations inside the charting circle, 25,000 to 50,000, 50,000 to 75,000, beyond. */
const EXPECTED_RINGS = [10, 12.5, 7, 5.5] as const;
/** The inner chance is tuned to its expectation; the outer rings share the rest by the falloff. */
const RING_TOLERANCE = [0.5, 1, 1, 1] as const;
const RING_BOUNDS = [CHARTING_RADIUS, 50000, 75000] as const;
const ring = (site: { x: number; y: number }) => {
  const r = wrappedDistance(GALAXY_SIDE, CENTER, site);
  const index = RING_BOUNDS.findIndex((bound) => r <= bound);
  return index < 0 ? RING_BOUNDS.length : index;
};

/** Every station of a galaxy's layout from a seed, the full one without a density. */
function seededLayout(
  galaxy: GalaxyNumber,
  seed: number,
): { full: StationSite[]; placed: StationSite[] } {
  const world = { worldSide: GALAXY_SIDE };
  const context = densityStationContext(world, ECONOMY, galaxy, seed);
  const grid = periodicWorldGrid(world, ECONOMY.station.cellSize);
  const full: StationSite[] = [];
  const placed: StationSite[] = [];
  for (const cell of worldCellsNear(grid, GALAXY_SIDE / 2, CENTER)) {
    const site = seededStationInCell(world, ECONOMY, seed, cell);
    if (site) {
      full.push(site);
    }
    const kept = seededStationInCell(context, ECONOMY, seed, cell);
    if (kept) {
      placed.push(kept);
    }
  }
  return { full, placed };
}

/** Whether a site keeps the map spacing from every retained landmark of its galaxy. */
const landmarkClear = (galaxy: GalaxyNumber, site: StationSite) =>
  retainedLandmarkSites({}, galaxy).every(
    (landmark) =>
      wrappedDistance(GALAXY_SIDE, landmark, site) >= ECONOMY.station.density.landmarkSpacing,
  );

/** Whether a station's cell has the starter cell's colour on the cells' checkerboard. */
function onStarterColour({ id }: StationSite): boolean {
  const [x, y] = id.slice("station:".length).split(",").map(Number);
  return (x! + y!) % 2 === 0;
}

describe("station density", () => {
  it("holds the density constants in the economy catalog", () => {
    expect(ECONOMY.station).toMatchObject({ cellSize: 12000, jitter: 4000 });
    expect(ECONOMY.station.density).toMatchObject({
      chartingRadius: CHARTING_RADIUS,
      falloff: 1.9,
      fixed: { 2: 1 },
      landmarkSpacing: 1020,
      nearStartShops: 18000,
      perGalaxy: { max: 40, min: 30 },
    });
    expect(ECONOMY.station.density.innerChance).toBe(0.86);
    expect(periodicWorldGrid({ worldSide: GALAXY_SIDE }, 12000).periodCells).toBe(15);
  });

  it("holds 30 to 40 stations in each galaxy, a different number in each", () => {
    const counts = GALAXIES.map(
      (galaxy) =>
        worldStationsNear({ worldSide: GALAXY_SIDE }, ECONOMY, galaxy, GALAXY_SIDE, CENTER).length +
        (galaxy === 2 ? 1 : 0),
    );
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(30);
    expect(Math.max(...counts)).toBeLessThanOrEqual(40);
    expect(new Set(counts).size).toBe(GALAXIES.length);
  });

  it("averages about 10 stations inside the charting circle and 25 outside over many seeds", () => {
    const seeds = 200;
    const totals = GALAXIES.map(() => [0, 0, 0, 0]);
    for (const [index, galaxy] of GALAXIES.entries()) {
      for (let seed = 1; seed <= seeds; seed++) {
        for (const site of seededLayout(galaxy, (seed * 0x9e3779b1 + galaxy) >>> 0).placed) {
          totals[index]![ring(site)]!++;
        }
      }
    }
    const means = totals.map((rings) => rings.map((count) => count / seeds));
    // Cartwheel's hub stands inside the circle apart from the grid.
    means[1]![0]! += 1;
    console.info(
      "STATION_RINGS",
      JSON.stringify(means.map((rings) => rings.map((m) => Number(m.toFixed(2))))),
    );
    for (const [index, rings] of means.entries()) {
      const galaxy = GALAXIES[index];
      for (const [area, mean] of rings.entries()) {
        expect(
          Math.abs(mean - EXPECTED_RINGS[area]!),
          `galaxy ${galaxy} ring ${area}`,
        ).toBeLessThan(RING_TOLERANCE[area]!);
      }
      const total = rings.reduce((sum, mean) => sum + mean, 0);
      expect(Math.abs(total - 35), `galaxy ${galaxy} total ${total}`).toBeLessThan(1);
    }
    // The hub counts toward the circle's average, so Cartwheel's grid holds one fewer there.
    expect(Math.abs(means[1]![0]! - means[0]![0]!)).toBeLessThan(0.3);
  });

  it("keeps every density station at its full-layout position", () => {
    for (const galaxy of GALAXIES) {
      for (const seed of [1, 7, 99, 4242]) {
        const { full, placed } = seededLayout(galaxy, seed);
        const byId = new Map(full.map((site) => [site.id, site]));
        // The full layout's origin cell station always falls inside the start's clearance.
        expect(full).toHaveLength(224);
        expect(placed.length).toBeLessThan(full.length);
        for (const site of placed.filter(({ id }) => id !== STARTER_ID)) {
          expect(byId.get(site.id)).toEqual(site);
        }
      }
    }
  });

  it("leaves a cell empty when its station would break a landmark's map spacing", () => {
    let skipped = 0;
    for (const galaxy of GALAXIES) {
      for (let seed = 1; seed <= 40; seed++) {
        const { full, placed } = seededLayout(galaxy, seed);
        expect(placed.every((site) => landmarkClear(galaxy, site))).toBe(true);
        skipped += full.filter((site) => !landmarkClear(galaxy, site)).length;
      }
    }
    expect(skipped).toBeGreaterThan(0);
  });

  it("places the start's nearest station on each colour of the cells' checkerboard, the starter's included", () => {
    const reach = ECONOMY.station.density.nearStartShops;
    for (const galaxy of GALAXIES) {
      for (let seed = 1; seed <= 40; seed++) {
        const { full, placed } = seededLayout(galaxy, seed);
        const ids = new Set(placed.map(({ id }) => id));
        expect(ids.has(STARTER_ID)).toBe(true);
        const [nearest] = full
          .filter((site) => !onStarterColour(site) && landmarkClear(galaxy, site))
          .map((site) => ({ distance: wrappedDistance(GALAXY_SIDE, CENTER, site), site }))
          .filter(({ distance }) => distance <= reach)
          .sort((a, b) => a.distance - b.distance);
        if (nearest) {
          expect(ids.has(nearest.site.id), `galaxy ${galaxy} seed ${seed}`).toBe(true);
        }
      }
    }
  });

  it("places a starter station Penny senses at launch, nearer the start than any other", () => {
    const { max, min } = ECONOMY.station.density.starterDistance;
    const grid = periodicWorldGrid({ worldSide: GALAXY_SIDE }, ECONOMY.station.cellSize);
    expect(worldCellAt(grid, CENTER)).toEqual({ x: 0, y: 0 });
    expect({ max, min }).toEqual({ max: 2500, min: 1500 });
    expect(max).toBeLessThanOrEqual(radarRanges(1).places);
    for (const galaxy of GALAXIES) {
      for (let seed = 1; seed <= 60; seed++) {
        const { placed } = seededLayout(galaxy, (seed * 0x9e3779b1 + galaxy) >>> 0);
        const starter = placed.find(({ id }) => id === STARTER_ID);
        const label = `galaxy ${galaxy} seed ${seed}`;
        expect(starter, label).toBeDefined();
        const reach = wrappedDistance(GALAXY_SIDE, CENTER, starter!);
        expect(reach, label).toBeGreaterThanOrEqual(min);
        expect(reach, label).toBeLessThan(max);
        expect(landmarkClear(galaxy, starter!), label).toBe(true);
        for (const other of placed.filter(({ id }) => id !== STARTER_ID)) {
          expect(wrappedDistance(GALAXY_SIDE, CENTER, other), label).toBeGreaterThan(reach);
          expect(wrappedDistance(GALAXY_SIDE, starter!, other), label).toBeGreaterThanOrEqual(
            ECONOMY.station.minimumSpacing,
          );
        }
      }
    }
  });

  it.each([1, 5, 6] as const)("marks galaxy %i's starter station at launch", (galaxy) => {
    const context = { worldSide: GALAXY_SIDE };
    const starter = worldStationById(context, ECONOMY, galaxy, STARTER_ID)!;
    expect(starter).not.toBeNull();
    expect(
      worldStationIndicatorTarget(context, ECONOMY, radarRanges(1).places, galaxy, [], CENTER),
    ).toEqual(starter);
  });

  it("keeps Andromeda's settlements and the starter station apart from each other", () => {
    const context = { worldSide: GALAXY_SIDE };
    const starter = worldStationById(context, ECONOMY, 5, STARTER_ID)!;
    const shift = ECONOMY.station.cellSize / 2;
    const settlements = worldSettlementsNear(context, ECONOMY, 96000, CENTER);
    expect(settlements.length).toBeGreaterThan(100);
    // The starter station is no full-layout station, so no settlement derives from it.
    expect(settlements.some(({ id }) => id === "settlement:0,0")).toBe(false);
    for (const settlement of settlements) {
      const [x, y] = settlement.id.slice("settlement:".length).split(",").map(Number);
      const full = seededStationInCell(context, ECONOMY, GALAXY_SEEDS[5]!, { x: x!, y: y! })!;
      const derived = { x: full.x + shift, y: full.y + shift };
      expect(wrappedDistance(GALAXY_SIDE, settlement, derived)).toBe(0);
      expect(wrappedDistance(GALAXY_SIDE, CENTER, settlement)).toBeGreaterThan(
        wrappedDistance(GALAXY_SIDE, CENTER, starter),
      );
      expect(wrappedDistance(GALAXY_SIDE, settlement, starter)).toBeGreaterThanOrEqual(
        ECONOMY.station.destinationClearance,
      );
    }
  });

  it.each([1, 5, 6] as const)(
    "places galaxy %i's stations apart, off the start and by id",
    (galaxy) => {
      const context = { worldSide: GALAXY_SIDE };
      const accepted = worldStationsNear(context, ECONOMY, galaxy, GALAXY_SIDE, CENTER);
      const charted = accepted.filter((site) => ring(site) === 0).length;
      console.info(
        "ACCEPTED_STATIONS",
        JSON.stringify({ charted, galaxy, total: accepted.length }),
      );
      expect(new Set(accepted.map(({ id }) => id)).size).toBe(accepted.length);
      let minimum = Infinity;
      for (const [index, first] of accepted.entries()) {
        expect(first.id).toMatch(/^station:-?\d+,-?\d+$/);
        expect(worldStationById(context, ECONOMY, galaxy, first.id)).toEqual(first);
        for (const second of accepted.slice(index + 1)) {
          minimum = Math.min(minimum, wrappedDistance(GALAXY_SIDE, first, second));
        }
      }
      expect(minimum).toBeGreaterThanOrEqual(ECONOMY.station.minimumSpacing);
    },
  );

  it("names no station by a former infill id", () => {
    expect(stationById(ECONOMY, 1, "station:infill:1,0")).toBeNull();
    expect(worldStationById({ worldSide: GALAXY_SIDE }, ECONOMY, 1, "station:infill:1,0")).toBe(
      null,
    );
  });

  it("keeps Andromeda's accepted settlements clear of every station", () => {
    const settlements = settlementsNear({}, ECONOMY, 96000, { x: 0, y: 0 });
    expect(settlements.length).toBeGreaterThan(100);
    for (const settlement of settlements) {
      expect(stationsNear(ECONOMY, 5, ECONOMY.station.destinationClearance, settlement)).toEqual(
        [],
      );
    }
  });

  it("derives Andromeda's settlements from the full station layout, whatever the density", () => {
    const shift = ECONOMY.station.cellSize / 2;
    const settlements = settlementsNear({}, ECONOMY, 96000, CENTER);
    let unoccupied = 0;
    for (const settlement of settlements) {
      const source = settlement.id.replace(/^settlement:/u, "station:");
      const [x, y] = source.slice("station:".length).split(",").map(Number);
      const full = seededStationInCell({}, ECONOMY, GALAXY_SEEDS[5]!, { x: x!, y: y! })!;
      expect(settlement).toEqual({ id: settlement.id, x: full.x + shift, y: full.y + shift });
      expect(settlementById({}, ECONOMY, settlement.id)).toEqual(settlement);
      if (!stationById(ECONOMY, 5, source)) {
        unoccupied++;
      }
    }
    expect(settlements.length).toBeGreaterThan(100);
    expect(unoccupied).toBeGreaterThan(settlements.length / 2);
  });

  it("keeps Andromeda's conflicting primary station in its cell and clear of the retained settlement", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.state.unlocked = [1, 5];
    model.state.progress[5].opened = true;
    model.startGalaxy(5);
    const flight = model.state.flight!;
    const context = flightStationContext(flight);
    // The cell's seeded site falls within the clearance of a retained settlement, so it moves.
    const cell = { x: 0, y: -1 };
    const seeded = seededStationInCell(context, ECONOMY, GALAXY_SEEDS[5]!, cell)!;
    const [settlement] = retainedSettlementsNear(
      context,
      ECONOMY,
      ECONOMY.station.destinationClearance,
      seeded,
    );
    const station = worldStationInCell(context, ECONOMY, 5, cell)!;
    const grid = periodicWorldGrid(context, ECONOMY.station.cellSize);

    expect(settlement).toBeDefined();
    expect(station.id).toBe("station:0,-1");
    expect(station).not.toEqual(seeded);
    expect(worldCellAt(grid, station)).toEqual(cell);
    const center = worldCellCenter(grid, cell);
    expect(
      Math.max(Math.abs(station.x - center.x), Math.abs(station.y - center.y)),
    ).toBeLessThanOrEqual(ECONOMY.station.jitter / 2);
    expect(worldStationById(context, ECONOMY, 5, station.id)).toEqual(station);
    expect(wrappedDistance(GALAXY_SIDE, station, settlement!)).toBeGreaterThanOrEqual(
      ECONOMY.station.destinationClearance,
    );
    flight.player = { x: station.x, y: station.y };
    model.state.dialogue = null;
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(flight.objects).toContainEqual(expect.objectContaining(station));
    flight.player = { x: settlement!.x, y: settlement!.y };
    model.state.dialogue = null;
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(flight.objects).toContainEqual(expect.objectContaining(settlement));
  });
});

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

describe("saved station ids", () => {
  const infill = "station:infill:1,0";

  /** A cell of the station layout that the galaxy's density leaves empty. */
  function emptyCell(galaxy: GalaxyNumber): StationSite {
    for (let x = -7; x <= 7; x++) {
      const site = layoutStation({}, ECONOMY, galaxy, `station:${x},3`);
      if (site && !namesSavedStation({}, ECONOMY, galaxy, site.id)) {
        return site;
      }
    }
    throw new Error(`Galaxy ${galaxy} fills every cell`);
  }

  function dockedSave() {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    model.state.dialogue = null;
    const flight = model.state.flight!;
    const site = worldStationById(flightStationContext(flight), ECONOMY, 1, "station:1,0")!;
    const station = ensureStation(CONTENT, site.id, flight)!;
    flight.player = { x: site.x, y: site.y };
    flight.dangerFor = 0;
    model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    model.interact();
    expect(model.state.docked).toBe(site.id);
    model.undock();
    const saved = JSON.parse(model.save());
    return { saved, station };
  }

  it.each([infill, emptyCell(1).id])("drops %s and keeps the rest of the save", (retired) => {
    const { saved, station } = dockedSave();
    const docks = [station.id, ...(retired === infill ? [] : [retired])];
    saved.achievements.dockedStations = { 1: docks };
    saved.flight.stationWelcome = { lines: ["Welcome."], station: retired };
    saved.flight.track = { id: retired, kind: "point" };
    const progress = saved.progress[1];
    progress.stations.push(retired);
    progress.leftTrack = { id: retired, kind: "point" };
    progress.greetings[retired] = 2;
    saved.jobs.boards[1] = { ...saved.jobs.boards[1], [retired]: [] };
    saved.stationRestock ??= { flightSeconds: 0, stations: {} };
    saved.stationRestock.stations[JSON.stringify([1, retired])] = {};
    saved.flight.objects.push({ ...station, id: retired, x: station.x + 9000 });
    saved.flight.world.notables[retired] = null;
    saved.docked = retired;

    const restored = restoreSave(JSON.stringify(saved))!;
    expect(restored).not.toBeNull();
    expect(restored.progress[1].stations).toEqual([station.id]);
    expect(restored.progress[1].greetings).not.toHaveProperty(retired);
    expect(restored.progress[1].greetings[station.id]).toBe(1);
    expect(restored.jobs.boards[1]).not.toHaveProperty(retired);
    expect(Object.keys(restored.stationRestock!.stations)).not.toContain(
      JSON.stringify([1, retired]),
    );
    expect(restored.docked).toBeNull();
    expect(restored.achievements.dockedStations).toEqual({ 1: docks });
    expect(restored.flight).not.toHaveProperty("stationWelcome");
    expect(restored.flight).not.toHaveProperty("track");
    expect(restored.progress[1]).not.toHaveProperty("leftTrack");
    expect(restored.flight!.objects.some(({ id }) => id === retired)).toBe(false);
    expect(restored.flight!.objects).toContainEqual(expect.objectContaining({ id: station.id }));
    expect(restored.flight!.world.notables).not.toHaveProperty(retired);
  });

  it("ends a held job from or to a station that is gone, its tow included, without a penalty", () => {
    const { id: retired, x, y } = emptyCell(1);
    const { saved, station } = dockedSave();
    const job = { id: "job:1", kind: "job", reward: 60, rewardIsFinal: true };
    const tasks = [
      {
        ...job,
        carrying: true,
        item: "seeds",
        station: station.id,
        target: { id: retired, x, y },
        type: "delivery",
      },
      { ...job, item: "a pod", station: retired, target: { id: "", x, y }, type: "rescue" },
    ];
    for (const task of tasks) {
      const held = structuredClone(saved);
      held.tasks[1] = task;
      held.flight.track = { id: "job:1:job:1", kind: "quest" };
      if (task.type === "rescue") {
        held.flight.tow = { x: 0, y: 0 };
      }
      const model = relaunch(CONTENT, JSON.stringify(held));
      expect(model.state.tasks[1]).toBeUndefined();
      expect(model.towing).toBe(false);
      expect(model.carrying).toBe(false);
      expect(model.trackedQuest).not.toBe("job:1:job:1");
      expect(model.state.economy.stardust).toBe(saved.economy.stardust);
      expect(model.state.progress[1].stations).toEqual([station.id]);
      expect(() => model.step(1 / 60, idle)).not.toThrow();
    }
  });

  it("keeps a supply run to any station of the current chart", () => {
    const { saved } = dockedSave();
    for (const { id, x, y } of worldStationsNear(
      { worldSide: GALAXY_SIDE },
      ECONOMY,
      1,
      GALAXY_SIDE,
      CENTER,
    )) {
      saved.tasks[1] = {
        carrying: true,
        id: "supplyRun",
        kind: "activity",
        place: "growers",
        reward: JOB_REWARDS[1]!.deliveryLong![0],
        rewardIsFinal: true,
        target: { id, x, y },
      };
      expect(restoreSave(JSON.stringify(saved))?.tasks[1], id).toEqual(saved.tasks[1]);
    }
  });

  it("moves Wick's step to the nearest station when the remembered one is gone", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(model.state, { prologueSeen: true, unlocked: [1, 5] });
    model.startGalaxy(5);
    model.state.dialogue = null;
    const gone = emptyCell(5);
    const progress = model.state.progress[5];
    Object.assign(progress, { introduced: true, stage: 3 });
    const saved = JSON.parse(model.save());
    saved.progress[5].andromeda = { station: gone.id };

    const resumed = relaunch(CONTENT, JSON.stringify(saved));
    const { andromeda, stage } = resumed.state.progress[5];
    expect(stage).toBe(3);
    const context = { worldSide: GALAXY_SIDE };
    const [nearest] = worldStationsNear(context, ECONOMY, 5, GALAXY_SIDE, gone).sort(
      (a, b) => wrappedDistance(GALAXY_SIDE, gone, a) - wrappedDistance(GALAXY_SIDE, gone, b),
    );
    expect(andromeda?.station).toBe(nearest!.id);
  });

  it.each(["station:nowhere", "station:infill:x,0", "beacon:1,0"])(
    "still rejects %s, which no station layer ever named",
    (id) => {
      const { saved } = dockedSave();
      saved.progress[1].stations.push(id);
      expect(restoreSave(JSON.stringify(saved))).toBeNull();
    },
  );
});
