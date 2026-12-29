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
      gear: [
        { kind: "weapon", weapon: "multiLaser" },
        { kind: "weaponUpgrade", weapon: "laser" },
        { kind: "track", track: "engine" },
        { kind: "track", track: "shield" },
      ],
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
    const [weaponRow, laserRow] = stationShopRows(ECONOMY, economy, visit.stock, "gear", visit);
    expect(weaponRow).toMatchObject({ item: weapon, level: null, owned: true, price: null });
    expect(shopRowState(economy.stardust, weaponRow!)).toBe("owned");
    expect(laserRow).toMatchObject({
      item: laser,
      level: { current: 2 },
      owned: true,
      price: null,
    });
  });

  it("blocks a level-five offer in Sunflower and freezes the purchased level in Cartwheel", () => {
    const { economy, visit } = shop();
    const laser = { kind: "weaponUpgrade", weapon: "laser" } as const;
    economy.levels.weapons.laser = 4;
    const balance = economy.stardust;
    expect(buy(ECONOMY, laser, economy, visit)).toEqual({ kind: "refused", reason: "notForSale" });
    expect(economy.stardust).toBe(balance);
    expect(visit.state.stations).toEqual({});
    const cartwheel: StationShopVisit = { ...visit, galaxy: 2 };
    expect(requestPurchase(ECONOMY, economy, laser, cartwheel)).toEqual({
      kind: "confirm",
      left: balance - 1000,
      price: 1000,
    });
    expect(buy(ECONOMY, laser, economy, cartwheel)).toEqual({ kind: "bought", price: 1000 });
    expect(stationShopRows(ECONOMY, economy, visit.stock, "gear", cartwheel)[1]).toMatchObject({
      item: laser,
      level: { current: 5, max: 5 },
      purchased: true,
    });
    expect(stationShopRows(ECONOMY, economy, visit.stock, "gear", visit)[1]).toMatchObject({
      item: laser,
      level: { current: 5, max: 5 },
      owned: true,
      price: null,
    });
    expect(buy(ECONOMY, laser, economy, cartwheel)).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
  });

  it("restocks a persisted slot at 300 flight seconds only when docking, from the save's draw", () => {
    const { economy, visit } = shop();
    const engine = { kind: "track", track: "engine" } as const;
    expect(buy(ECONOMY, engine, economy, visit).kind).toBe("bought");
    advanceStationRestock(visit.state, 125);

    const saved: StationRestockState = JSON.parse(JSON.stringify(visit.state));
    const continued = { ...visit, state: saved };
    const rows = () => stationShopRows(ECONOMY, economy, continued.stock, "gear", continued);
    const items = () => rows().map(({ item }) => item);
    const before = items();
    advanceStationRestock(saved, 174.75);
    restockStationShop(ECONOMY, economy, 1, continued.stock, continued);
    expect(items()).toEqual(before);
    expect(shopRowState(economy.stardust, rows()[2]!)).toBe("owned");

    advanceStationRestock(saved, 0.25);
    expect(items()).toEqual(before);
    const again: StationRestockState = JSON.parse(JSON.stringify(saved));
    restockStationShop(ECONOMY, economy, 1, continued.stock, continued);
    const restocked = rows()[2]!;
    expect(items()).toEqual(before.map((item, index) => (index === 2 ? restocked.item : item)));
    expect(before).not.toContainEqual(restocked.item);
    expect(restocked.price).not.toBeNull();
    // The same save restocks the same item.
    restockStationShop(ECONOMY, economy, 1, continued.stock, { ...continued, state: again });
    expect(again).toEqual(saved);
    expect(stationStocks(continued.stock, restocked.item, continued)).toBe(true);
    expect(requestPurchase(ECONOMY, economy, engine, continued).kind).toBe("refused");
    expect(buy(ECONOMY, restocked.item, economy, continued).kind).toBe("bought");
  });

  it("restocks only what Ada can buy, the item just bought only when nothing else is left", () => {
    const { economy, visit: initial } = shop();
    const shield = { kind: "track", track: "shield" } as const;
    const visit = { ...initial, galaxy: 4 as const, stock: { ammo: [], gear: [shield] } };
    economy.stardust = 1_000_000;
    economy.ownedWeapons = ["multiLaser", "rapidMissile", "heavyMissile"];
    for (const weapon of ["laser", ...economy.ownedWeapons] as const) {
      economy.levels.weapons[weapon] = 4;
    }
    Object.assign(economy.levels, { engine: 4, tractor: 4 });
    economy.paints = ECONOMY.paintOrder.filter((scheme) => scheme !== "iris");
    const restocked = () => {
      const [row] = stationShopRows(ECONOMY, economy, visit.stock, "gear", visit);
      expect(buy(ECONOMY, row!.item, economy, visit).kind).toBe("bought");
      advanceStationRestock(visit.state, STATION_RESTOCK_SECONDS);
      restockStationShop(ECONOMY, economy, 3, visit.stock, visit);
      return stationShopRows(ECONOMY, economy, visit.stock, "gear", visit)[0]!;
    };
    const radar = restocked();
    // The Radar and the one colour Ada lacks are left beside the Shield just bought.
    expect([
      { kind: "track", track: "radar" },
      { kind: "paint", scheme: "iris" },
    ]).toContainEqual(radar.item);
    economy.levels.radar = 4;
    economy.paints = [...ECONOMY.paintOrder];
    setStationStockEntry(visit, "gear:0", { item: shield });
    economy.levels.shield = 2;
    expect(restocked()).toMatchObject({ item: shield, level: { current: 3, max: 4 }, price: 900 });
    // Nothing is left once the last level is bought: the slot stays Owned.
    expect(restocked()).toMatchObject({ item: shield, owned: true, purchased: true });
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
        price: ECONOMY.ammo.packPrice.multiLaser,
      });
      expect(economy.ammo.multiLaser).toBe(count * ECONOMY.ammo.pack.multiLaser);
      expect(rows()[0]).toEqual({
        item: ammo,
        level: null,
        owned: false,
        price: ECONOMY.ammo.packPrice.multiLaser,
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
    expect(rows()[0]).toMatchObject({
      item: ammo,
      owned: false,
      price: ECONOMY.ammo.packPrice.multiLaser,
    });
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
      left: stardust - ECONOMY.ammo.packPrice.multiLaser,
      price: ECONOMY.ammo.packPrice.multiLaser,
    });
    expect(buy(ECONOMY, ammo, economy, visit)).toEqual({
      kind: "bought",
      price: ECONOMY.ammo.packPrice.multiLaser,
    });
    expect(economy.ammo.multiLaser).toBe(ECONOMY.ammo.capacity);
    expect(economy.stardust).toBe(stardust - ECONOMY.ammo.packPrice.multiLaser);
    expect(rows()[0]).toMatchObject({
      full: true,
      owned: false,
      price: ECONOMY.ammo.packPrice.multiLaser,
    });
    expect(shopRowState(economy.stardust, rows()[0]!)).toBe("unaffordable");
    expect(requestPurchase(ECONOMY, economy, ammo, visit)).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
  });
  it("shows a paint Owned once Ada has its colour, and sells only the colour shown", () => {
    const { economy, visit: initial } = shop();
    const paint = { kind: "paint", scheme: "cobalt" } as const;
    const visit: StationShopVisit = {
      ...initial,
      stock: { ...initial.stock, gear: [paint, ...initial.stock.gear.slice(1)] },
    };
    const row = () => stationShopRows(ECONOMY, economy, visit.stock, "gear", visit)[0]!;
    expect(requestPurchase(ECONOMY, economy, { kind: "paint", scheme: "iris" }, visit)).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
    economy.paints.push("cobalt");
    expect(row()).toMatchObject({ item: paint, owned: true, price: null });
    expect(shopRowState(economy.stardust, row())).toBe("owned");
    economy.paints.pop();

    expect(buy(ECONOMY, paint, economy, visit).kind).toBe("bought");
    expect(shopRowState(economy.stardust, row())).toBe("owned");
    advanceStationRestock(visit.state, STATION_RESTOCK_SECONDS);
    restockStationShop(ECONOMY, economy, 1, visit.stock, visit);
    expect(row().item).not.toEqual(paint);
    expect(row().price).not.toBeNull();
    expect(economy).toMatchObject({ paint: "cobalt" });
    expect(economy.paints).toContain("cobalt");
  });
});
