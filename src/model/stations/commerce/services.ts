/** The stock panes of every shop, left to right. */
export const STATION_SHOP = ["gear", "ammo"] as const;
export type StationStockCategory = (typeof STATION_SHOP)[number];

/** Authoritative docked-station capabilities: every station offers Jobs, Exchange and a shop. */
export interface StationServices {
  readonly exchange: true;
  readonly jobs: true;
  readonly shop: typeof STATION_SHOP;
  readonly projects: boolean;
  readonly heldTask: boolean;
}

export function stationShopSeed(id: string): number {
  let seed = 0;
  for (let offset = 0; offset < id.length; offset++) {
    seed = (Math.imul(seed, 31) + id.charCodeAt(offset)) >>> 0;
  }
  return seed;
}
