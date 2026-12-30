import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { PHANTOM_TUNING } from "../../data/phantom.ts";
import { enemyPerception } from "../../data/ranges.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { GameModel } from "../game/gameModel.ts";
import { flightStationContext, worldStationsNear } from "../stations/index.ts";
import type { FlightState } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";
import { awayFromStations, fightStationDistance } from "./index.ts";

function launch(galaxy: GalaxyNumber, seed: number): GameModel {
  const model = new GameModel(CONTENT, () => seed * 7919, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.startGalaxy(galaxy);
  return model;
}

const stationsOf = (flight: FlightState) =>
  worldStationsNear(flightStationContext(flight), ECONOMY, flight.galaxy, GALAXY_SIDE, {
    x: 0,
    y: 0,
  });

const nearest = (flight: FlightState, point: Vec) =>
  Math.min(
    ...stationsOf(flight).map((site) => worldDistance(flightWorldContext(flight), site, point)),
  );

it("keeps the order of sites far enough from every station, then takes the farthest", () => {
  const flight = launch(1, 1).state.flight!;
  const [station] = stationsOf(flight);
  const at = (x: number) => ({ x: station!.x + x, y: station!.y });
  const enough = fightStationDistance(1000);
  const sites = [at(300), at(enough + 200), at(900), at(enough + 10)];
  expect(awayFromStations(flight, 1000, sites)).toEqual([sites[1], sites[3], sites[2], sites[0]]);
});

it("puts the flagship's waypoint and the disk Manta holds out of view of every station's start", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const phantom = launch(6, seed).state.flight!;
    expect(nearest(phantom, phantom.phantom!.waypoint), `flagship ${seed}`).toBeGreaterThanOrEqual(
      fightStationDistance(PHANTOM_TUNING.battleReach),
    );
    const whirlpool = launch(3, seed);
    const { holodisk } = whirlpool.state.progress[3].requiredSites!;
    expect(nearest(whirlpool.state.flight!, holodisk!), `disk ${seed}`).toBeGreaterThanOrEqual(
      fightStationDistance(enemyPerception(3)),
    );
  }
});
