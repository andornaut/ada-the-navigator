export type StationStockCategory = "weapons" | "equipment" | "ammo";
/** The category a shop sells beside Ammo, in its left pane. */
export type StationOutfit = Exclude<StationStockCategory, "ammo">;
/** The categories a shop sells, one stock pane each, left to right: Weapons or Equipment, Ammo. */
export type StationShop = readonly [StationOutfit, "ammo"];

/** Authoritative docked-station capabilities: every station offers Jobs, Exchange and a shop. */
export interface StationServices {
  readonly exchange: true;
  readonly jobs: true;
  readonly shop: StationShop;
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

/**
 * What a station's shop sells (gameplay/economy.md "Stations"): Ammo beside Weapons or Equipment.
 * An ordinary station sells Weapons where `x + y + galaxy` of its cell is even and Equipment where
 * it is odd, so the two alternate across the grid and every station's neighbours sell the other.
 * A cell's shop stays stable when nearby stations are added or discovered. A named station sells
 * Equipment.
 */
export function stationShop(galaxy: number, id: string): StationShop {
  const match = /^station:(-?\d+),(-?\d+)$/.exec(id);
  if (!match) {
    return ["equipment", "ammo"];
  }
  const parity = (BigInt(match[1]!) + BigInt(match[2]!) + BigInt(galaxy)) % 2n;
  return [parity === 0n ? "weapons" : "equipment", "ammo"];
}
