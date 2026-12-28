import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { supportEntropy } from "../testing/launch.ts";
import { GameModel } from "./game/gameModel.ts";
import { type ShopItem, shopRowState } from "./shop.ts";
import { flightStationContext, type StationSite, worldStationsNear } from "./stations/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function dock(model: GameModel, site: StationSite) {
  const flight = model.state.flight!;
  flight.player = { x: site.x, y: site.y };
  flight.objects = [{ ...site, hp: 1, kind: "station", radius: 80 }];
  model.interact();
  expect(model.state.docked).toBe(site.id);
}

/** Docked at the nearest station that stocks an equipment track. */
function outfitter(galaxy: GalaxyNumber = 1) {
  const launch = () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2];
    model.state.economy.stardust = 100_000;
    model.startGalaxy(galaxy);
    return model;
  };
  const flight = launch().state.flight!;
  const sites = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    galaxy,
    60_000,
    flight.player,
  ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  for (const site of sites) {
    const model = launch();
    model.state.progress[galaxy].stations.push(site.id);
    dock(model, site);
    const row = model.shopRows().find(({ item }) => item.kind === "track");
    if (row) {
      return { model, row, site };
    }
  }
  throw new Error("No station near the start stocks an equipment track");
}

function purchase(model: GameModel, item: ShopItem) {
  const balance = model.state.economy.stardust;
  model.state.economy.stardust = 0;
  expect(model.buy(item)).toEqual({ kind: "refused", reason: "cantAfford" });
  expect(model.state.stationRestock).toBeUndefined();
  model.state.economy.stardust = balance;
  expect(model.requestPurchase(item).kind).toBe("confirm");
  expect(model.saveDocument()).not.toHaveProperty("stationRestock");
  expect(model.buy(item).kind).toBe("bought");
}

function jump(model: GameModel, galaxy: GalaxyNumber) {
  expect(model.openGalaxyMap()).toBe(true);
  model.viewGalaxy(ROUTE_POSITION[galaxy]);
  expect(model.jump()).toBe(true);
  expect(model.state.flight?.galaxy).toBe(galaxy);
}

describe("station restock through GameModel and the save codec", () => {
  it("keeps the purchased row through Continue and rotates it only on a later eligible dock", () => {
    const { model, row, site } = outfitter();
    const findRow = (game: GameModel) =>
      game.shopRows().find(({ item }) => JSON.stringify(item) === JSON.stringify(row.item));
    purchase(model, row.item);
    const purchased = findRow(model)!;
    expect(shopRowState(model.state.economy.stardust, purchased)).toBe("owned");
    expect(purchased.level?.current).toBe(row.level!.current + 1);
    expect(model.requestPurchase(row.item)).toEqual({ kind: "refused", reason: "notForSale" });
    model.step(30, idle);
    expect(model.state.stationRestock?.flightSeconds).toBe(0);

    // Resume a real save with most of the cooldown already spent.
    const save = JSON.parse(model.save());
    save.stationRestock.flightSeconds = 299.9;
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, save);
    expect(resumed.screen).toBe("start");
    resumed.step(30, idle);
    expect(resumed.state.stationRestock?.flightSeconds).toBe(299.9);
    resumed.continueGame();
    expect(resumed.state.docked).toBe(site.id);
    expect(findRow(resumed)).toEqual(purchased);
    resumed.undock();
    dock(resumed, site);
    expect(findRow(resumed)).toEqual(purchased);
    expect(resumed.buy(row.item)).toEqual({ kind: "refused", reason: "notForSale" });

    resumed.undock();
    jump(resumed, 2);
    const flight = resumed.state.flight!;
    const before = flight.time;
    resumed.step(0.15, idle);
    expect(resumed.state.stationRestock!.flightSeconds - 299.9).toBeCloseTo(flight.time - before);
    expect(resumed.state.stationRestock!.flightSeconds).toBeGreaterThan(300);
    resumed.state.dialogue = null;
    jump(resumed, 1);
    dock(resumed, site);
    expect(findRow(resumed)).toBeUndefined();
    const replacement = resumed.shopRows().find(({ item, price }) => {
      return (
        price !== null &&
        !model.shopRows().some((base) => JSON.stringify(base.item) === JSON.stringify(item))
      );
    });
    expect(replacement).toBeDefined();
    expect(resumed.requestPurchase(replacement!.item).kind).toBe("confirm");
    expect(restoreSave(resumed.save())?.stationRestock).toEqual(resumed.state.stationRestock);
  });

  it("buys level five in Cartwheel and preserves it through Continue and an earlier flight", () => {
    const { model, row, site } = outfitter(2);
    if (row.item.kind !== "track") {
      throw new Error("Expected an equipment track");
    }
    const { track } = row.item;
    model.state.flight!.levels[track] = 4;
    const price = ECONOMY.trackPrices[track][3]!;
    expect(model.shopRows()).toContainEqual(
      expect.objectContaining({ item: row.item, level: { current: 4, max: 5 }, price }),
    );
    expect(model.state.stationRestock).toBeUndefined();
    expect(model.requestPurchase(row.item)).toMatchObject({ kind: "confirm", price });
    expect(model.buy(row.item)).toEqual({ kind: "bought", price });
    const document = model.saveDocument();
    const stationKey = JSON.stringify([2, site.id]);
    const entry = Object.values(document.stationRestock!.stations[stationKey]!)[0]!;
    expect(entry.purchased?.level).toEqual({ current: 5, max: 5 });
    expect(restoreSave(document)?.flight?.levels[track]).toBe(5);

    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.state.docked).toBe(site.id);
    expect(resumed.state.flight?.levels[track]).toBe(5);
    resumed.undock();
    jump(resumed, 1);
    expect(resumed.state.flight?.levels[track]).toBe(5);
    expect(restoreSave(resumed.save())?.economy.levels[track]).toBe(5);
  });

  it("loads a purchase saved at a lower highest level, and refuses one above the galaxy's", () => {
    const { model, row, site } = outfitter(2);
    if (row.item.kind !== "track") {
      throw new Error("Expected an equipment track");
    }
    const { track } = row.item;
    model.state.flight!.levels[track] = 3;
    expect(model.buy(row.item).kind).toBe("bought");
    const document = model.saveDocument();
    const [entry] = Object.values(document.stationRestock!.stations[JSON.stringify([2, site.id])]!);
    entry!.purchased!.level = { current: 4, max: 4 };
    const restored = restoreSave(document);
    expect(restored?.stationRestock).toEqual(document.stationRestock);
    expect(restored?.flight?.levels[track]).toBe(4);
    for (const level of [
      { current: 4, max: 3 },
      { current: 4, max: 4.5 },
      { current: 4, max: 6 },
    ]) {
      entry!.purchased!.level = level;
      expect(restoreSave(document)).toBeNull();
    }
  });

  it("counts only simulated slices when depletion interrupts a step", () => {
    const { model, row } = outfitter();
    purchase(model, row.item);
    model.undock();
    const flight = model.state.flight!;
    endArrivalGrace(flight);
    flight.shield = 0.1;
    flight.shots.push({
      ...flight.player,
      damage: 1,
      enemy: true,
      hitIds: [],
      id: "restock-depletion",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    });
    const before = flight.time;
    model.step(0.2, idle);
    const elapsed = flight.time - before;
    expect(model.state.flight).toBeNull();
    expect(elapsed).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(0.2);
    expect(model.state.stationRestock?.flightSeconds).toBe(elapsed);
  });

  it("keeps old saves and rejects impossible saved slots, items, duplicate offers and snapshots", () => {
    const { model, row, site } = outfitter();
    expect(restoreSave(model.save())).not.toHaveProperty("stationRestock");
    purchase(model, row.item);
    const document = model.saveDocument();
    const stationKey = JSON.stringify([1, site.id]);
    const slots = document.stationRestock!.stations[stationKey]!;
    const [slot] = Object.keys(slots);
    const entry = Object.values(slots)[0]!;
    const other = model.shopRows().find(({ purchased }) => !purchased)!;
    expect(restoreSave(document)?.stationRestock).toEqual(document.stationRestock);

    const withSlots = (changed: unknown) => ({
      ...document,
      stationRestock: { ...document.stationRestock, stations: { [stationKey]: changed } },
    });
    for (const malformed of [
      { ["gear:99"]: entry },
      { [slot!]: { ...entry, item: { kind: "track", track: "__proto__" } } },
      { [slot!]: { ...entry, item: { kind: "holodisk" } } },
      { [slot!]: { ...entry, purchased: { ...entry.purchased, availableAfter: 301 } } },
      { [slot!]: { ...entry, purchased: { ...entry.purchased, level: { current: 99, max: 99 } } } },
      { [slot!]: { item: other.item } },
    ]) {
      expect(restoreSave(withSlots(malformed))).toBeNull();
    }
  });

  it("drops purchases recorded in the retired Weapons and Equipment slots, keeping the gear", () => {
    const { model, row, site } = outfitter();
    const items = () => model.shopRows().map(({ item }) => item);
    const stocked = items();
    purchase(model, row.item);
    const document = model.saveDocument();
    const stationKey = JSON.stringify([1, site.id]);
    const [slot, entry] = Object.entries(document.stationRestock!.stations[stationKey]!)[0]!;
    const elsewhere = JSON.stringify([1, "station:1,0"]);
    const former = (stations: unknown) => ({
      ...document,
      stationRestock: { ...document.stationRestock!, stations },
    });
    const mixed = restoreSave(
      former({
        [elsewhere]: { "equipment:1": entry, "equipment:3": entry, "weapons:0": entry },
        [stationKey]: { "equipment:0": entry, [slot]: entry },
      }),
    );
    expect(mixed?.stationRestock).toEqual(document.stationRestock);
    expect(mixed?.economy).toEqual(model.state.economy);

    const old = former({ [stationKey]: { "equipment:0": entry } });
    expect(restoreSave(old)?.stationRestock?.stations).toEqual({});
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, JSON.stringify(old));
    resumed.continueGame();
    expect(resumed.state.docked).toBe(site.id);
    expect(resumed.state.economy).toEqual(model.state.economy);
    expect(resumed.shopRows().map(({ item }) => item)).toEqual(stocked);
  });
});
