export type StationStockCategory = "weapons" | "equipment" | "ammo";
/** The categories a shop sells, one stock pane each, in pane order. */
export type StationShop =
  readonly [StationStockCategory] | readonly [StationStockCategory, StationStockCategory];

/** Pane order: Weapons, then Equipment, then Ammo. */
const STATION_STOCK_CATEGORIES = ["weapons", "equipment", "ammo"] as const;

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

const mod = (value: bigint, base: bigint) => Number(((value % base) + base) % base);

/**
 * What a station's shop sells (gameplay/economy.md "Stations"). An ordinary station sells one
 * or two categories, half each by the parity of `x + y + galaxy` of its cell; `x + 2y + galaxy`
 * modulo three then picks the one category sold, or the one left out of two, evenly. A cell's
 * shop stays stable when nearby stations are added or discovered. A named station sells
 * Equipment with Weapons or with Ammo, from its id.
 */
export function stationShop(galaxy: number, id: string): StationShop {
  const match = /^station:(-?\d+),(-?\d+)$/.exec(id);
  if (!match) {
    return stationShopSeed(id) % 2 === 0 ? ["weapons", "equipment"] : ["equipment", "ammo"];
  }
  const x = BigInt(match[1]!);
  const y = BigInt(match[2]!);
  const g = BigInt(galaxy);
  const choice = STATION_STOCK_CATEGORIES[mod(x + 2n * y + g, 3n)]!;
  if (mod(x + y + g, 2n) === 0) {
    return [choice];
  }
  const [first, second] = STATION_STOCK_CATEGORIES.filter((category) => category !== choice);
  return [first!, second!];
}
