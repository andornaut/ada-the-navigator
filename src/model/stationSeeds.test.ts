import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_POOL, JOB_REWARDS } from "../data/jobs.ts";
import { inRewardRange } from "../data/questRewards.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

/** A flight docked at the nearest seeded station. */
function dockedIn(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2, 3, 4, 5, 6] });
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]!;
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

  it.each(galaxies)(
    "galaxy %i's stations offer Jobs, Exchange and the shop, and save their board",
    (galaxy) => {
      const model = dockedIn(galaxy);
      const shop = ["gear", "ammo"];
      expect(model.stationServices).toMatchObject({ exchange: true, jobs: true, shop });
      expect(model.shopGroups()?.map(({ category }) => category)).toEqual(shop);
      // Phantom's stations have no keeper until its aftermath, so their welcome is generic.
      if (galaxy === 6) {
        expect(model.dockWelcome()?.line).toBeUndefined();
      } else {
        expect(model.dockWelcome()?.line.endsWith(" Need anything for your ship?")).toBe(true);
      }
      expect(model.jobBoard().filter((row) => row.kind === "job")).toHaveLength(3);
      const restored = restoreSave(model.save());
      expect(restored?.jobs.boards[galaxy]).toEqual(model.state.jobs.boards[galaxy]);
      expect(Object.keys(restored!.jobs.boards[galaxy]!)).toEqual([model.state.docked]);
    },
  );

  it("has two shops by every flight's start in every galaxy", () => {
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
      );
      expect(near.length, `galaxy ${galaxy}`).toBeGreaterThanOrEqual(2);
    }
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
