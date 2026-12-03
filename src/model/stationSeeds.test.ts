import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_POOL } from "../data/jobs.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game.ts";
import { stationShop, type StationStockCategory } from "./stations/commerce/index.ts";
import { flightStationContext, HUB_STATION, worldStationsNear } from "./stations/index.ts";

/** Every ordinary shop: one or two of the categories, in pane order. */
const SHOPS: readonly (readonly StationStockCategory[])[] = [
  ["weapons"],
  ["equipment"],
  ["ammo"],
  ["weapons", "equipment"],
  ["weapons", "ammo"],
  ["equipment", "ammo"],
];
const WELCOME = {
  ammo: "Running low on ammo?",
  equipment: "Need anything for your ship?",
  weapons: "Need a new weapon?",
} as const;

/** A flight docked at the nearest seeded station whose shop sells exactly `shop`. */
function dockedIn(
  galaxy: GalaxyNumber,
  shop: readonly StationStockCategory[] = ["weapons", "ammo"],
): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2, 3, 4, 5, 6] });
  model.startGalaxy(galaxy);
  playOpening(model);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40000, {
    x: 0,
    y: 0,
  })
    .filter(({ id }) => stationShop(galaxy, id).join() === shop.join())
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]!;
  ensureStation(CONTENT, site.id, flight);
  model.state.progress[galaxy].stations = [site.id];
  flight.objects = flight.objects.filter((object) => !object.enemy);
  flight.player = { x: site.x + 100, y: site.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  model.interact();
  if (galaxy === 5) {
    expect(model.state.docked).toBe(site.id);
    expect(model.state.dialogue).toBeNull();
    const arrival = model.stationTalk?.panel;
    expect(arrival?.context).toBe("andromeda:arrival");
    expect(arrival?.choices.map(({ id }) => id)).toEqual(["continue"]);
    model.chooseStationTalk(arrival!, "continue");
    expect(model.state.progress[5].introduced).toBe(true);
  }
  expect(model.state.docked).toBe(site.id);
  expect(model.stationServices?.jobs).toBe(true);
  return model;
}

describe("station services in every galaxy", () => {
  const galaxies = [1, 2, 3, 4, 5, 6] as const;

  it.each(galaxies.flatMap((galaxy) => SHOPS.map((shop) => [galaxy, shop.join(" and ")] as const)))(
    "galaxy %i's stations selling %s offer Jobs, Exchange and the shop, and save their board",
    (galaxy, sells) => {
      const shop = SHOPS.find((entry) => entry.join(" and ") === sells)!;
      const model = dockedIn(galaxy, shop);
      expect(model.stationServices).toMatchObject({ exchange: true, jobs: true, shop });
      expect(model.shopGroups()?.map(({ category }) => category)).toEqual(shop);
      const line = shop.length === 1 ? WELCOME[shop[0]!] : "Take a look around the shop.";
      // Phantom's stations have no keeper until its aftermath, so their welcome is generic.
      if (galaxy === 6) {
        expect(model.dockWelcome()?.line).toBeUndefined();
      } else {
        expect(model.dockWelcome()?.line.endsWith(` ${line}`)).toBe(true);
      }
      expect(model.jobBoard().filter((row) => row.kind === "job")).toHaveLength(3);
      const restored = restoreSave(model.save());
      expect(restored?.jobs.boards[galaxy]).toEqual(model.state.jobs.boards[galaxy]);
      expect(Object.keys(restored!.jobs.boards[galaxy]!)).toEqual([model.state.docked]);
    },
  );

  it("sells one or two categories half each, each category evenly, in every galaxy", () => {
    for (const galaxy of galaxies) {
      const ids = new Set(
        worldStationsNear({ worldSide: GALAXY_SIDE }, ECONOMY, galaxy, GALAXY_SIDE, {
          x: 0,
          y: 0,
        }).map(({ id }) => id),
      );
      const shops = [...ids].map((id) => stationShop(galaxy, id));
      const single = shops.filter((shop) => shop.length === 1);
      const sold = (category: StationStockCategory, among: typeof shops) =>
        among.filter((shop) => shop.includes(category)).length;
      const categories = ["weapons", "equipment", "ammo"] as const;
      expect(ids.size, `galaxy ${galaxy}`).toBeGreaterThan(200);
      expect(Math.abs(2 * single.length - shops.length), `galaxy ${galaxy}`).toBeLessThanOrEqual(3);
      for (const category of categories) {
        expect(Math.abs(3 * sold(category, single) - single.length)).toBeLessThanOrEqual(6);
        expect(Math.abs(2 * sold(category, shops) - shops.length)).toBeLessThanOrEqual(6);
      }
    }
  });

  it("sells Equipment and one other category at Cartwheel's hub, a named station", () => {
    const shop = stationShop(2, HUB_STATION);
    expect(shop).toHaveLength(2);
    expect(shop).toContain("equipment");
  });
});

describe("stations in Needle, Andromeda and Phantom", () => {
  it.each([4, 5] as const)("galaxy %i's stations offer its pool's jobs", (galaxy) => {
    const model = dockedIn(galaxy);
    const board = model.jobBoard().filter((row) => row.kind === "job");
    expect(board).toHaveLength(3);
    const offers = model.state.jobs.boards[galaxy]![model.state.docked!]!;
    const pool = JOB_POOL[galaxy]!;
    for (const offer of offers) {
      const items =
        offer.type === "delivery"
          ? pool.delivery
          : offer.type === "rescue"
            ? pool.craft
            : offer.type === "hunt"
              ? pool.lost
              : null;
      if (items) {
        expect(items, offer.type).toContain(offer.item);
      }
    }
    // Saves keep the galaxy's board and its docked station.
    const restored = restoreSave(model.save());
    expect(restored?.docked).toBe(model.state.docked);
    expect(restored?.jobs.boards[galaxy]).toEqual(model.state.jobs.boards[galaxy]);
  });

  it("offers only surveys and rescues of a traveler's pod at Phantom's stations", () => {
    const model = dockedIn(6);
    model.jobBoard();
    const offers = model.state.jobs.boards[6]![model.state.docked!]!;
    expect(offers).toHaveLength(3);
    expect(offers.every(({ type }) => type === "survey" || type === "rescue")).toBe(true);
    for (const offer of offers) {
      expect(offer.reward).toBe(offer.type === "survey" ? 60 : 150);
      if (offer.type === "rescue") {
        expect(offer.item).toBe("a traveler's pod");
      }
    }
  });
});
