import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { radarRanges } from "../data/ranges.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { settlementById, settlementsNear } from "./andromeda/places/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { stationShop } from "./stations/commerce/index.ts";
import { densityStationContext } from "./stations/density.ts";
import {
  flightStationContext,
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
const EXPECTED_RINGS = [10, 15, 9, 7] as const;
/** The inner chance is tuned to its expectation; the outer rings follow the falloff. */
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
  retainedLandmarkSites(galaxy).every(
    (landmark) =>
      wrappedDistance(GALAXY_SIDE, landmark, site) >= ECONOMY.station.density.landmarkSpacing,
  );

describe("station density", () => {
  it("holds the density constants in the economy catalog", () => {
    expect(ECONOMY.station).toMatchObject({ cellSize: 12000, jitter: 4000 });
    expect(ECONOMY.station.density).toMatchObject({
      areas: [CHARTING_RADIUS, 50000, 75000],
      falloff: 1.9,
      fixed: { 2: [1] },
      landmarkSpacing: 1020,
      nearStartShops: 18000,
    });
    expect(ECONOMY.station.density.innerChance).toBe(0.86);
    expect(ECONOMY.station.density.outerChance).toBeCloseTo((12 / 14) ** 2, 12);
    expect(periodicWorldGrid({ worldSide: GALAXY_SIDE }, 12000).periodCells).toBe(15);
  });

  it("averages about 10 stations inside the charting circle and 31 outside over many seeds", () => {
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
      expect(Math.abs(total - 41), `galaxy ${galaxy} total ${total}`).toBeLessThan(2);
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

  it("counts the starter station as one near-start shop and always places the other", () => {
    const reach = ECONOMY.station.density.nearStartShops;
    for (const galaxy of GALAXIES) {
      for (let seed = 1; seed <= 40; seed++) {
        const { full, placed } = seededLayout(galaxy, seed);
        const ids = new Set(placed.map(({ id }) => id));
        const starter = stationShop(galaxy, STARTER_ID)[0];
        expect(ids.has(STARTER_ID)).toBe(true);
        for (const outfit of ["weapons", "equipment"] as const) {
          if (outfit === starter) {
            continue;
          }
          const nearest = full
            .filter(
              (site) => stationShop(galaxy, site.id)[0] === outfit && landmarkClear(galaxy, site),
            )
            .map((site) => ({ distance: wrappedDistance(GALAXY_SIDE, CENTER, site), site }))
            .filter(({ distance }) => distance <= reach)
            .sort((a, b) => a.distance - b.distance)[0];
          if (nearest) {
            expect(ids.has(nearest.site.id), `galaxy ${galaxy} seed ${seed} ${outfit}`).toBe(true);
          }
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
      expect(accepted.length).toBeGreaterThan(25);
      expect(accepted.length).toBeLessThan(60);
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
    const settlements = settlementsNear(ECONOMY, 96000, { x: 0, y: 0 });
    expect(settlements.length).toBeGreaterThan(100);
    for (const settlement of settlements) {
      expect(stationsNear(ECONOMY, 5, ECONOMY.station.destinationClearance, settlement)).toEqual(
        [],
      );
    }
  });

  it("derives Andromeda's settlements from the full station layout, whatever the density", () => {
    const shift = ECONOMY.station.cellSize / 2;
    const settlements = settlementsNear(ECONOMY, 96000, CENTER);
    let unoccupied = 0;
    for (const settlement of settlements) {
      const source = settlement.id.replace(/^settlement:/u, "station:");
      const [x, y] = source.slice("station:".length).split(",").map(Number);
      const full = seededStationInCell({}, ECONOMY, GALAXY_SEEDS[5]!, { x: x!, y: y! })!;
      expect(settlement).toEqual({ id: settlement.id, x: full.x + shift, y: full.y + shift });
      expect(settlementById(ECONOMY, settlement.id)).toEqual(settlement);
      if (!stationById(ECONOMY, 5, source)) {
        unoccupied++;
      }
    }
    expect(settlements.length).toBeGreaterThan(100);
    expect(unoccupied).toBeGreaterThan(settlements.length / 2);
  });

  it("keeps Andromeda's conflicting primary station in its cell and clear of the retained settlement", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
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

describe("saved station ids", () => {
  const retired = "station:infill:1,0";

  function dockedSave() {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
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

  it("drops a station id that no longer exists and keeps the rest of the save", () => {
    const { saved, station } = dockedSave();
    const progress = saved.progress[1];
    progress.stations.push(retired);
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
    expect(restored.flight!.objects.some(({ id }) => id === retired)).toBe(false);
    expect(restored.flight!.objects).toContainEqual(expect.objectContaining({ id: station.id }));
    expect(restored.flight!.world.notables).not.toHaveProperty(retired);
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
