import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_POOL, JOB_REWARDS } from "../data/jobs.ts";
import { inRewardRange } from "../data/questRewards.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { type StationShop, stationShop } from "./stations/commerce/index.ts";
import { flightStationContext, HUB_STATION, worldStationsNear } from "./stations/index.ts";
import { periodicWorldGrid, worldCellsNear } from "./world/index.ts";

/** Every ordinary shop: Weapons or Equipment, then Ammo. */
const SHOPS: readonly StationShop[] = [
  ["weapons", "ammo"],
  ["equipment", "ammo"],
];
const WELCOME = {
  equipment: "Need anything for your ship?",
  weapons: "Need a new weapon?",
} as const;

/** A flight docked at the nearest seeded station whose shop sells exactly `shop`. */
function dockedIn(galaxy: GalaxyNumber, shop: StationShop = ["weapons", "ammo"]): GameModel {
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

  it.each([
    [1, "weapons and ammo"],
    [1, "equipment and ammo"],
    [5, "equipment and ammo"],
    [6, "weapons and ammo"],
  ] as const)(
    "galaxy %i's stations selling %s offer Jobs, Exchange and the shop, and save their board",
    (galaxy, sells) => {
      const shop = SHOPS.find((entry) => entry.join(" and ") === sells)!;
      const model = dockedIn(galaxy, shop);
      expect(model.stationServices).toMatchObject({ exchange: true, jobs: true, shop });
      expect(model.shopGroups()?.map(({ category }) => category)).toEqual(shop);
      const line = WELCOME[shop[0]];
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

  it("sells Weapons or Equipment beside Ammo, half each over the grid, in every galaxy", () => {
    const world = { worldSide: GALAXY_SIDE };
    const grid = periodicWorldGrid(world, ECONOMY.station.cellSize);
    for (const galaxy of galaxies) {
      // The checkerboard splits the full layout's cells evenly; the density only gates cells.
      const cells = [...worldCellsNear(grid, GALAXY_SIDE / 2, { x: 0, y: 0 })].map((cell) =>
        stationShop(galaxy, `station:${cell.x},${cell.y}`),
      );
      const even = cells.filter(([outfit]) => outfit === "weapons").length;
      expect(cells, `galaxy ${galaxy}`).toHaveLength(225);
      expect(Math.abs(2 * even - cells.length), `galaxy ${galaxy}`).toBeLessThanOrEqual(1);
      const shops = worldStationsNear(world, ECONOMY, galaxy, GALAXY_SIDE, { x: 0, y: 0 }).map(
        ({ id }) => stationShop(galaxy, id),
      );
      expect(shops.every(([, ammo]) => ammo === "ammo")).toBe(true);
      expect(new Set(shops.map(([outfit]) => outfit)), `galaxy ${galaxy}`).toEqual(
        new Set(["weapons", "equipment"]),
      );
    }
  });

  it("has a Weapons shop and an Equipment shop by every flight's start in every galaxy", () => {
    for (const galaxy of galaxies) {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [...galaxies];
      model.startGalaxy(galaxy);
      const flight = model.state.flight!;
      const near = worldStationsNear(
        flightStationContext(flight),
        ECONOMY,
        galaxy,
        ECONOMY.station.density.nearStartShops,
        flight.player,
      ).map(({ id }) => stationShop(galaxy, id)[0]);
      expect(near, `galaxy ${galaxy}`).toContain("weapons");
      expect(near, `galaxy ${galaxy}`).toContain("equipment");
    }
  });

  it("sells Equipment and Ammo at Cartwheel's hub, a named station", () => {
    expect(stationShop(2, HUB_STATION)).toEqual(["equipment", "ammo"]);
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
            : offer.type === "search"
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
      const range = JOB_REWARDS[6]![offer.type === "survey" ? "survey" : "rescue"]!;
      expect(inRewardRange(range, offer.reward)).toBe(true);
      if (offer.type === "rescue") {
        expect(offer.item).toBe("a traveler's pod");
      }
    }
  });
});
