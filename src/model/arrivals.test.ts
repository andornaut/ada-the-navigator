import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import {
  createFlight,
  ensureDestination,
  ensureStation,
  stepFlight,
  teleport,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationsNear } from "./stations/index.ts";
import type { FlightState, GalaxyProgress, SpaceObject, Vec } from "./types.ts";

const calm = CONTENT.tuning.flight.arrivalCalm;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const progress: Pick<GalaxyProgress, "known"> = { known: [] };
const encounterShips = (flight: FlightState) =>
  flight.objects.filter(
    (object) =>
      object.kind === "enemy" &&
      object.hp > 0 &&
      object.routeId === undefined &&
      !object.persistent,
  );
const closest = (flight: FlightState, point: Vec) =>
  Math.min(
    Infinity,
    ...encounterShips(flight).map((object) => Math.hypot(object.x - point.x, object.y - point.y)),
  );

// Seeds 1 to 60 per galaxy, in batches of 15 so each case stays short.
const launchSeeds = ([1, 2, 3] as const).flatMap((galaxy) =>
  [1, 16, 31, 46].map((first) => [galaxy, first, first + 14] as const),
);

describe("calm launches", () => {
  it.each(launchSeeds)(
    "places no encounter ship within 2000 of a galaxy %i flight start for seeds %i to %i",
    (galaxy: GalaxyNumber, first: number, last: number) => {
      let near = 0;
      let elsewhere = 0;
      for (let seed = first; seed <= last; seed++) {
        const flight = createFlight(CONTENT, galaxy, seed, progress);
        near = Math.max(near, closest(flight, { x: 0, y: 0 }) < calm ? 1 : 0);
        // Encounters still appear beyond the calm radius, and none inside it on the way back.
        flight.player = { x: 4500, y: 0 };
        stepFlight(CONTENT, 0.001, idle, flight);
        elsewhere += encounterShips(flight).length;
        flight.player = { x: 0, y: 0 };
        stepFlight(CONTENT, 0.001, idle, flight);
        expect(closest(flight, { x: 0, y: 0 })).toBeGreaterThanOrEqual(calm);
      }
      expect(near).toBe(0);
      expect(elsewhere).toBeGreaterThan(0);
    },
  );

  it("starts every galaxy jump calm, since a jump begins a new flight at its start", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    const flight = model.state.flight!;
    expect(flight.player).toEqual({ x: 0, y: 0 });
    expect(closest(flight, flight.player)).toBeGreaterThanOrEqual(calm);
  });
});

describe("calm Travel arrivals", () => {
  function farFlight(): FlightState {
    const flight = createFlight(CONTENT, 1, 4242, progress);
    return flight;
  }
  function raider(point: Vec, id: string): SpaceObject {
    const enemy = createEnemy(
      enemyCatalog.fighter,
      { archetype: "fighter", id, packId: "raiders", phase: 0 },
      point,
    );
    return { ...point, enemy, hp: 4, id, kind: "enemy", radius: 10 };
  }

  it("clears encounter ships near a destination arrival without casualties and keeps it calm", () => {
    const flight = farFlight();
    flight.player = { x: 30000, y: 0 };
    const destination = ensureDestination(CONTENT, "growers", flight);
    const guard = flight.objects.find((object) => object.routeId !== undefined);
    flight.player = { x: 0, y: 0 };
    flight.objects.push(raider({ x: destination.x + 700, y: destination.y }, "raiders:0"));
    flight.combat = { initialPackSizes: { raiders: 1 }, routeEncounters: [] };
    expect(teleport(CONTENT, "growers", flight)).toBe(true);
    expect(flight.arrivals).toEqual([{ x: destination.x, y: destination.y }]);
    // The raider left without a casualty or tombstone.
    expect(flight.objects.map((object) => object.id)).not.toContain("raiders:0");
    expect(Object.hasOwn(flight.world.notables, "raiders:0")).toBe(false);
    if (guard) {
      expect(flight.objects).toContain(guard);
    }
    for (let step = 0; step < 4; step++) {
      stepFlight(CONTENT, 1 / 60, idle, flight);
    }
    expect(closest(flight, destination)).toBeGreaterThanOrEqual(calm - 50);
  });

  it("keeps a station arrival calm", () => {
    const flight = farFlight();
    const [site] = stationsNear(ECONOMY, 1, 60000, { x: 20000, y: 0 });
    expect(site).toBeDefined();
    const station = ensureStation(CONTENT, site!.id, flight)!;
    flight.player = { x: 0, y: 0 };
    expect(teleport(CONTENT, station.id, flight)).toBe(true);
    const arrival = flight.arrivals!.at(-1)!;
    expect(Math.hypot(arrival.x - station.x, arrival.y - station.y)).toBeLessThan(200);
    stepFlight(CONTENT, 1 / 60, idle, flight);
    expect(closest(flight, arrival)).toBeGreaterThanOrEqual(calm);
  });

  it("gives the same world for the same seed and travel", () => {
    const travel = () => {
      const flight = createFlight(CONTENT, 1, 99, progress);
      flight.player = { x: 30000, y: 0 };
      ensureDestination(CONTENT, "growers", flight);
      flight.player = { x: 0, y: 0 };
      teleport(CONTENT, "growers", flight);
      stepFlight(CONTENT, 1 / 60, idle, flight);
      return flight;
    };
    const first = travel();
    expect(travel()).toEqual(first);
    expect(first.arrivals).toHaveLength(1);
  });

  it("saves Travel arrivals and rejects malformed ones", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    playOpening(model);
    const flight = model.state.flight!;
    flight.arrivals = [{ x: 4000, y: -1200 }];
    expect(restoreSave(model.save())?.flight?.arrivals).toEqual([{ x: 4000, y: -1200 }]);
    const broken = JSON.parse(model.save()) as { flight: { arrivals: unknown } };
    broken.flight.arrivals = [{ x: "far" }];
    expect(restoreSave(broken)).toBeNull();
  });
});
