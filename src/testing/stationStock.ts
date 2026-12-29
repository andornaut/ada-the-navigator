import { expect } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createUnpopulatedFlight } from "../model/flight/index.ts";
import { GameModel } from "../model/game/index.ts";
import { type ShopItem, stationStock } from "../model/index.ts";
import { stationsNear } from "../model/stations/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { fixedGeography } from "./fixedLayouts.ts";
import { supportEntropy } from "./launchSeeds.ts";

/** Whether a station of the galaxy stocks Gear that `wanted` accepts, before any purchase. */
export function stocksGear(
  galaxy: GalaxyNumber,
  stationId: string,
  wanted: (item: ShopItem) => boolean,
): boolean {
  return stationStock(ECONOMY, ROUTE_POSITION[galaxy], stationId).gear.some(wanted);
}

/** Docked at the galaxy's first seeded station that stocks Gear that `wanted` accepts. */
export function dockedStock(
  galaxy: GalaxyNumber = 1,
  wanted: (item: ShopItem) => boolean = () => true,
) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.selectedGalaxy = galaxy;
  model.state.unlocked = [1, galaxy];
  model.state.started = true;
  model.state.mode = "space";
  model.state.progress[galaxy].geography = fixedGeography(173);
  const flight = createUnpopulatedFlight(CONTENT, galaxy, 173, model.state.economy, 197);
  model.state.flight = flight;
  const site = stationsNear(ECONOMY, galaxy, 40000, flight.player).find(({ id }) =>
    stocksGear(galaxy, id, wanted),
  )!;
  expect(site).toBeDefined();
  model.state.docked = site.id;
  model.state.progress[galaxy].stations.push(site.id);
  model.state.economy.stardust = 100000;
  return model;
}
