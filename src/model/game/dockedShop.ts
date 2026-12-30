import { ECONOMY } from "../../data/economy.ts";
import type { RoutePosition } from "../../data/galaxies.ts";
import { type ShopItem, stationShopRows, stationStock, stationStocks } from "../shop.ts";
import type { StationServices, StationStockCategory } from "../stations/commerce/index.ts";
import type { EconomyState, GameState } from "../types.ts";

type DockedShopState = Readonly<Pick<GameState, "docked" | "flight" | "stationRestock">>;

/** Resolve the station's context, eligible stock, and existing visit without mutating the economy. */
export function dockedShopSupply(
  services: StationServices | null,
  position: RoutePosition,
  docked: DockedShopState,
) {
  const { docked: id, flight } = docked;
  const galaxy = flight?.galaxy;
  if (!id || !galaxy || !services) {
    return undefined;
  }
  const stock = stationStock(ECONOMY, position, id);
  const station = { galaxy, stationId: id };
  const state = docked.stationRestock;
  const visit = state && { ...station, state, stock };
  return { position, station, stock, visit };
}

type DockedShopSupply = NonNullable<ReturnType<typeof dockedShopSupply>>;

export function dockedShopOffers(supply: DockedShopSupply, item: ShopItem): boolean {
  return stationStocks(supply.stock, item, supply.visit);
}

export function dockedShopGroups(economy: EconomyState, supply: DockedShopSupply) {
  const { position, stock, visit } = supply;
  const rows = (category: StationStockCategory) =>
    stationShopRows(ECONOMY, economy, stock, category, visit, position);
  return [
    { category: "gear", rows: rows("gear") },
    { category: "ammo", rows: rows("ammo") },
  ] as const;
}
