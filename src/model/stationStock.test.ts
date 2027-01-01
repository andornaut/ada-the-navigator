import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY, unlockedWeapons } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION, type RoutePosition } from "../data/galaxies.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";
import { dockedStock } from "../testing/stationStock.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";
import {
  type GearOffer,
  onSale,
  SHIP_TRACKS,
  shopRowState,
  stationShopRows,
  stationStock,
  stationStocks,
} from "./shop.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

/** An item's place in the basket: a paint counts as one item in any colour. */
const basketItem = (item: GearOffer) =>
  item.kind === "paint" ? "paint" : item.kind === "track" ? item.track : item.weapon;
const basket = (position: RoutePosition) =>
  ["laser", ...unlockedWeapons(position), ...SHIP_TRACKS, "paint"].sort();

describe("station stock", () => {
  it("stocks two to four different basket items and eligible ammo without random draws", () => {
    const random = vi.spyOn(crypto, "getRandomValues");
    random.mockClear();
    try {
      // The first galaxy offers the fewest weapons and the last offers all of them.
      for (const position of [1, 6] as const) {
        const unlocked = unlockedWeapons(position);
        const counts = [0, 0, 0, 0, 0];
        const stocked = new Map<string, number>();
        const colours = new Set<string>();
        for (let index = 0; index < 3000; index++) {
          const { ammo, gear } = stationStock(ECONOMY, position, `station:${index},2`);
          counts[gear.length]!++;
          expect(new Set(gear.map(basketItem)).size).toBe(gear.length);
          for (const item of gear) {
            expect(onSale(position, item)).toBe(true);
            stocked.set(basketItem(item), (stocked.get(basketItem(item)) ?? 0) + 1);
            if (item.kind === "paint") {
              colours.add(item.scheme);
            }
          }
          expect(ammo.length).toBeGreaterThanOrEqual(Math.min(2, unlocked.length));
          expect(ammo.length).toBeLessThanOrEqual(4);
          expect(ammo.every((weapon) => unlocked.includes(weapon))).toBe(true);
        }
        // Each count and each basket item is equally likely, and a paint takes any paid colour.
        expect(counts.slice(0, 2)).toEqual([0, 0]);
        for (const count of counts.slice(2)) {
          expect(Math.abs(count / 3000 - 1 / 3)).toBeLessThan(0.05);
        }
        expect([...stocked.keys()].sort()).toEqual(basket(position));
        for (const count of stocked.values()) {
          expect(Math.abs((count * stocked.size) / 9000 - 1)).toBeLessThan(0.15);
        }
        expect([...colours].sort()).toEqual(
          ECONOMY.paintOrder.filter((scheme) => scheme !== ECONOMY.defaultPaint).sort(),
        );
        expect(stationStock(ECONOMY, position, "station:1,2")).toEqual(
          stationStock(ECONOMY, position, "station:1,2"),
        );
      }
      expect(random).not.toHaveBeenCalled();
    } finally {
      random.mockRestore();
    }
  });

  it("sells every basket item at an ordinary shop inside each galaxy's charting circle", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      model.state.unlocked = [...GALAXY_NUMBERS];
      model.startGalaxy(galaxy);
      const position = ROUTE_POSITION[galaxy];
      const shops = worldStationsNear(
        flightStationContext(model.state.flight!),
        ECONOMY,
        galaxy,
        CHARTING_RADIUS,
        { x: 0, y: 0 },
      )
        .filter(({ id }) => id.startsWith("station:"))
        .map(({ id }) => stationStock(ECONOMY, position, id).gear.map(basketItem));
      const sold = new Set(shops.flat());
      expect([...sold].sort(), `galaxy ${galaxy}`).toEqual(basket(position));
    }
  });

  it("keeps selected identities after ownership, ammo, balances and upgrade changes", () => {
    const economy = newGameState().economy;
    const stock = stationStock(ECONOMY, 1, "station:1,2");
    const items = () =>
      (["gear", "ammo"] as const).flatMap((category) =>
        stationShopRows(ECONOMY, economy, stock, category).map(({ item }) =>
          item.kind === "ammo" ? item : basketItem(item),
        ),
      );
    const before = items();
    economy.ownedWeapons = ["multiLaser"];
    economy.ammo.multiLaser = ECONOMY.ammo.capacity;
    economy.stardust = 100000;
    economy.levels.weapons.laser = 3;
    economy.levels.weapons.multiLaser = 3;
    economy.paints = [...ECONOMY.paintOrder];
    expect(items()).toEqual(before);
  });

  it("sells an owned weapon as its next level, and unowned ammo only once its weapon is owned", () => {
    const model = dockedStock(1, ({ kind }) => kind === "weapon");
    const { economy } = model.state;
    const ammo = () => model.shopRows().find(({ item }) => item.kind === "ammo")!;
    const locked = ammo();
    expect(locked.requiresWeapon).toBe("multiLaser");
    expect(shopRowState(economy.stardust, locked)).toBe("unaffordable");
    const before = structuredClone(economy);
    expect(model.buy(locked.item)).toEqual({ kind: "refused", reason: "notForSale" });
    expect(economy).toEqual(before);
    expect(model.buy({ kind: "weapon", weapon: "multiLaser" }).kind).toBe("bought");
    const row = ammo();
    expect(row.item).toEqual(locked.item);
    expect(row.requiresWeapon).toBeUndefined();
    model.state.flight!.ammo.multiLaser = ECONOMY.ammo.capacity;
    const full = model.state.economy.stardust;
    expect(model.buy(row.item)).toEqual({ kind: "refused", reason: "notForSale" });
    expect(model.state.economy.stardust).toBe(full);
    model.state.stationRestock = { flightSeconds: 0, stations: {} };
    expect(model.shopRows()).toContainEqual(
      expect.objectContaining({
        item: { kind: "weaponUpgrade", weapon: "multiLaser" },
        level: { current: 1, max: 2 },
      }),
    );
  });

  it("refuses at purchase what the shop does not stock", () => {
    const model = dockedStock(6);
    const selected = stationStock(ECONOMY, ROUTE_POSITION[6], model.state.docked!);
    const weapon = unlockedWeapons(ROUTE_POSITION[6]).find(
      (id) => !selected.gear.some((item) => basketItem(item) === id),
    )!;
    expect(stationStocks(selected, { kind: "weapon", weapon })).toBe(false);
    expect(model.requestPurchase({ kind: "weapon", weapon })).toEqual({
      kind: "refused",
      reason: "notForSale",
    });
  });
});
