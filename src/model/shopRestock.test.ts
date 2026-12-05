import { describe, expect, it } from "vitest";

import { ECONOMY } from "../data/economy.ts";
import { newGameState } from "./game/gameModel.ts";
import {
  buy,
  requestPurchase,
  restockStationShop,
  shopRowState,
  stationShopRows,
  type StationShopVisit,
  stationStocks,
} from "./shop.ts";
import {
  advanceStationRestock,
  newStationRestock,
  setStationStockEntry,
  STATION_RESTOCK_SECONDS,
  type StationRestockState,
} from "./stations/commerce/index.ts";

function shop() {
  const { economy } = newGameState();
  economy.stardust = 100_000;
  const visit: StationShopVisit = {
    galaxy: 1,
    state: newStationRestock(),
    stationId: "station:1,2",
    stock: {
      ammo: ["multiLaser"],
      equipment: [
        { kind: "track", track: "engine" },
        { kind: "track", track: "shield" },
      ],
      weapons: ["multiLaser", "laser"],
    },
  };
  return { economy, visit };
}

describe("shop stock purchases", () => {
  it("freezes the purchased weapon and the offered upgrade level after success", () => {
    const { economy, visit } = shop();
    const weapon = { kind: "weapon", weapon: "multiLaser" } as const;
    const upgrade = { kind: "weaponUpgrade", weapon: "multiLaser" } as const;
    const laser = { kind: "weaponUpgrade", weapon: "laser" } as const;

    expect(requestPurchase(ECONOMY, economy, weapon, visit).kind).toBe("confirm");
    expect(visit.state.stations).toEqual({});
    expect(buy(ECONOMY, weapon, economy, visit).kind).toBe("bought");
    expect(buy(ECONOMY, laser, economy, visit).kind).toBe("bought");
    const before = structuredClone(economy);
    expect(requestPurchase(ECONOMY, economy, upgrade, visit).kind).toBe("refused");
    expect(buy(ECONOMY, upgrade, economy, visit).kind).toBe("refused");
    expect(buy(ECONOMY, laser, economy, visit).kind).toBe("refused");
    expect(economy).toEqual(before);

    // A subsequent upgrade elsewhere cannot change this station's purchased level.
    economy.levels.weapons.laser++;
    const [weaponRow, laserRow] = stationShopRows(ECONOMY, economy, visit.stock, "weapons", visit);
    expect(weaponRow).toMatchObject({ item: weapon, level: null, owned: true, price: null });
    expect(shopRowState(economy.stardust, weaponRow!)).toBe("owned");
    expect(laserRow).toMatchObject({
      item: laser,
      level: { current: 2 },
      owned: true,
      price: null,
    });
  });

  it("blocks a level-four offer before Cartwheel and freezes the purchased level in Cartwheel", () => {
    const { economy, visit } = shop();
    const laser = { kind: "weaponUpgrade", weapon: "laser" } as const;
    economy.levels.weapons.laser = 3;
    const balance = economy.stardust;
    expect(buy(ECONOMY, laser, economy, visit)).toEqual({ kind: "refused", reason: "notForSale" });
    expect(economy.stardust).toBe(balance);
    expect(visit.state.stations).toEqual({});
    const cartwheel: StationShopVisit = { ...visit, galaxy: 2 };
    expect(requestPurchase(ECONOMY, economy, laser, cartwheel)).toEqual({
      kind: "confirm",
      left: balance - 1200,
      price: 1200,
    });
    expect(buy(ECONOMY, laser, economy, cartwheel)).toEqual({ kind: "bought", price: 1200 });
    expect(stationShopRows(ECONOMY, economy, visit.stock, "weapons", cartwheel)[1]).toMatchObject({
      item: laser,
      level: { current: 4, max: 4 },
      purchased: true,
    });
    expect(stationShopRows(ECONOMY, economy, visit.stock, "weapons", visit)[1]).toMatchObject({
      item: laser,
      level: { current: 4, max: 4 },
      owned: true,
      price: null,
    });
    expect(buy(ECONOMY, laser, economy, cartwheel)).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
  });

  it("rotates a persisted slot at 300 flight seconds only when docking, without duplicating stock", () => {
    const { economy, visit } = shop();
    const engine = { kind: "track", track: "engine" } as const;
    const tractor = { kind: "track", track: "tractor" } as const;
    const shield = { kind: "track", track: "shield" } as const;
    expect(buy(ECONOMY, engine, economy, visit).kind).toBe("bought");
    advanceStationRestock(visit.state, 125);

    const saved: StationRestockState = JSON.parse(JSON.stringify(visit.state));
    const continued = { ...visit, state: saved };
    const rows = () => stationShopRows(ECONOMY, economy, continued.stock, "equipment", continued);
    advanceStationRestock(saved, 174.75);
    restockStationShop(ECONOMY, economy, 1, continued.stock, continued);
    expect(rows().map(({ item }) => item)).toEqual([engine, shield]);
    expect(shopRowState(economy.stardust, rows()[0]!)).toBe("owned");

    advanceStationRestock(saved, 0.25);
    expect(rows().map(({ item }) => item)).toEqual([engine, shield]);
    restockStationShop(ECONOMY, economy, 1, continued.stock, continued);
    expect(rows().map(({ item }) => item)).toEqual([tractor, shield]);
    expect(rows()[0]?.price).toBe(ECONOMY.trackPrices.tractor[0]);
    expect(stationStocks(continued.stock, tractor, continued)).toBe(true);
    expect(requestPurchase(ECONOMY, economy, engine, continued).kind).toBe("refused");
    expect(buy(ECONOMY, tractor, economy, continued).kind).toBe("bought");
    expect(economy.levels.engine).toBe(2);
  });

  it("keeps an ammo row buyable after every purchase and never rotates it", () => {
    const { economy, visit: initial } = shop();
    const visit: StationShopVisit = {
      ...initial,
      stock: { ...initial.stock, ammo: ["multiLaser", "rapidMissile"] },
    };
    const ammo = { kind: "ammo", weapon: "multiLaser" } as const;
    economy.ownedWeapons.push("multiLaser", "heavyMissile");
    economy.ammo.multiLaser = 0;
    const rows = () => stationShopRows(ECONOMY, economy, visit.stock, "ammo", visit);
    for (let count = 1; count <= 4; count++) {
      expect(buy(ECONOMY, ammo, economy, visit)).toEqual({
        kind: "bought",
        price: ECONOMY.ammo.packPrice,
      });
      expect(economy.ammo.multiLaser).toBe(count * ECONOMY.ammo.pack.multiLaser);
      expect(rows()[0]).toEqual({
        inUse: false,
        item: ammo,
        level: null,
        owned: false,
        price: ECONOMY.ammo.packPrice,
      });
      expect(shopRowState(economy.stardust, rows()[0]!)).toBe("forSale");
    }
    expect(visit.state.stations).toEqual({});

    // A purchase record left in the slot neither marks it Owned nor lets it rotate.
    setStationStockEntry(visit, "ammo:0", {
      item: ammo,
      purchased: { availableAfter: STATION_RESTOCK_SECONDS, level: null },
    });
    advanceStationRestock(visit.state, STATION_RESTOCK_SECONDS);
    restockStationShop(ECONOMY, economy, 3, visit.stock, visit);
    expect(rows()[0]).toMatchObject({ item: ammo, owned: false, price: ECONOMY.ammo.packPrice });
    expect(buy(ECONOMY, ammo, economy, visit).kind).toBe("bought");
  });

  it("fills a pack that would pass 9,999 to 9,999 at the full pack price, then greys the row", () => {
    const { economy, visit } = shop();
    const ammo = { kind: "ammo", weapon: "multiLaser" } as const;
    economy.ownedWeapons.push("multiLaser");
    economy.ammo.multiLaser = ECONOMY.ammo.capacity - 10;
    const stardust = economy.stardust;
    const rows = () => stationShopRows(ECONOMY, economy, visit.stock, "ammo", visit);
    expect(requestPurchase(ECONOMY, economy, ammo, visit)).toEqual({
      kind: "confirm",
      left: stardust - ECONOMY.ammo.packPrice,
      price: ECONOMY.ammo.packPrice,
    });
    expect(buy(ECONOMY, ammo, economy, visit)).toEqual({
      kind: "bought",
      price: ECONOMY.ammo.packPrice,
    });
    expect(economy.ammo.multiLaser).toBe(ECONOMY.ammo.capacity);
    expect(economy.stardust).toBe(stardust - ECONOMY.ammo.packPrice);
    expect(rows()[0]).toMatchObject({ full: true, owned: false, price: ECONOMY.ammo.packPrice });
    expect(shopRowState(economy.stardust, rows()[0]!)).toBe("unaffordable");
    expect(requestPurchase(ECONOMY, economy, ammo, visit)).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
  });
  it("keeps a purchased paint owned after replacing its stock slot", () => {
    const { economy, visit: initial } = shop();
    const paint = { kind: "paint", scheme: "cobalt" } as const;
    const visit: StationShopVisit = {
      ...initial,
      stock: { ...initial.stock, equipment: [paint, ...initial.stock.equipment] },
    };
    expect(buy(ECONOMY, paint, economy, visit).kind).toBe("bought");
    const rows = () => stationShopRows(ECONOMY, economy, visit.stock, "equipment", visit);
    expect(rows()[0]).toMatchObject({ item: paint, owned: true, price: null });
    expect(shopRowState(economy.stardust, rows()[0]!)).toBe("owned");

    advanceStationRestock(visit.state, 300);
    restockStationShop(ECONOMY, economy, 1, visit.stock, visit);
    expect(rows().some(({ item }) => item.kind === "paint" && item.scheme === "cobalt")).toBe(
      false,
    );
    expect(economy.paints).toContain("cobalt");
    expect(economy.paint).toBe("cobalt");
  });
});
