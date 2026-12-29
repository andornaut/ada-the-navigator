import { ECONOMY, type EconomyCatalog } from "../data/economy.ts";

/**
 * The economy catalog with a station in every grid cell, the full layout: seam and identity checks
 * reach far cells that the real density almost never fills.
 */
export const FULL_STATION_LAYOUT: EconomyCatalog = {
  ...ECONOMY,
  station: {
    ...ECONOMY.station,
    density: { ...ECONOMY.station.density, chartingRadius: Infinity, fixed: {}, innerChance: 1 },
  },
};
