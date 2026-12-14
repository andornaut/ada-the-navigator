import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { KEEPERS, PHANTOM_KEEPER_GREETINGS, SETTLER_GREETING } from "../data/keepers.ts";
import { projectsWelcomeKey } from "../data/projects.ts";
import { STATION_KEEPER_COPY } from "../data/stationCopy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { resolveStationGreeting } from "./game/stationGreeting.ts";
import { greetingLines, stationKeeper, stationRank, worldStationKeeper } from "./keepers.ts";
import { stationShop } from "./stations/commerce/index.ts";
import {
  flightStationContext,
  HUB_STATION,
  namesStation,
  worldStationsNear,
} from "./stations/index.ts";
import type { FlightState } from "./types.ts";

const COPY = readFileSync(new URL("../../gameplay/player-copy.md", import.meta.url), "utf8");

/** A galaxy's stations within reach of its origin, nearest first. */
function nearest(galaxy: GalaxyNumber, count: number, flight?: FlightState) {
  const context = flight ? flightStationContext(flight) : {};
  return worldStationsNear(context, ECONOMY, galaxy, 40_000, { x: 0, y: 0 })
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
    .slice(0, count);
}

/** A Sunflower flight beside its nearest station, discovered, nothing else in reach. */
function beside() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const [station] = nearest(1, 1, flight);
  flight.objects = [];
  ensureStation(CONTENT, station!.id, flight);
  model.state.progress[1].stations.push(station!.id);
  flight.player = { x: station!.x, y: station!.y };
  flight.dangerFor = 0;
  model.state.dialogue = null;
  return { model, station: station! };
}

/** Docks at the station beside Ada and returns the lines the welcome shows, tapping through. */
function dockAndRead(model: GameModel): string[] {
  model.interact();
  expect(model.state.docked).not.toBeNull();
  const lines = [model.stationGreeting!.line];
  while (model.stationGreeting!.index < model.stationGreeting!.count - 1) {
    model.advanceGreeting();
    lines.push(model.stationGreeting!.line);
  }
  return lines;
}

describe("station keepers", () => {
  it("gives the nearest three stations of a galaxy its three keepers, by rank", () => {
    for (const galaxy of [1, 3] as const) {
      const sites = nearest(galaxy, 4);
      expect(sites.map(({ id }) => stationRank(ECONOMY, galaxy, id))).toEqual([0, 1, 2, 3]);
      expect(sites.map(({ id }) => stationKeeper(ECONOMY, galaxy, id)?.key)).toEqual([
        ...KEEPERS[galaxy]!.keepers,
        KEEPERS[galaxy]!.keepers[0],
      ]);
    }
  });

  it("keeps Cartwheel's hub for Quartz, with its own lines, and gives its stations Slate and Garnet", () => {
    const hub = stationKeeper(ECONOMY, 2, HUB_STATION)!;
    expect(hub.key).toBe("quartz");
    expect(hub.greetings).toBe(KEEPERS[2]!.hub);
    expect(hub.greetings.first[0]).toBe("Welcome to the hub! Mind the dust. I'm the keeper here.");
    const names = nearest(2, 4).map(({ id }) => stationKeeper(ECONOMY, 2, id));
    expect(names.map((keeper) => keeper?.key)).toEqual(["slate", "garnet", "slate", "garnet"]);
    expect(names.every((keeper) => keeper?.greetings === KEEPERS[2]!.greetings)).toBe(true);
  });

  it("has no keeper in Phantom or at a place that is no station", () => {
    expect(KEEPERS[6]).toBeUndefined();
    expect(stationKeeper(ECONOMY, 6, "station:0,1")).toBeNull();
    expect(stationKeeper(ECONOMY, 1, "nowhere")).toBeNull();
    expect(stationKeeper(ECONOMY, 1, HUB_STATION)).toBeNull();
    expect(namesStation(ECONOMY, 2, HUB_STATION)).toBe(true);
    expect(namesStation(ECONOMY, 1, HUB_STATION)).toBe(false);
  });

  it("keeps every real Phantom station generic until the explicit post-aftermath fact", () => {
    for (const station of nearest(6, 3)) {
      expect(stationKeeper(ECONOMY, 6, station.id)).toBeNull();
      expect(worldStationKeeper({}, ECONOMY, 6, station.id)).toBeNull();
      expect(worldStationKeeper({ phantomComplete: false }, ECONOMY, 6, station.id)).toBeNull();
      expect(worldStationKeeper({ phantomComplete: true }, ECONOMY, 6, station.id)).toEqual({
        greetings: PHANTOM_KEEPER_GREETINGS,
        key: "archie",
      });
    }
  });

  it("accepts only real Phantom stations and leaves other galaxies' keeper assignments unchanged", () => {
    const complete = { phantomComplete: true };
    for (const id of [HUB_STATION, "flagship", "settlement:0,0", "station:01,0", "not-a-station"]) {
      expect(worldStationKeeper(complete, ECONOMY, 6, id)).toBeNull();
    }
    for (const galaxy of [1, 2, 3, 4, 5] as const) {
      const station = nearest(galaxy, 1)[0]!;
      expect(worldStationKeeper(complete, ECONOMY, galaxy, station.id)).toEqual(
        stationKeeper(ECONOMY, galaxy, station.id),
      );
    }
  });

  it("uses the approved Admiral first greeting and later cycle without advancing visits itself", () => {
    const station = nearest(6, 1)[0]!;
    const context = Object.freeze({ phantomComplete: true });
    const keeper = worldStationKeeper(context, ECONOMY, 6, station.id)!;
    expect(greetingLines(keeper.greetings, 0)).toEqual([
      "Ah. The navigator. Welcome to the Blurbs' station.",
      "I am helping mend their docks. It is slower than conquering, and better.",
      "Trade, or take a job. The Blurbs insist I say please.",
    ]);
    expect([1, 2, 3, 4].map((visits) => greetingLines(keeper.greetings, visits))).toEqual([
      ["Welcome back, Navigator."],
      ["The docks take patience. I'm learning."],
      ["Astra still flies with you, I see. Good."],
      ["Welcome back, Navigator."],
    ]);
    expect(context).toEqual({ phantomComplete: true });
    for (const line of [...keeper.greetings.first, ...keeper.greetings.later]) {
      expect(COPY.replace(/\s+/gu, " ")).toContain(line);
    }
  });

  it("shows the full greeting once, then one later line per docking in turn", () => {
    const greetings = KEEPERS[1]!.greetings;
    expect(greetingLines(greetings, 0)).toEqual(greetings.first);
    expect([1, 2, 3, 4].map((docked) => greetingLines(greetings, docked))).toEqual([
      [greetings.later[0]],
      [greetings.later[1]],
      [greetings.later[2]],
      [greetings.later[0]],
    ]);
  });

  it("carries the player copy's greeter lines", () => {
    for (const keepers of Object.values(KEEPERS)) {
      for (const line of [
        ...keepers.greetings.first,
        ...keepers.greetings.later,
        ...(keepers.hub ? [...keepers.hub.first, ...keepers.hub.later] : []),
      ]) {
        expect(COPY.replace(/\s+/gu, " ")).toContain(line);
      }
    }
    for (const line of SETTLER_GREETING) {
      expect(COPY.replace(/\s+/gu, " ")).toContain(line);
    }
  });
});

describe("a keeper's greeting at the station card", () => {
  it("enforces actual docked services before any purchase or new job mutation", () => {
    const { model } = beside();
    expect(model.stationServices).toBeNull();
    model.interact();
    const services = model.stationServices!;
    expect(services.exchange).toBe(true);
    expect(services.jobs).toBe(true);
    expect(services.shop[1]).toBe("ammo");
    expect(model.shopGroups()?.map(({ category }) => category)).toEqual(services.shop);
    const before = model.save();
    if (!services.shop.includes("equipment")) {
      expect(model.shopRows("ship")).toEqual([]);
      expect(model.buy({ kind: "track", track: "shield" })).toEqual({
        kind: "refused",
        reason: "notForSale",
      });
    }
    if (!services.shop.includes("ammo")) {
      expect(model.buy({ kind: "ammo", weapon: "rapidMissile" })).toEqual({
        kind: "refused",
        reason: "notForSale",
      });
    }
    expect(model.acceptJob("unoffered")).toBe("missing");
    expect(model.save()).toEqual(before);
    model.undock();
    expect(model.stationServices).toBeNull();
  });

  it("greets the first docking with three lines a tap apart, the last staying", () => {
    const { model, station } = beside();
    const keeper = worldStationKeeper(
      flightStationContext(model.state.flight!),
      ECONOMY,
      1,
      station.id,
    )!;
    const lines = dockAndRead(model);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Come on in.");
    expect([STATION_KEEPER_COPY.flavor[1], ...STATION_KEEPER_COPY.flavorAlternates[1]]).toContain(
      lines[1],
    );
    const shop = stationShop(1, station.id);
    expect(lines[2]).toBe(
      { equipment: "Need anything for your ship?", weapons: "Need a new weapon?" }[shop[0]],
    );
    expect(model.stationGreeting).toEqual({
      count: 3,
      displayName: model.stationGreeting!.displayName,
      index: 2,
      keeper: keeper.key,
      line: lines[2],
    });
    model.advanceGreeting();
    expect(model.stationGreeting!.line).toBe(lines[2]);
    // The docking counts as greeted once its first line shows.
    expect(model.state.progress[1].greetings[station.id]).toBe(1);
    model.undock();
    expect(model.stationGreeting).toBeNull();
  });

  it("shortens only the compact Dock tab and derives it again after Continue", () => {
    const { model, station } = beside();
    expect(model.dockGreeting()).toBeNull();
    model.interact();
    const saved = model.saveDocument();
    const full = model.stationGreeting!;
    const compact = model.dockGreeting()!;
    expect(compact.displayName).toMatch(/^(Pollen|Petal|Amber) (Goldwing|Bloom|Honeycomb)$/);
    expect(full.displayName).toBe(`${compact.displayName} of ${model.dockedStationName}`);
    expect(full.line).toBe("Come on in.");
    expect(model.dockWelcome()?.displayName).toBe(compact.displayName);
    expect(model.dockWelcome()?.line).not.toContain(model.dockedStationName);
    expect(compact).toEqual({ ...full, displayName: compact.displayName });
    expect(model.state.docked).toBe(station.id);
    expect(model.saveDocument()).toEqual(saved);

    const loaded = relaunch(CONTENT, model.save());
    const afterContinue = loaded.saveDocument();
    expect(loaded.dockGreeting()).toEqual(compact);
    expect(loaded.stationGreeting).toEqual(full);
    expect(loaded.state.docked).toBe(station.id);
    expect(afterContinue.progress[1].greetings).toEqual(saved.progress[1].greetings);
    expect(loaded.saveDocument()).toEqual(afterContinue);
  });

  it("restores the actual keeper and greeting on a docked reload without counting another visit", () => {
    const { model, station } = beside();
    const keeper = worldStationKeeper(
      flightStationContext(model.state.flight!),
      ECONOMY,
      1,
      station.id,
    )!;
    model.interact();
    const first = model.stationGreeting!.line;
    const displayName = model.stationGreeting!.displayName;
    model.advanceGreeting();
    const second = model.stationGreeting!.line;
    const visits = structuredClone(model.state.progress[1].greetings);
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.stationGreeting).toEqual({
      count: 3,
      displayName,
      index: 0,
      keeper: keeper.key,
      line: first,
    });
    expect(loaded.state.progress[1].greetings).toEqual(visits);
    loaded.advanceGreeting();
    expect(loaded.stationGreeting?.line).toBe(second);
    loaded.undock();
    loaded.interact();
    const returning = loaded.stationGreeting!.line;
    const later = relaunch(CONTENT, loaded.save());
    expect(later.stationGreeting).toEqual({
      count: 2,
      displayName,
      index: 0,
      keeper: keeper.key,
      line: returning,
    });
    expect(later.state.progress[1].greetings[station.id]).toBe(2);
  });

  it("uses only authoritative local story, funded-project and last-job facts", () => {
    const { model } = beside();
    const local = model.state.progress[1];
    const copy = STATION_KEEPER_COPY;
    model.state.achievements.jobs = 9;
    Object.assign(model.state.progress[3], {
      donated: { nurseryBeacon: 999 },
      holodisk: true,
      lastCompletedStationJob: "search",
      questComplete: true,
    });
    Object.assign(local, { donated: { greenhouseRing: 299 }, questComplete: true, resolved: true });
    model.state.seenConversations.push(projectsWelcomeKey(1));
    const neutral = dockAndRead(model);
    expect([copy.flavor[1], ...copy.flavorAlternates[1]]).toContain(neutral[1]);
    model.undock();
    local.holodisk = true;
    const story = dockAndRead(model);
    expect(copy.story[1]).toContain(story[1]);
    model.undock();
    local.donated.greenhouseRing = 300;
    local.lastCompletedStationJob = "delivery";
    const eligible = new Set([
      ...copy.story[1],
      ...copy.funded.greenhouseRing,
      ...copy.job.delivery,
    ]);
    const chosen = Array.from({ length: 6 }, () => {
      const lines = dockAndRead(model);
      model.undock();
      return lines[1]!;
    });
    expect(new Set(chosen).size).toBeGreaterThanOrEqual(3);
    expect(chosen.every((line, index) => eligible.has(line) && line !== chosen[index - 1])).toBe(
      true,
    );
    expect(chosen.some((line) => (copy.job.delivery as readonly string[]).includes(line))).toBe(
      true,
    );
    expect(
      chosen.some((line) => (copy.funded.greenhouseRing as readonly string[]).includes(line)),
    ).toBe(true);
    const savedModel = beside().model;
    savedModel.state.progress[1].lastCompletedStationJob = "delivery";
    const saved = savedModel.saveDocument();
    const restored = restoreSave({
      ...saved,
      progress: {
        ...saved.progress,
        3: { ...saved.progress[3], lastCompletedStationJob: "hunt" },
      },
    });
    expect(restored?.progress[1].lastCompletedStationJob).toBe("delivery");
    expect(restored?.progress[3].lastCompletedStationJob).toBe("search");
    const malformed = savedModel.saveDocument();
    const invalid = { ...malformed.progress[1], lastCompletedStationJob: "activity" };
    expect(
      restoreSave({ ...malformed, progress: { ...malformed.progress, 1: invalid } }),
    ).toBeNull();
  });

  it("invites Ada only to boards the current station offers", () => {
    const { model, station } = beside();
    const copy = STATION_KEEPER_COPY;
    const lines = (services: Parameters<typeof resolveStationGreeting>[4]["services"]) =>
      Array.from(
        { length: 8 },
        (_, index) =>
          resolveStationGreeting(model.state, 1, station.id, index + 1, { services })!.lines[1]!,
      );
    const ordinary = new Set<string>([copy.flavor[1], ...copy.flavorAlternates[1]]);
    const jobs = new Set<string>(copy.board.jobs);
    const projects = new Set<string>(copy.board.projects);
    expect(lines(null).every((line) => ordinary.has(line))).toBe(true);
    const jobsOnly = lines({ jobs: true, projects: false });
    expect(jobsOnly.some((line) => jobs.has(line))).toBe(true);
    expect(jobsOnly.some((line) => projects.has(line))).toBe(false);
    expect(lines({ jobs: true, projects: true }).some((line) => projects.has(line))).toBe(true);
  });

  it.each([1, 2, 5] as const)(
    "exposes galaxy %i's actual station keeper key to the view",
    (galaxy) => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      model.state.unlocked = [...new Set([1, galaxy] as const)];
      model.startGalaxy(galaxy);
      const flight = model.state.flight!;
      const personalNames = new Set<string>();
      const keys = KEEPERS[galaxy]!.keepers;
      const expected = galaxy === 2 ? [keys[1], keys[2], keys[1]] : keys;
      const shown = [];
      for (const station of nearest(galaxy, 3, flight)) {
        model.undock();
        model.state.dialogue = null;
        flight.objects = [];
        ensureStation(CONTENT, station.id, flight);
        model.state.progress[galaxy].stations.push(station.id);
        flight.player = { x: station.x, y: station.y };
        flight.dangerFor = 0;
        const arrivalDue = galaxy === 5 && !model.state.progress[5].introduced;
        model.interact();
        if (arrivalDue) {
          expect(model.state.docked).toBe(station.id);
          expect(model.state.dialogue).toBeNull();
          const arrival = model.stationTalk?.panel;
          expect(arrival?.context).toBe("andromeda:arrival");
          expect(arrival?.choices.map(({ id }) => id)).toEqual(["continue"]);
          model.chooseStationTalk(arrival!, "continue");
          expect(model.state.progress[5].introduced).toBe(true);
        }
        expect(model.state.docked).toBe(station.id);
        const keeper = worldStationKeeper(
          flightStationContext(flight),
          ECONOMY,
          galaxy,
          station.id,
        );
        expect(keeper).not.toBeNull();
        expect(model.stationGreeting?.keeper).toBe(keeper!.key);
        shown.push(model.stationGreeting!.keeper);
        personalNames.add(model.stationGreeting!.displayName.split(" of ")[0]!);
      }
      expect(shown).toEqual(expected);
      expect(personalNames.size).toBeGreaterThan(1);
    },
  );

  it("cycles the three return salutations and varies the accompanying local line", () => {
    const { model, station } = beside();
    dockAndRead(model);
    const later: string[][] = [];
    for (let docking = 0; docking < 4; docking++) {
      model.undock();
      later.push(dockAndRead(model));
    }
    expect(later.map(([salutation]) => salutation)).toEqual([
      "Good to see you again.",
      "Back to trade?",
      "How was the flight in?",
      "Good to see you again.",
    ]);
    expect(
      later.every((lines, index) => lines.length === 2 && lines[1] !== later[index - 1]?.[1]),
    ).toBe(true);
    expect(model.state.progress[1].greetings[station.id]).toBe(5);
  });

  it("saves the greetings per station across a relaunch, and Restart clears them", () => {
    const { model, station } = beside();
    dockAndRead(model);
    model.undock();
    const reloaded = relaunch(CONTENT, model.save());
    expect(reloaded.state.progress[1].greetings).toEqual({ [station.id]: 1 });
    reloaded.state.flight!.player = { x: station.x, y: station.y };
    reloaded.state.dialogue = null;
    expect(dockAndRead(reloaded)[0]).toBe("Good to see you again.");
    reloaded.undock();
    reloaded.backToTitle();
    reloaded.restart();
    expect(reloaded.state.progress[1].greetings).toEqual({});
  });

  it("rejects a save whose greetings name no station or count none", () => {
    const { model, station } = beside();
    dockAndRead(model);
    const saved = JSON.parse(model.save()) as { progress: Record<string, { greetings: unknown }> };
    expect(restoreSave(JSON.stringify(saved))).not.toBeNull();
    saved.progress["1"]!.greetings = { nowhere: 1 };
    expect(restoreSave(JSON.stringify(saved))).toBeNull();
    saved.progress["1"]!.greetings = { [station.id]: 0 };
    expect(restoreSave(JSON.stringify(saved))).toBeNull();
    // Saves reset before version 1: one from before greetings has no migration.
    delete saved.progress["1"]!.greetings;
    expect(restoreSave(JSON.stringify(saved))).toBeNull();
  });
});
