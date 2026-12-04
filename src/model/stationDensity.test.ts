import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { settlementById, settlementsNear } from "./andromeda/places/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  flightStationContext,
  stationById,
  stationsNear,
  worldStationById,
  worldStationInCell,
  worldStationsNear,
} from "./stations/index.ts";
import { periodicWorldGrid, worldCellAt, worldCellCenter, wrappedDistance } from "./world/index.ts";

describe("station density", () => {
  it.each([1, 2, 3, 4, 5, 6] as const)(
    "places one station per 12,000 square in galaxy %i, about 13 in the charting circle",
    (galaxy) => {
      const context = { worldSide: GALAXY_SIDE };
      const charted = worldStationsNear(context, ECONOMY, galaxy, CHARTING_RADIUS, { x: 0, y: 0 });
      const radius = GALAXY_SIDE / 2;
      const accepted = worldStationsNear(context, ECONOMY, galaxy, radius, { x: 0, y: 0 });
      const density = accepted.length / (Math.PI * radius ** 2);
      console.info(
        "ACCEPTED_DENSITY",
        JSON.stringify({ charted: charted.length, galaxy, perCell: density * 12000 ** 2 }),
      );
      // The circle holds 13.6 cells; each galaxy's seeded jitter moves a few sites across its edge.
      expect(charted.length).toBeGreaterThanOrEqual(9);
      expect(charted.length).toBeLessThanOrEqual(17);
      expect(density * 12000 ** 2).toBeGreaterThan(0.95);
      expect(density * 12000 ** 2).toBeLessThan(1.05);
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

  it("keeps Andromeda's conflicting primary station in its cell and clear of the retained settlement", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.prologueSeen = true;
    model.state.unlocked = [1, 5];
    model.state.progress[5].opened = true;
    model.startGalaxy(5);
    const flight = model.state.flight!;
    const context = flightStationContext(flight);
    const settlement = settlementById(ECONOMY, "settlement:5,-8")!;
    const cell = { x: 5, y: -7 };
    const station = worldStationInCell(context, ECONOMY, 5, cell)!;
    const grid = periodicWorldGrid(context, ECONOMY.station.cellSize);

    expect(station.id).toBe("station:5,-7");
    expect(worldCellAt(grid, station)).toEqual(cell);
    const center = worldCellCenter(grid, cell);
    expect(
      Math.max(Math.abs(station.x - center.x), Math.abs(station.y - center.y)),
    ).toBeLessThanOrEqual(ECONOMY.station.jitter / 2);
    expect(worldStationById(context, ECONOMY, 5, station.id)).toEqual(station);
    expect(wrappedDistance(GALAXY_SIDE, station, settlement)).toBeGreaterThanOrEqual(
      ECONOMY.station.destinationClearance,
    );
    flight.player = { x: station.x, y: station.y };
    model.state.dialogue = null;
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(flight.objects).toContainEqual(expect.objectContaining(station));
    flight.player = { x: settlement.x, y: settlement.y };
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
