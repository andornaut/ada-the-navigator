import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { TARGET_MARKER_RANGE } from "../data/ranges.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { createFlight, ensureDestination, stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  flightStationContext,
  stationById,
  stationInCell,
  stationIndicatorTarget,
  type StationSite,
  stationsNear,
  worldStationById,
} from "./stations/index.ts";
import { GALAXY_SEEDS, seededStationInCell } from "./stations/primary/index.ts";
import type { FlightInput, FlightState, Vec } from "./types.ts";

const idle: FlightInput = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const { exclusionRadius } = ECONOMY.station;

function sites(galaxy: GalaxyNumber, span = 15): StationSite[] {
  const found: StationSite[] = [];
  for (let x = -span; x <= span; x++) {
    for (let y = -span; y <= span; y++) {
      const site = stationInCell(ECONOMY, galaxy, { x, y });
      if (site) {
        found.push(site);
      }
    }
  }
  return found;
}
const site = sites(1, 3)[0]!;
// Ada waits 200 from the station's centre: inside its exclusion zone, outside Talk range.
const approach = { x: site.x + 200 * Math.SQRT1_2, y: site.y + 200 * Math.SQRT1_2 };

/** A flight parked inside a station's exclusion zone with nothing else nearby. */
function atStation(seed = 5): FlightState {
  const flight = createFlight(CONTENT, 1, seed, { known: [] });
  flight.player = { ...approach };
  stepFlight(CONTENT, 1 / 60, idle, flight);
  flight.objects = flight.objects.filter((object) => object.kind === "station");
  flight.shots = [];
  return flight;
}
function launched() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  playOpening(model);
  const flight = model.state.flight!;
  const current = worldStationById(flightStationContext(flight), ECONOMY, 1, site.id)!;
  flight.player = { x: current.x + 200 * Math.SQRT1_2, y: current.y + 200 * Math.SQRT1_2 };
  model.step(1 / 60, idle);
  flight.objects = flight.objects.filter((object) => object.kind === "station");
  flight.shots = [];
  return { model, site: current };
}

describe("station placement", () => {
  it("places the same stations on every flight from the galaxy's seed", () => {
    expect(sites(1)).toEqual(sites(1));
    expect(sites(1)).not.toEqual(sites(2));
    const first = atStation(1);
    const second = atStation(987654);
    const station = (flight: FlightState) =>
      flight.objects.find((object) => object.kind === "station");
    expect(station(first)).toMatchObject({ id: site.id, x: site.x, y: site.y });
    expect(station(second)).toEqual(station(first));
    expect(stationById(ECONOMY, 1, site.id)).toEqual(site);
    expect(stationById(ECONOMY, 1, "station:x,1")).toBeNull();
  });

  it.each([1, 2, 3] as const)(
    "keeps galaxy %i stations at most one per 12000 cell, 8000 apart and off the start",
    (galaxy) => {
      const found = sites(galaxy);
      // The density leaves most of the 961 cells empty, and a cell holds at most one station.
      expect(found.length).toBeGreaterThan(20);
      expect(found.length).toBeLessThan(961);
      expect(new Set(found.map(({ id }) => id)).size).toBe(found.length);
      let minimum = Infinity;
      let closestPair: string | undefined;
      let nonfinitePair: string | undefined;
      for (const [index, first] of found.entries()) {
        expect(Math.hypot(first.x, first.y)).toBeGreaterThanOrEqual(
          ECONOMY.station.originClearance,
        );
        for (const second of found.slice(index + 1)) {
          const separation = distance(first, second);
          if (!Number.isFinite(separation)) {
            nonfinitePair ??= `${first.id} and ${second.id} (${separation})`;
          } else if (separation < minimum) {
            minimum = separation;
            closestPair = `${first.id} and ${second.id}`;
          }
        }
      }
      expect(nonfinitePair, `galaxy ${galaxy} has a nonfinite station distance`).toBeUndefined();
      expect(minimum, `galaxy ${galaxy}, closest stations ${closestPair}`).toBeGreaterThanOrEqual(
        8000,
      );
    },
  );

  it("finds stations near a point by distance", () => {
    expect(stationsNear(ECONOMY, 1, 10, site)).toEqual([site]);
    expect(stationsNear(ECONOMY, 1, 10, { x: site.x + 20, y: site.y })).toEqual([]);
  });

  it("keeps stations in cells at least 8000 apart on the existing grid", () => {
    const { cellSize, jitter } = ECONOMY.station;
    expect(cellSize - jitter).toBeGreaterThanOrEqual(8000);
    expect(ECONOMY.station).toMatchObject({ cellSize: 12000, jitter: 4000 });
  });

  it("keeps every station at its full-layout position, so saves keep their stations", () => {
    for (const galaxy of [1, 2, 3] as const) {
      let kept = 0;
      let empty = 0;
      for (let x = -15; x <= 15; x++) {
        for (let y = -15; y <= 15; y++) {
          const full = seededStationInCell({}, ECONOMY, GALAXY_SEEDS[galaxy]!, { x, y });
          const now = stationInCell(ECONOMY, galaxy, { x, y });
          if (now) {
            expect(now).toEqual(full);
            expect(stationById(ECONOMY, galaxy, now.id)).toEqual(now);
            kept++;
          } else if (full) {
            empty++;
          }
        }
      }
      expect(kept).toBeGreaterThan(20);
      expect(empty).toBeGreaterThan(800);
    }
  });

  it("places the same stations in flights of every seed", () => {
    for (const galaxy of [1, 2, 3] as const) {
      for (const seed of [1, 7, 99, 4242]) {
        const flight = createFlight(CONTENT, galaxy, seed, { known: [] });
        const expected = sites(galaxy, 3)[0]!;
        flight.player = { x: expected.x + 600, y: expected.y };
        stepFlight(CONTENT, 1 / 60, idle, flight);
        const placed = flight.objects.filter((object) => object.kind === "station");
        expect(placed.map((station) => station.id)).toContain(expected.id);
        for (const station of placed) {
          expect(stationById(ECONOMY, galaxy, station.id)).toMatchObject({
            x: station.x,
            y: station.y,
          });
        }
      }
    }
  });

  it("marks the nearest undiscovered station within the shared range for the direction indicator", () => {
    const { indicatorRange } = ECONOMY.station;
    expect(indicatorRange).toBe(TARGET_MARKER_RANGE);
    // Neighbours may sit within twice the range of each other, so discover them first.
    const others = (point: Vec) =>
      stationsNear(ECONOMY, 1, indicatorRange, point)
        .map(({ id }) => id)
        .filter((id) => id !== site.id);
    const near = { x: site.x + indicatorRange - 1, y: site.y };
    expect(stationIndicatorTarget(ECONOMY, 1, others(near), near)).toEqual(site);
    expect(stationIndicatorTarget(ECONOMY, 1, [], { x: site.x, y: site.y - 600 })).toEqual(site);
    const beyond = { x: site.x + indicatorRange + 1, y: site.y };
    expect(stationIndicatorTarget(ECONOMY, 1, others(beyond), beyond)).toBeNull();
    expect(stationIndicatorTarget(ECONOMY, 1, [site.id, ...others(near)], near)).toBeNull();
  });

  it("keeps story destinations away from stations", () => {
    const flight = createFlight(CONTENT, 1, 9, { known: [] });
    // The first destination would land on the station, straight ahead of Ada.
    flight.player = { x: site.x, y: site.y + CONTENT.tuning.chunkSize * 2 };
    const destination = ensureDestination(CONTENT, "growers", flight);
    for (const station of stationsNear(ECONOMY, 1, 20000, destination)) {
      expect(distance(station, destination)).toBeGreaterThanOrEqual(
        ECONOMY.station.destinationClearance,
      );
    }
  });
});

describe("station proximity", () => {
  it("gives Ada no protection from enemy fire beside a station", () => {
    const flight = atStation();
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "incoming",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
    stepFlight(CONTENT, 0.05, idle, flight);
    expect(flight.shield).toBe(CONTENT.tuning.shieldMax - 1);
    expect(flight.shots).toEqual([]);
  });

  it("keeps enemies out of the station's exclusion zone while they fire at Ada inside it", () => {
    const flight = atStation();
    const at = { x: site.x + exclusionRadius + 40, y: site.y };
    const definition = enemyCatalog.fighter;
    flight.objects.push({
      ...at,
      enemy: createEnemy(definition, { archetype: "fighter", id: "f", packId: null, phase: 0 }, at),
      hp: definition.hp,
      id: "f",
      kind: "enemy",
      radius: CONTENT.tuning.flight.shipRadius,
    });
    flight.player = { x: site.x + 100, y: site.y };
    let fired = 0;
    for (let step = 0; step < 120; step++) {
      stepFlight(CONTENT, 1 / 30, idle, flight);
      const enemy = flight.objects.find((object) => object.id === "f")!;
      expect(distance(enemy, site)).toBeGreaterThanOrEqual(
        exclusionRadius + CONTENT.tuning.flight.shipRadius - 1e-6,
      );
      fired = Math.max(fired, flight.shots.filter((shot) => shot.enemy).length);
    }
    expect(fired).toBeGreaterThan(0);
  });
});

describe("station discovery and docking", () => {
  it("discovers a station within its discovery range and offers it as a travel destination", () => {
    const { model, site } = launched();
    expect(model.state.progress[1].stations).toEqual([site.id]);
    expect(model.destinations()).toContainEqual({ id: site.id, label: "Station" });
    const flight = model.state.flight!;
    flight.player = { x: site.x + 6000, y: site.y };
    model.step(1 / 60, idle);
    flight.dangerFor = 0;
    model.state.economy.stardust = 50;
    expect(model.teleport(site.id)).toBe(true);
    // Travel arrives at the station, where Use offers Dock; arriving never docks.
    expect(flight.player).toEqual({ x: site.x, y: site.y });
    model.step(0.1, idle);
    expect(model.state.docked).toBeNull();
    expect(model.contextAction).toBe("dock");
  });

  it("docks with Use within Talk range and pauses action like a conversation", () => {
    const { model, site } = launched();
    const flight = model.state.flight!;
    // 200 from the centre is outside Talk range, and flying over the station does nothing.
    expect(model.contextAction).toBeUndefined();
    expect(model.useTarget).toBeUndefined();
    flight.player = { x: site.x, y: site.y };
    model.step(1 / 30, idle);
    expect(model.state.docked).toBeNull();
    flight.player = { x: site.x + 140, y: site.y };
    flight.velocity = { x: 30, y: 0 };
    expect(model.contextAction).toBe("dock");
    expect(model.contextLabel).toBe("Dock");
    // The Use callout marks the station Use acts on, with Dock's symbol.
    expect(model.useTarget).toEqual({ action: "dock", id: site.id });
    model.step(1 / 30, { ...idle, use: true });
    expect(model.state.docked).toBe(site.id);
    expect(flight.velocity).toEqual({ x: 0, y: 0 });
    const time = flight.time;
    const position = { ...flight.player };
    model.step(1, { ...idle, move: { x: 1, y: 0 } });
    expect(flight.time).toBe(time);
    expect(flight.player).toEqual(position);
    expect(model.selectWeapon("laser")).toBe(false);
    const saved = model.save();
    expect(restoreSave(saved)?.docked).toBe(site.id);
    model.undock();
    expect(model.state.docked).toBeNull();
    // Undocking leaves Ada at rest where she docked, with Dock offered again at once.
    expect(flight.velocity).toEqual({ x: 0, y: 0 });
    expect(flight.player).toEqual(position);
    expect(model.contextAction).toBe("dock");
    model.step(1 / 30, idle);
    expect(model.state.docked).toBeNull();
    model.interact();
    expect(model.state.docked).toBe(site.id);
  });

  it("offers Dock within 150 world units of the station's centre", () => {
    const at = (reach: number) => {
      const { model, site } = launched();
      const flight = model.state.flight!;
      flight.player = { x: site.x + reach * Math.SQRT1_2, y: site.y - reach * Math.SQRT1_2 };
      flight.velocity = { x: 0, y: 0 };
      model.interact();
      return model.state.docked;
    };
    expect(CONTENT.tuning.talkRange).toBe(150);
    expect(at(149.9)).toBe(site.id);
    expect(at(150.1)).toBeNull();
  });

  it("refuses travel and purchases outside a dock", () => {
    const { model } = launched();
    model.state.economy.stardust = 500;
    expect(model.buy({ kind: "weapon", weapon: "rapidMissile" })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    expect(model.state.economy.stardust).toBe(500);
  });
});
