import { expect } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createUnpopulatedFlight } from "../model/flight/index.ts";
import { freshGalaxyGeography } from "../model/galaxyGeography.ts";
import { GameModel } from "../model/game.ts";
import { stationShop, type StationStockCategory } from "../model/stations/commerce/index.ts";
import { stationsNear } from "../model/stations/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "./launchSeeds.ts";
/** Docked at the galaxy's first seeded station whose shop sells exactly `shop`, in pane order. */
export function dockedStock(
  galaxy: GalaxyNumber = 1,
  shop: readonly StationStockCategory[] = ["weapons", "ammo"],
) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.selectedGalaxy = galaxy;
  model.state.unlocked = [1, galaxy];
  model.state.started = true;
  model.state.mode = "space";
  model.state.progress[galaxy].geography = freshGalaxyGeography(173);
  const flight = createUnpopulatedFlight(CONTENT, galaxy, 173, model.state.economy, 197);
  model.state.flight = flight;
  const site = stationsNear(ECONOMY, galaxy, 40000, flight.player).find(
    (site) => stationShop(galaxy, site.id).join() === shop.join(),
  )!;
  expect(site).toBeDefined();
  model.state.docked = site.id;
  model.state.progress[galaxy].stations.push(site.id);
  model.state.economy.stardust = 100000;
  return model;
}
