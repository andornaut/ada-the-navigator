import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { KEEPERS, PHANTOM_KEEPER_GREETINGS, SETTLER_GREETING } from "../data/keepers.ts";
import { NEEDLE } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { galaxyProjects, projectsWelcomeKey } from "../data/projects.ts";
import { STATION_KEEPER_COPY, STATION_WELCOMES, type StationStage } from "../data/stationCopy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  keeperLayout,
  recordStationGreeting,
  resolveStationGreeting,
  stationStage,
} from "./game/stationGreeting.ts";
import { greetingLines, stationKeeper, stationRank, worldStationKeeper } from "./keepers.ts";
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

/** A flight beside its galaxy's nearest station, discovered, nothing else in reach. */
function beside(galaxy: GalaxyNumber = 1) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [...new Set([1, galaxy] as const)];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  const [station] = nearest(galaxy, 1, flight);
  flight.objects = [];
  ensureStation(CONTENT, station!.id, flight);
  model.state.progress[galaxy].stations.push(station!.id);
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

/** Docks at a station, undocking first, and returns the joined welcome. */
function dockAt(model: GameModel, { id, x, y }: { id: string; x: number; y: number }): string {
  model.undock();
  const flight = model.state.flight!;
  flight.objects = [];
  ensureStation(CONTENT, id, flight);
  const { stations } = model.state.progress[flight.galaxy];
  if (!stations.includes(id)) {
    stations.push(id);
  }
  flight.player = { x, y };
  flight.dangerFor = 0;
  model.state.dialogue = null;
  model.interact();
  expect(model.state.docked).toBe(id);
  return model.dockWelcome()!.line;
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
    expect(hub.greetings!).toBe(KEEPERS[2]!.hub);
    expect(hub.greetings!.first[0]).toBe("Welcome to the hub! Mind the dust. I'm the keeper here.");
    const names = nearest(2, 4).map(({ id }) => stationKeeper(ECONOMY, 2, id));
    expect(names.map((keeper) => keeper?.key)).toEqual(["slate", "garnet", "slate", "garnet"]);
    expect(names.every((keeper) => keeper?.greetings === KEEPERS[2]!.greetings)).toBe(true);
  });

  it("has no keeper at a place that is no station", () => {
    expect(stationKeeper(ECONOMY, 1, "nowhere")).toBeNull();
    expect(stationKeeper(ECONOMY, 1, HUB_STATION)).toBeNull();
    expect(namesStation(ECONOMY, 2, HUB_STATION)).toBe(true);
    expect(namesStation(ECONOMY, 1, HUB_STATION)).toBe(false);
  });

  it("keeps every Phantom station with a Blurb until the explicit post-aftermath fact", () => {
    const blurb = { key: "blurb-settler" };
    for (const station of nearest(6, 3)) {
      expect(stationKeeper(ECONOMY, 6, station.id)).toEqual(blurb);
      expect(worldStationKeeper({}, ECONOMY, 6, station.id)).toEqual(blurb);
      expect(worldStationKeeper({ phantomComplete: false }, ECONOMY, 6, station.id)).toEqual(blurb);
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
      expect(stationKeeper(ECONOMY, 6, id)).toBeNull();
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
    const greetings = worldStationKeeper(context, ECONOMY, 6, station.id)!.greetings!;
    expect(greetingLines(greetings, 0)).toEqual([
      "Ah. The navigator. Welcome to the Blurbs' station.",
      "I'm helping fix their docks. Slower than conquering. I prefer it.",
      "Trade, or take a job. The Blurbs insist I say please.",
    ]);
    expect([1, 2, 3, 4, 5].map((visits) => greetingLines(greetings, visits))).toEqual([
      ["Welcome back, Navigator."],
      ["I'm learning to take my time with these docks."],
      ["Astra still flies with you, I see. Good."],
      ["I built those drones to obey. Now they obey no one. I'm sorry, Navigator."],
      ["Welcome back, Navigator."],
    ]);
    expect(context).toEqual({ phantomComplete: true });
    for (const line of [...greetings.first, ...greetings.later]) {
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
    expect(services.shop).toEqual(["gear", "ammo"]);
    expect(model.shopGroups()?.map(({ category }) => category)).toEqual(services.shop);
    const before = model.save();
    // Sunflower never sells the Phaser or its ammunition.
    for (const kind of ["weapon", "ammo"] as const) {
      expect(model.buy({ kind, weapon: "phaser" })).toEqual({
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
    expect(lines.slice(0, 2)).toEqual(STATION_WELCOMES[1].arrival!.first);
    expect(lines[2]).toBe("Need anything for your ship?");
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
    expect(full.line).toBe("Come on in! We hum while we work.");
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
      count: later.stationGreeting!.count,
      displayName,
      index: 0,
      keeper: keeper.key,
      line: returning,
    });
    expect(later.state.progress[1].greetings[station.id]).toBe(2);
  });

  it("uses only authoritative local funded-project and last-job facts", () => {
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
    Object.assign(local, {
      donated: { greenhouseRing: 1 },
      holodisk: true,
      questComplete: true,
      resolved: true,
    });
    model.state.seenConversations.push(projectsWelcomeKey(1));
    expect(dockAndRead(model).slice(0, 2)).toEqual(STATION_WELCOMES[1].done!.first);
    model.undock();
    local.donated.greenhouseRing = galaxyProjects(1)[0]!.cost;
    local.lastCompletedStationJob = "delivery";
    const eligible = new Set<string>([...copy.funded.greenhouseRing, ...copy.job.delivery]);
    // Every third docking invites Ada to the project board instead.
    const invited = /project board|funding|Help with|saving for/u;
    const chosen = Array.from({ length: 9 }, () => {
      const lines = dockAndRead(model);
      model.undock();
      return lines[1]!;
    }).filter((line) => !invited.test(line));
    expect(chosen).toHaveLength(6);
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
    const lines = (services: Parameters<typeof resolveStationGreeting>[3]["services"]) =>
      Array.from({ length: 8 }, (_, index) => {
        model.state.progress[1].greetings[station.id] = index + 1;
        model.state.progress[1].stageGreetings = {
          stage: "arrival",
          visits: { [station.id]: index + 1 },
        };
        return resolveStationGreeting(model.state, 1, station.id, { services })!.lines[1];
      });
    const jobs = new Set<string | undefined>(copy.board.jobs);
    expect(lines(null).every((line) => line === undefined)).toBe(true);
    expect(lines({ jobs: true, projects: false }).some((line) => jobs.has(line))).toBe(true);
  });

  it("invites Ada to the project board every third docking in the galaxy, after chart news", () => {
    const { model, station } = beside();
    const { state } = model;
    const progress = state.progress[1];
    Object.assign(progress, { holodisk: true, questComplete: true, resolved: true });
    const services = { jobs: true, projects: true } as const;
    const board = new Set<string>(STATION_KEEPER_COPY.board.jobs);
    const at = (docking: number, news: readonly string[] = []) => {
      progress.greetings = { other: 1, [station.id]: docking - 2 };
      progress.stageGreetings = { stage: "done", visits: { [station.id]: docking - 2 } };
      return resolveStationGreeting(state, 1, station.id, { news, services })!.lines.slice(1);
    };
    expect(at(3).every((line) => board.has(line))).toBe(true);
    state.seenConversations.push(projectsWelcomeKey(1));
    const [first, second, third] = galaxyProjects(1);
    const cheapest = [first!, second!, third!].toSorted((a, b) => a.cost - b.cost)[0]!;
    state.economy.stardust = 0;
    const named = (name: string) => [
      `We're still saving for the ${name.toLowerCase()}. Want to help?`,
      "Check the project board to see what we're building.",
      `Help with the ${name.toLowerCase()}, and you'll make a friend.`,
      "If you're staying a while, come see what we're funding.",
    ];
    expect([3, 6, 9, 12].flatMap((docking) => at(docking))).toEqual(named(cheapest.name));
    expect([at(4), at(5)].flat().every((line) => board.has(line))).toBe(true);
    state.economy.stardust = 10_000;
    expect(at(15)).toEqual([named(first!.name)[0]]);
    expect(at(15, ["Sold."])).toEqual(["Sold.", named(first!.name)[0]]);
    for (const { cost, id } of galaxyProjects(1)) {
      progress.donated[id] = cost;
    }
    expect(at(15)).not.toContain(named(first!.name)[0]);
  });

  it("keeps a project invitation across Continue after Ada's Stardust changes", () => {
    const { model, station } = beside();
    const progress = model.state.progress[1];
    Object.assign(progress, { holodisk: true, questComplete: true, resolved: true });
    model.state.seenConversations.push(projectsWelcomeKey(1));
    progress.greetings = { [station.id]: 2 };
    model.state.economy.stardust = 10_000;
    model.interact();
    const welcome = model.dockWelcome()!.line;
    expect(welcome).toContain("We're still saving for the");
    const saved = model.saveDocument();
    saved.economy.stardust = 0;
    const loaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, JSON.stringify(saved));
    loaded.continueGame();
    expect(loaded.dockWelcome()?.line).toBe(welcome);
  });

  it("welcomes Ada at every station of every galaxy, before and after its story", () => {
    const state = { ...beside().model.state, flight: null };
    for (const galaxy of GALAXY_NUMBERS) {
      const progress = state.progress[galaxy];
      const layout = keeperLayout(state, galaxy);
      const sites = worldStationsNear(layout, ECONOMY, galaxy, 100_000, { x: 0, y: 0 });
      const ids = sites.map(({ id }) => id);
      expect(ids.length).toBeGreaterThan(3);
      for (const complete of [false, true]) {
        Object.assign(progress, { holodisk: complete, questComplete: complete });
        if (galaxy === 6 && complete) {
          progress.phantom = { ...progress.phantom!, aftermathComplete: true };
        }
        for (const id of [...ids, ...(galaxy === 2 ? [HUB_STATION] : [])]) {
          for (const docked of [0, 1, 2, 3]) {
            progress.greetings[id] = docked;
            const visit = resolveStationGreeting(state, galaxy, id, {
              services: { jobs: true, projects: complete },
            })!;
            expect(visit.displayName, `${galaxy} ${id}`).not.toBe("");
            expect(visit.lines.length).toBeGreaterThan(0);
            expect(visit.lines.every((line) => line.trim() !== "")).toBe(true);
          }
        }
      }
    }
  });

  describe("welcomes by quest stage", () => {
    const flat = COPY.slice(COPY.indexOf("### Ordinary station welcome"))
      .split("\n")
      .filter((line) => line.startsWith("|"))
      .map((line) =>
        line
          .split("|")
          .slice(1, -1)
          .map((cell) => cell.trim()),
      );
    const names = { 1: "Sunflower", 2: "Cartwheel", 3: "Whirlpool", 4: "Needle", 5: "Andromeda" };
    const galaxies = [1, 2, 3, 4, 5] as const;
    const stages = ["arrival", "partway", "boss", "done"] as const;

    /** Puts a galaxy's quest at a stage, by the facts play leaves. */
    function reach(model: GameModel, galaxy: (typeof galaxies)[number], stage: StationStage) {
      const progress = model.state.progress[galaxy];
      const step = { arrival: 0, boss: 2, done: 3, partway: 1 }[stage as "arrival"];
      if (step === 3) {
        Object.assign(progress, { holodisk: true, questComplete: true });
      } else if (galaxy === 4) {
        const needle = { ...progress.needle!, briefed: step > 0 };
        progress.needle = { ...needle, eyeLit: step === 2 ? NEEDLE.eyeGates : 0 };
      } else if (galaxy === 3) {
        progress.stage = [1, 2, 5][step]!;
        if (step === 2) {
          progress.sounder = { phase: "hidden" };
        }
      } else {
        progress.stage = { 1: [0, 1, 3], 2: [1, 2, 3], 5: [3, 4, 4] }[galaxy][step]!;
        if (galaxy === 5 && step) {
          progress.andromeda = { ...progress.andromeda!, lostShipsHelped: step === 2 ? 1 : 0 };
          progress.requiredSites = { ...progress.requiredSites, secondLostShip: { x: 0, y: 9000 } };
        }
      }
    }

    it("carries player-copy.md's lines for every stage", () => {
      for (const galaxy of galaxies) {
        for (const stage of stages) {
          const title = `${stage[0]!.toUpperCase()}${stage.slice(1)}`;
          const rows = flat.filter((row) => row[0] === names[galaxy] && row[1] === title);
          const copy = STATION_WELCOMES[galaxy][stage]!;
          expect(rows.filter((row) => row.length === 4 || row.length === 5)).toEqual([
            [names[galaxy], title, ...copy.first],
            [names[galaxy], title, ...copy.later],
          ]);
        }
      }
    });

    it.each(galaxies)("greets each stage of galaxy %i once in full, then in turn", (galaxy) => {
      for (const stage of stages) {
        const { model, station } = beside(galaxy);
        reach(model, galaxy, stage);
        const { first, later } = STATION_WELCOMES[galaxy][stage]!;
        expect(stationStage(galaxy, model.state.progress[galaxy])).toBe(stage);
        const visit = () => {
          const { lines } = resolveStationGreeting(model.state, galaxy, station.id, {
            services: null,
          })!;
          recordStationGreeting(model.state, galaxy, station.id, "blurb-settler");
          return lines;
        };
        expect([visit(), visit(), visit(), visit(), visit()]).toEqual([
          [...first, "Need anything for your ship?"],
          [later[0]],
          [later[1]],
          [later[2]],
          [later[0]],
        ]);
      }
    });

    it("returns to Partway between the boss and the holodisk", () => {
      const { model } = beside(3);
      reach(model, 3, "boss");
      model.state.progress[3].sounder = { outcome: "defeated", phase: "resolved" };
      expect(stationStage(3, model.state.progress[3])).toBe("partway");
    });

    it("keeps the hub's own lines through every stage", () => {
      const { model } = beside(2);
      const hub = KEEPERS[2]!.hub!;
      for (const stage of stages) {
        reach(model, 2, stage);
        const { lines } = resolveStationGreeting(model.state, 2, HUB_STATION, { services: null })!;
        expect(lines).toEqual(hub.first);
      }
    });
  });

  describe("Blurb keepers during Phantom's blockades", () => {
    const specialty = "Need anything for your ship?";
    const welcomes = [
      {
        broken: 0,
        first:
          "Oh! You're not one of the Admiral's drones. Come in, quick. " +
          "You came to help? Others have tried. But I'm glad you're here.",
        later: [
          "You came back. I wasn't sure you would.",
          "Keep your voice down. Archie's drones pass by here.",
          "We don't get many visitors since the Admiral came.",
        ],
      },
      {
        broken: 1,
        first: "Is it true? You broke a blockade? I didn't think anyone could. Please be careful.",
        later: [
          "The Admiral won't like this. But we do.",
          "People are starting to talk about going home.",
          "Maybe you really can do it.",
        ],
      },
      {
        broken: 3,
        first:
          "All three blockades are gone! I was wrong to doubt you. " +
          "But Archie's still out there. Be careful.",
        later: [
          "Everyone's hoping you can stop him.",
          "He's never lost before. But he's never met you.",
          "Come back safe, all right?",
        ],
      },
    ];

    function breakBlockades(model: GameModel, count: number): void {
      model.state.progress[6].phantom = {
        broken: PHANTOM_DESTINATIONS.slice(0, count),
        flagshipKnown: false,
        freed: [],
      };
    }

    it("introduces each stage per station and cycles later lines without resetting at two", () => {
      const { model, station } = beside(6);
      const other = nearest(6, 2, model.state.flight!)[1]!;
      for (const { broken, first, later } of welcomes) {
        breakBlockades(model, broken);
        expect(dockAt(model, station)).toBe(`${first} ${specialty}`);
        expect(dockAt(model, station)).toBe(later[0]);
        expect(dockAt(model, other)).toBe(`${first} ${specialty}`);
        if (broken === 1) {
          breakBlockades(model, 2);
        }
        expect(dockAt(model, station)).toBe(later[1]);
        expect(dockAt(model, other)).toBe(later[0]);
        expect(dockAt(model, station)).toBe(later[2]);
        expect(dockAt(model, station)).toBe(later[0]);
      }
    });

    it.each(welcomes)(
      "uses the saved blockade count $broken without inferring stage visits",
      ({ broken, first }) => {
        const { model, station } = beside(6);
        breakBlockades(model, broken);
        const older = structuredClone(model.saveDocument());
        older.progress[6].greetings[station.id] = 5;
        const loaded = relaunch(CONTENT, JSON.stringify(older));
        expect(dockAt(loaded, station)).toBe(`${first} ${specialty}`);
        expect(loaded.saveDocument().progress[6].greetings[station.id]).toBe(6);
      },
    );

    it("keeps the named Blurb and selected welcome through service reads and Continue", () => {
      const { model, station } = beside(6);
      breakBlockades(model, 2);
      expect(dockAt(model, station)).toBe(`${welcomes[1]!.first} ${specialty}`);
      const greeting = model.stationGreeting!;
      const welcome = model.dockWelcome()!;
      expect(greeting).toMatchObject({ count: 3, keeper: "blurb-settler" });
      expect(welcome.displayName).toMatch(/^(Dew|Puddle|Wisp) (Ripple|Drift|Glow)$/);
      expect(greeting.displayName).toBe(`${welcome.displayName} of ${model.dockedStationName}`);
      model.jobBoard();
      model.shopGroups();
      expect(model.dockWelcome()).toEqual(welcome);

      const continued = relaunch(CONTENT, model.save());
      expect(continued.dockWelcome()).toEqual(welcome);
      expect(dockAt(continued, station)).toBe(welcomes[1]!.later[0]);
      expect(dockAt(relaunch(CONTENT, continued.save()), station)).toBe(welcomes[1]!.later[1]);

      const older = structuredClone(model.saveDocument());
      delete older.flight!.stationWelcome;
      delete older.progress[6].stageGreetings;
      expect(relaunch(CONTENT, older).dockWelcome()).toEqual(welcome);

      // Keep even an older welcome already shown at docking, including any saved news.
      older.flight!.stationWelcome = { lines: ["Come on in."], station: station.id };
      const legacy = relaunch(CONTENT, older);
      expect(legacy.dockWelcome()!.line).toBe("Come on in.");
      expect(dockAt(legacy, station)).toBe(welcome.line);
    });

    it("adds local job recognition after a later line, never at a first docking", () => {
      const { model, station } = beside(6);
      model.state.progress[6].lastCompletedStationJob = "rescue";
      expect(dockAt(model, station)).toBe(`${welcomes[0]!.first} ${specialty}`);
      dockAt(model, station);
      const lines = model.state.flight!.stationWelcome!.lines;
      expect(lines).toEqual([welcomes[0]!.later[0], expect.any(String)]);
      expect(STATION_KEEPER_COPY.job.rescue).toContain(lines[1]);
    });

    it("keeps the stage visits of an earlier save, which held a blockade count", () => {
      const { model, station } = beside(6);
      for (const [minimumBroken, stage] of [
        [0, "none"],
        [1, "some"],
        [3, "all"],
      ] as const) {
        const older = JSON.parse(model.save()) as {
          progress: Record<number, Record<string, unknown>>;
        };
        older.progress[6]!.stageGreetings = { minimumBroken, visits: { [station.id]: 2 } };
        expect(restoreSave(older)?.progress[6].stageGreetings).toEqual({
          stage,
          visits: { [station.id]: 2 },
        });
      }
    });
  });

  describe("Admiral Archie after the aftermath", () => {
    const { first, later } = PHANTOM_KEEPER_GREETINGS;
    const introduction = first.join(" ");
    /** Phantom's aftermath done, beside its nearest station, and its next nearest. */
    function afterAftermath() {
      const { model, station } = beside(6);
      const progress = model.state.progress[6];
      const complete = (): void => {
        Object.assign(progress, { holodisk: true, questComplete: true });
        progress.phantom = {
          aftermathComplete: true,
          broken: [...PHANTOM_DESTINATIONS],
          flagshipKnown: true,
          freed: [...PHANTOM_DESTINATIONS],
        };
      };
      const other = nearest(6, 2, model.state.flight!)[1]!;
      return { complete, model, other, station };
    }
    it("introduces him by name at an unvisited station, then says his later lines in turn", () => {
      const { complete, model, other, station } = afterAftermath();
      complete();
      expect(dockAt(model, station)).toBe(introduction);
      expect(model.stationGreeting).toMatchObject({
        displayName: "Admiral Archie",
        keeper: "archie",
      });
      expect(model.dockWelcome()!.displayName).toBe("Admiral Archie");
      expect([other, other, station, other, station].map((site) => dockAt(model, site))).toEqual([
        ...later,
        later[0],
      ]);
    });

    it("introduces him at a station Ada docked at before the aftermath", () => {
      const { complete, model, station } = afterAftermath();
      model.state.progress[6].phantom = {
        broken: [...PHANTOM_DESTINATIONS],
        flagshipKnown: true,
        freed: [...PHANTOM_DESTINATIONS],
      };
      expect(dockAt(model, station)).toBe(
        "All three blockades are gone! I was wrong to doubt you. " +
          "But Archie's still out there. Be careful. Need anything for your ship?",
      );
      expect(model.state.progress[6].archieGreetings).toBeUndefined();
      complete();
      expect(dockAt(model, station)).toBe(introduction);
      expect(dockAt(model, station)).toBe(later[0]);
    });

    it("keeps the introduction through Continue, before and during it", () => {
      const { complete, model, other, station } = afterAftermath();
      complete();
      const before = relaunch(CONTENT, model.save());
      expect(dockAt(before, station)).toBe(introduction);
      before.advanceGreeting();
      const during = relaunch(CONTENT, before.save());
      expect(during.state.docked).toBe(station.id);
      expect(during.stationGreeting).toMatchObject({ count: 3, index: 0, line: first[0] });
      expect(during.dockWelcome()!.line).toBe(introduction);
      expect(during.state.progress[6].archieGreetings).toBe(1);
      expect(dockAt(relaunch(CONTENT, during.save()), other)).toBe(later[0]);

      const fallback = structuredClone(during.saveDocument());
      delete fallback.flight!.stationWelcome;
      expect(relaunch(CONTENT, fallback).dockWelcome()!.line).toBe(later[0]);
    });

    it("introduces him once in an older save past the aftermath, which keeps its progress", () => {
      const { complete, model, station } = afterAftermath();
      complete();
      dockAt(model, station);
      dockAt(model, station);
      model.undock();
      const older = model.saveDocument();
      delete older.progress[6].archieGreetings;
      const loaded = relaunch(CONTENT, JSON.stringify(older));
      expect(loaded.state.progress).toEqual(older.progress);
      expect(dockAt(loaded, station)).toBe(introduction);
      expect(dockAt(loaded, station)).toBe(later[0]);
    });

    it("puts any news after his first line", () => {
      const { complete, model, station } = afterAftermath();
      complete();
      const lines = () =>
        resolveStationGreeting(model.state, 6, station.id, { news: ["News."], services: null })!
          .lines;
      expect(lines()).toEqual([first[0], "News.", first[1]]);
      model.state.progress[6].archieGreetings = 2;
      expect(lines()).toEqual([later[1], "News."]);
    });

    it("counts his greetings in Phantom alone", () => {
      const { model } = beside();
      dockAndRead(model);
      const save = model.saveDocument();
      expect(save.progress[1].archieGreetings).toBeUndefined();
      const withCount = (galaxy: GalaxyNumber, archieGreetings: unknown) =>
        restoreSave({
          ...save,
          progress: { ...save.progress, [galaxy]: { ...save.progress[galaxy], archieGreetings } },
        });
      expect(withCount(6, 1)).not.toBeNull();
      for (const [galaxy, count] of [
        [1, 1],
        [6, 0],
        [6, 1.5],
        [6, "1"],
      ] as const) {
        expect(withCount(galaxy, count)).toBeNull();
      }
    });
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

  it("cycles the three later lines, each alone or with one local line", () => {
    const { model, station } = beside();
    dockAndRead(model);
    const later: string[][] = [];
    for (let docking = 0; docking < 4; docking++) {
      model.undock();
      later.push(dockAndRead(model));
    }
    expect(later.map(([salutation]) => salutation)).toEqual([
      ...STATION_WELCOMES[1].arrival!.later,
      STATION_WELCOMES[1].arrival!.later[0],
    ]);
    expect(later.every(({ length }) => length <= 2)).toBe(true);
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
    expect(dockAndRead(reloaded)[0]).toBe(STATION_WELCOMES[1].arrival!.later[0]);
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
