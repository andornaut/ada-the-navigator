import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { STATION_EXCLUSION_RADIUS } from "../data/ranges.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { arrivalGraceActive, createFlight, startAtStation } from "./flight/index.ts";
import { resetGalaxy } from "./game/galaxyReset.ts";
import { GameModel } from "./game/index.ts";
import {
  flightStationContext,
  HUB_STATION,
  type StationSite,
  worldStationsNear,
} from "./stations/index.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const calm = CONTENT.tuning.flight.arrivalCalm;
const origin = { x: 0, y: 0 };

function flying(galaxy: GalaxyNumber = 1): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  return model;
}

/** The flight's stations by wrapped distance from `point`, nearest first. */
function stationsBy(flight: FlightState, point: Vec, reach = 40_000): StationSite[] {
  const apart = (site: Vec) => worldDistance(flightWorldContext(flight), site, point);
  return [
    ...worldStationsNear(flightStationContext(flight), ECONOMY, flight.galaxy, reach, point),
  ].sort((a, b) => apart(a) - apart(b));
}

/** Puts Ada at rest at `point`, clear of everything that would refuse or end the flight. */
function putAda(model: GameModel, point: Vec): FlightState {
  const flight = model.state.flight!;
  flight.player = { x: point.x, y: point.y };
  flight.objects = flight.objects.filter(({ kind }) => kind === "destination");
  flight.dangerFor = 0;
  model.state.dialogue = null;
  return flight;
}

function goHome(model: GameModel): void {
  model.returnHome();
  expect(model.state.flight).toBeNull();
}

const exits: Record<string, (model: GameModel) => void> = {
  Earth: goHome,
  "a jump to another galaxy": (model) => {
    expect(model.openGalaxyMap()).toBe(true);
    model.stepGalaxy(1);
    expect(model.jump()).toBe(true);
    expect(model.state.flight!.galaxy).not.toBe(1);
    putAda(model, origin);
    goHome(model);
  },
  "a shield failure": (model) => {
    const flight = model.state.flight!;
    endArrivalGrace(flight);
    flight.shield = 1;
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "hit",
      life: 1,
      piercing: false,
      velocity: origin,
    });
    model.step(0.01, idle);
    expect(model.state.flight).toBeNull();
    expect(model.state.mode).toBe("home");
  },
};

describe("where the next flight in a galaxy starts (rules.md)", () => {
  it.each(Object.keys(exits))("outside the nearest known station after %s", (exit) => {
    const model = flying();
    const [unknown, near, far] = stationsBy(model.state.flight!, { x: 12_000, y: 0 });
    model.state.progress[1].stations = [far!.id, near!.id];
    // The nearest of all is not discovered, so it does not count.
    putAda(model, { x: unknown!.x + 400, y: unknown!.y });
    const expected = stationsBy(model.state.flight!, model.state.flight!.player).find(({ id }) =>
      [far!.id, near!.id].includes(id),
    )!;
    exits[exit]!(model);
    model.startGalaxy(1);
    const flight = model.state.flight!;
    expect(flight.player).toEqual({ x: expected.x, y: expected.y });
    expect(model.state.docked).toBeNull();
    expect(arrivalGraceActive(flight)).toBe(true);
    expect(flight.objects.some(({ id }) => id === expected.id)).toBe(true);
  });

  it("measures the shortest way, across the galaxy's seam", () => {
    const model = flying();
    const flight = model.state.flight!;
    const edge = { x: flight.topology!.side / 2 - 10, y: 0 };
    const sites = stationsBy(flight, edge, 60_000);
    const across = sites.find(({ x }) => x < 0)!;
    const apart = (site: Vec) => worldDistance(flightWorldContext(flight), site, edge);
    const here = sites.find((site) => site.x > 0 && apart(site) > apart(across))!;
    // Without the wrap, the other station is the nearer one.
    expect(edge.x - here.x).toBeLessThan(edge.x - across.x);
    model.state.progress[1].stations = [here.id, across.id];
    putAda(model, edge);
    goHome(model);
    model.startGalaxy(1);
    expect(model.state.flight!.player).toEqual({ x: across.x, y: across.y });
  });

  it("counts Cartwheel's hub once Ada knows it", () => {
    const model = flying(2);
    const start = (known: string[]) => {
      model.state.progress[2].known = known;
      putAda(model, model.state.flight!.player);
      goHome(model);
      model.startGalaxy(2);
      return model.state.flight!;
    };
    const { objects, player } = start([HUB_STATION]);
    const hub = objects.find(({ id }) => id === HUB_STATION)!;
    expect(player).not.toEqual(origin);
    expect(player).toEqual({ x: hub.x, y: hub.y });
    expect(start([]).player).toEqual(origin);
  });

  it("is the origin with no station known, and after Restart or a galaxy reset", () => {
    const model = flying();
    const [site] = stationsBy(model.state.flight!, { x: 12_000, y: 0 });
    putAda(model, site!);
    goHome(model);
    model.startGalaxy(1);
    expect(model.state.flight!.player).toEqual(origin);

    model.state.progress[1].stations = [site!.id];
    putAda(model, site!);
    goHome(model);
    expect(resetGalaxy(model.saveDocument(), 7).progress[1]).not.toHaveProperty("leftAt");
    model.backToTitle();
    model.restart();
    model.startGalaxy(1);
    expect(model.state.flight!.player).toEqual(origin);
  });

  it("survives a save between leaving and returning, and a malformed place is refused", () => {
    const model = flying();
    const [site] = stationsBy(model.state.flight!, { x: 12_000, y: 0 });
    model.state.progress[1].stations = [site!.id];
    putAda(model, { x: site!.x + 900, y: site!.y });
    goHome(model);
    const saved = JSON.parse(model.save()) as ReturnType<GameModel["saveDocument"]>;
    const reloaded = relaunch(CONTENT, structuredClone(saved));
    reloaded.startGalaxy(1);
    expect(reloaded.state.flight!.player).toEqual({ x: site!.x, y: site!.y });

    // A save from before the place was kept, or one whose stations are gone, starts at the origin.
    for (const change of [{ leftAt: undefined }, { stations: [] }]) {
      const older = structuredClone(saved);
      Object.assign(older.progress[1], change);
      const next = relaunch(CONTENT, JSON.stringify(older));
      next.startGalaxy(1);
      expect(next.state.flight!.player).toEqual(origin);
    }
    Object.assign(saved.progress[1], { leftAt: { x: "far", y: 0 } });
    expect(restoreSave(saved)).toBeNull();
  });

  it("does not apply to Continue, which resumes in place after a close or Back to title", () => {
    const model = flying();
    const [site] = stationsBy(model.state.flight!, { x: 12_000, y: 0 });
    model.state.progress[1].stations = [site!.id];
    const at = { x: site!.x + 1500, y: site!.y };
    putAda(model, at);
    expect(relaunch(CONTENT, model.save()).state.flight!.player).toEqual(at);
    model.backToTitle();
    model.continueGame();
    expect(model.state.flight!.player).toEqual(at);
  });
});

describe("a flight's start at a station", () => {
  it.each(GALAXY_NUMBERS)("is clear of rocks and enemies in galaxy %i", (galaxy) => {
    const model = flying(galaxy);
    const sites = stationsBy(model.state.flight!, origin, 30_000);
    for (const site of [sites[0]!, sites[Math.floor(sites.length / 2)]!]) {
      model.state.progress[galaxy].stations = [site.id];
      putAda(model, site);
      goHome(model);
      model.startGalaxy(galaxy);
      const flight = model.state.flight!;
      expect(flight.player).toEqual({ x: site.x, y: site.y });
      const apart = (point: Vec) => worldDistance(flightWorldContext(flight), point, site);
      const within = (kinds: readonly string[], reach: number, ambient = false) =>
        flight.objects
          .filter((object) => kinds.includes(object.kind) && apart(object) < reach)
          .filter(({ persistent, routeId }) => !ambient || (!persistent && routeId === undefined))
          .map(({ id }) => id);
      expect(within(["enemy", "rock", "debris"], STATION_EXCLUSION_RADIUS)).toEqual([]);
      expect(within(["enemy"], calm, true)).toEqual([]);
    }
  });

  it("sends home a boss that followed Ada to the station", () => {
    const flight = createFlight(CONTENT, 1, 4242, { known: [] });
    const site = stationsBy(flight, { x: 12_000, y: 0 })[0]!;
    const home = { x: site.x + 6000, y: site.y };
    const enemy = createEnemy(
      enemyCatalog.capital,
      { archetype: "capital", id: "boss", packId: null, phase: 0 },
      home,
    );
    const at = { x: site.x + 200, y: site.y };
    Object.assign(enemy, { engaged: true, position: { ...at } });
    const boss = { ...at, enemy, hp: 9, id: "boss", kind: "enemy" as const, radius: 60 };
    flight.objects.push({ ...boss, persistent: true });
    startAtStation(CONTENT, site, flight);
    const kept =
      flight.objects.find(({ id }) => id === "boss") ?? flight.world.notables["boss"] ?? null;
    expect(kept).toMatchObject({ enemy: { engaged: false }, hp: 9, ...home });
  });
});
