import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING, SPEAKERS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { ROUTE } from "../data/galaxies.ts";
import { galaxyProjects, PROJECT_THANKS, PROJECTS } from "../data/projects.ts";
import { galaxyCard } from "../data/storybook.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { markdownTable } from "../testing/markdownTable.ts";
import { ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import {
  donate,
  donationRequest,
  projectAllies,
  type ProjectProgress,
  projectsOffered,
  projectViews,
  revealWorldChange,
  worldChanges,
} from "./projects.ts";
import {
  flightStationContext,
  HUB_STATION,
  stationsNear,
  worldStationsNear,
} from "./stations/index.ts";
import { hubBay, hubWorn } from "./storyShips.ts";

// Gameplay's economy doc, with its line wrapping undone.
const ECONOMY_DOC = readFileSync(new URL("../../gameplay/economy.md", import.meta.url), "utf8");

const sunflower = PROJECTS[1]!;
const project = (id: string) =>
  Object.values(PROJECTS)
    .flat()
    .find((entry) => entry.id === id)!;
const cost = (id: string) => project(id).cost;
const progress = (open = false, donated: Record<string, number> = {}): ProjectProgress => ({
  donated,
  resolved: !open,
  revealed: [],
});

describe("community projects", () => {
  it("are Gameplay's per-project table: name, galaxy, price, speaker and thank-you line", () => {
    const galaxies = {
      1: "Sunflower",
      2: "Cartwheel",
      3: "Whirlpool",
      4: "Needle",
      5: "Andromeda",
    } as const;
    for (const [galaxy, projects] of Object.entries(PROJECTS)) {
      for (const { cost, name, speaker, thanks } of projects) {
        const row = ECONOMY_DOC.split("\n").find((line) => line.startsWith(`| ${name} `));
        expect(row, name).toBeDefined();
        const cells = row!.split("|").map((cell) => cell.trim());
        expect(cells.slice(1, 6), name).toEqual([
          name,
          galaxies[Number(galaxy) as keyof typeof galaxies],
          String(cost),
          speaker === "settler" ? "Settler" : SPEAKERS[speaker].name,
          `"${thanks}"`,
        ]);
      }
    }
    const totals = markdownTable(ECONOMY_DOC, "Galaxy", "Projects", "Total Stardust");
    expect(
      ROUTE.map((galaxy) => [
        galaxyCard(galaxy).name,
        galaxyProjects(galaxy).length,
        galaxyProjects(galaxy).reduce((sum, project) => sum + project.cost, 0),
      ]),
    ).toEqual(
      totals.rows.map(([name, count, total]) => [
        name,
        Number(count),
        Number(total!.replace(",", "")),
      ]),
    );
  });

  it("uses the approved chapter speakers and Art's existing station and channel anchor semantics", () => {
    expect(SPEAKERS.settler.name).toBe("Wick");
    expect(PROJECTS[4]!.map(({ id, site, speaker }) => ({ id, site, speaker }))).toEqual([
      { id: "channelLights", site: "needlePractice", speaker: "elderLoom" },
      { id: "loomHall", site: "station", speaker: "avi" },
      { id: "practiceBerth", site: "needlePractice", speaker: "elderLoom" },
    ]);
    expect(PROJECTS[5]!.map(({ id, site, speaker }) => ({ id, site, speaker }))).toEqual([
      { id: "courierSchool", site: "station", speaker: "pip" },
      { id: "spareBeacon", site: "darkBeacon", speaker: "settler" },
      { id: "routeExchange", site: "pip", speaker: "pip" },
    ]);
  });

  it.each([3, 4, 5] as const)(
    "funds galaxy %i projects in full and grants each ally exactly once",
    (galaxy) => {
      const projects = PROJECTS[galaxy]!;
      const state = progress();
      expect(projects).toHaveLength(3);
      for (const project of projects) {
        expect(donate(projects, state, project.cost - 1, project.id)).toEqual({
          kind: "refused",
        });
        expect(projectAllies(projects, state).some(({ project: id }) => id === project.id)).toBe(
          false,
        );
        expect(donate(projects, state, 1000, project.id)).toEqual({
          amount: project.cost,
          funded: true,
          kind: "paid",
        });
        expect(donate(projects, state, 1000, project.id)).toEqual({ kind: "refused" });
        expect(worldChanges(projects, state)).toContainEqual({
          project: project.id,
          revealed: false,
          site: project.site,
        });
        expect(revealWorldChange(projects, state, project.id)).toBe(true);
        expect(revealWorldChange(projects, state, project.id)).toBe(false);
      }
      expect(projectAllies(projects, state)).toEqual(
        projects.map(({ ally, id }) => ({ ally, project: id })),
      );
    },
  );

  it("are offered once the galaxy's chapter is complete", () => {
    expect(projectsOffered(progress(true))).toBe(false);
    expect(projectsOffered(progress(false))).toBe(true);
  });

  it.each([0, cost("greenhouseRing") - 1, cost("greenhouseRing"), 1000])(
    "quotes and funds atomically at a balance of %i",
    (balance) => {
      const state = progress();
      const id = "greenhouseRing";
      const amount = cost(id);
      if (balance < amount) {
        expect(donationRequest(sunflower, state, balance, id)).toEqual({ kind: "refused" });
        expect(donate(sunflower, state, balance, id)).toEqual({ kind: "refused" });
        expect(state.donated).toEqual({});
      } else {
        expect(donationRequest(sunflower, state, balance, id)).toEqual({
          amount,
          kind: "confirm",
          left: balance - amount,
        });
        expect(donate(sunflower, state, balance, id)).toEqual({
          amount,
          funded: true,
          kind: "paid",
        });
        expect(state.donated).toEqual({ [id]: amount });
      }
    },
  );

  it("refuse unknown or funded projects and projects before chapter completion", () => {
    expect(
      donate(
        sunflower,
        progress(false, { salvageBeacons: cost("salvageBeacons") }),
        999,
        "salvageBeacons",
      ),
    ).toEqual({ kind: "refused" });
    expect(donate(sunflower, progress(true), 999, "salvageBeacons")).toEqual({ kind: "refused" });
    expect(donate(sunflower, progress(), 999, "hubRepairs")).toEqual({ kind: "refused" });
  });

  it("show Gameplay's effect line and description, keyed by Art's project ids", () => {
    const art = JSON.parse(
      readFileSync(new URL("../../public/art/projects.json", import.meta.url), "utf8"),
    ) as { projects: Record<string, unknown> };
    const ids = Object.values(PROJECTS)
      .flat()
      .map(({ id }) => id);
    expect(Object.keys(art.projects).filter((project) => !ids.includes(project))).toEqual([]);
    for (const { copy, id, name } of Object.values(PROJECTS).flat()) {
      const row = ECONOMY_DOC.split("\n").find(
        (line) => line.startsWith(`| ${name} `) && line.includes(`\`${id}\``),
      );
      expect(row, name).toBeDefined();
      const cells = row!.split("|").map((cell) => cell.trim());
      expect([cells[3], cells[4]], name).toEqual([
        CONTENT.labels[`projectEffect${copy}`],
        CONTENT.labels[`projectAbout${copy}`],
      ]);
    }
  });

  it("make one ally and one world change per funded project, at its site", () => {
    const funded = progress(false, {
      greenhouseRing: cost("greenhouseRing"),
      salvageBeacons: 120,
      workshopCrane: cost("workshopCrane"),
    });
    expect(projectAllies(sunflower, funded)).toEqual([
      { ally: "escort", project: "greenhouseRing" },
      { ally: "chase", project: "workshopCrane" },
    ]);
    expect(worldChanges(sunflower, funded)).toEqual([
      { project: "greenhouseRing", revealed: false, site: "growers" },
      { project: "workshopCrane", revealed: false, site: "workshop" },
    ]);
  });

  it("play each world change's reveal once, and only once funded", () => {
    const paid = progress(false, { greenhouseRing: cost("greenhouseRing"), salvageBeacons: 1 });
    expect(revealWorldChange(sunflower, paid, "salvageBeacons")).toBe(false);
    expect(revealWorldChange(sunflower, paid, "greenhouseRing")).toBe(true);
    expect(revealWorldChange(sunflower, paid, "greenhouseRing")).toBe(false);
    expect(paid.revealed).toEqual(["greenhouseRing"]);
    expect(worldChanges(sunflower, paid)).toEqual([
      { project: "greenhouseRing", revealed: true, site: "growers" },
    ]);
  });

  it("thank Ada once each, as a one-line space conversation by the project's speaker", () => {
    expect(PROJECT_THANKS.map(({ id }) => id)).toEqual(
      Object.values(PROJECTS)
        .flat()
        .map(({ id }) => `funded:${id}`),
    );
    for (const conversation of PROJECT_THANKS) {
      expect(conversation.lines).toHaveLength(1);
      expect(conversation.repeat).toBe("never");
    }
  });
});

// A docked first flight in Sunflower with its chapter complete and Stardust to give.
function docked(stardust: number) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  Object.assign(model.state.progress[1], { holodisk: true, questComplete: true, resolved: true });
  model.state.dialogue = null;
  model.state.economy.stardust = stardust;
  model.state.flight!.objects = [];
  model.state.docked = "station:0,0";
  return model;
}

function dockedCartwheel(stardust: number) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  Object.assign(model.state.progress[2], {
    holodisk: true,
    introduced: true,
    known: [HUB_STATION],
    questComplete: true,
    resolved: true,
    stage: 5,
    stations: [HUB_STATION],
  });
  model.startGalaxy(2);
  const flight = model.state.flight!;
  const hub = ensureDestination(CONTENT, HUB_STATION, flight);
  flight.player = { x: hub.x + 100, y: hub.y };
  model.state.dialogue = null;
  model.state.economy.stardust = stardust;
  model.interact();
  expect(model.state.docked).toBe(HUB_STATION);
  return model;
}

describe("Cartwheel's project price increase", () => {
  it("restores both projects paid in full at their previous prices, with effects and Builder", () => {
    const original = dockedCartwheel(500);
    const legacy = original.saveDocument();
    Object.assign(legacy.progress[2], {
      donated: { dockingBay: 600, hubRepairs: 450 },
      revealed: ["hubRepairs"],
    });
    const oldBytes = JSON.stringify(legacy);
    const model = relaunch(CONTENT, oldBytes);
    const progress = model.state.progress[2];
    expect(model.state.docked).toBe(HUB_STATION);
    expect(progress.donated).toEqual({ dockingBay: 600, hubRepairs: 450 });
    expect(model.projects).toEqual([
      expect.objectContaining({ funded: true, id: "dockingBay", paid: 600, remaining: 0 }),
      expect.objectContaining({ funded: true, id: "hubRepairs", paid: 450, remaining: 0 }),
    ]);
    expect(hubBay(progress)).toBe(true);
    expect(hubWorn(progress)).toBe(false);
    expect(model.worldChanges(2)).toEqual([
      { project: "dockingBay", revealed: false, site: "hub" },
      { project: "hubRepairs", revealed: true, site: "hub" },
    ]);
    expect(model.allies(2)).toEqual([
      { ally: "chase", project: "dockingBay" },
      { ally: "escort", project: "hubRepairs" },
    ]);
    expect(model.achievements.find(({ id }) => id === "builder:cartwheel")?.unlocked).toBe(true);
    expect(model.state.achievements.projects).toEqual(["dockingBay", "hubRepairs"]);
    expect(model.achievementNotice).toBeUndefined();
    for (const id of ["dockingBay", "hubRepairs"]) {
      expect(model.donationRequest(id)).toEqual({ kind: "refused" });
      expect(model.donate(id)).toEqual({ kind: "refused" });
    }
    expect(model.state.economy.stardust).toBe(500);
    expect(JSON.stringify(legacy)).toBe(oldBytes);
    expect(relaunch(CONTENT, model.save()).state).toEqual(model.state);
  });

  it.each([
    ["dockingBay", 600],
    ["hubRepairs", 450],
  ] as const)(
    "keeps the legacy %s credit and requires the full remainder at the new price",
    (id, previous) => {
      const price = cost(id);
      const legacy = dockedCartwheel(1).saveDocument();
      legacy.progress[2].donated[id] = previous - 1;
      const model = relaunch(CONTENT, JSON.stringify(legacy));
      expect(model.donationRequest(id)).toEqual({ kind: "refused" });
      expect(model.donate(id)).toEqual({ kind: "refused" });
      expect(model.state.economy.stardust).toBe(1);
      expect(model.state.progress[2].donated[id]).toBe(previous - 1);
      const saved = model.saveDocument();
      const invalid = structuredClone(saved);
      invalid.progress[2].revealed.push(id);
      expect(restoreSave(invalid)).toBeNull();
      const resumed = relaunch(CONTENT, model.save());
      const remaining = price - previous + 1;
      expect(resumed.projects?.find((project) => project.id === id)).toMatchObject({
        cost: price,
        funded: false,
        paid: previous - 1,
        remaining,
      });
      expect(resumed.allies(2)).toEqual([]);
      expect(resumed.achievements.find(({ id }) => id === "builder:cartwheel")?.progress).toEqual({
        have: 0,
        need: 2,
      });
      resumed.state.economy.stardust = 1000;
      expect(resumed.donate(id)).toEqual({ amount: remaining, funded: true, kind: "paid" });
      expect(resumed.state.economy.stardust).toBe(1000 - remaining);
      expect(resumed.state.progress[2].cartwheelProjectPricing?.version).toBe(1);
      expect(resumed.state.progress[2].donated[id]).toBe(price);
      expect(resumed.allies(2).map(({ project }) => project)).toEqual([id]);
      expect(resumed.revealWorldChange(2, id)).toBe(true);
    },
  );
});

/** A galaxy's projects as a save from before the current costs holds them, all funded. */
const previouslyFunded = (galaxy: GalaxyNumber) =>
  Object.fromEntries(galaxyProjects(galaxy).map(({ id, previousCost }) => [id, previousCost]));

describe("a save from before the price and pay changes", () => {
  it("keeps its projects, purchases, offers, job and activity at the amounts they had", () => {
    const old = dockedCartwheel(5000);
    // The hub's stock holds a purchase, and its board untaken offers.
    const row = old.shopRows().find(({ item, price }) => price !== null && item.kind !== "ammo")!;
    expect(old.buy(row.item).kind).toBe("bought");
    old.jobBoard();
    const offers = old.state.jobs.boards[2]![HUB_STATION]!;
    expect(offers.length).toBeGreaterThan(0);
    for (const offer of offers) {
      offer.reward = 25;
    }
    Object.assign(old.state.progress[1], {
      donated: { greenhouseRing: project("greenhouseRing").previousCost, workshopCrane: 100 },
      holodisk: true,
      questComplete: true,
      resolved: true,
      revealed: ["greenhouseRing"],
    });
    Object.assign(old.state.progress[2], {
      cartwheelProjectPricing: { version: 1 },
      donated: previouslyFunded(2),
    });
    old.state.tasks[2] = {
      id: "miningContract",
      kind: "activity",
      place: HUB_STATION,
      reward: 100,
      rewardIsFinal: true,
      shipmentOre: 100,
    };
    old.state.tasks[3] = {
      id: "job:900",
      item: "a pod",
      kind: "job",
      reward: 50,
      rewardIsFinal: true,
      station: stationsNear(ECONOMY, 3, 20000, { x: 0, y: 0 })[0]!.id,
      target: { id: "", x: 4000, y: 0 },
      type: "rescue",
    };
    old.state.flight!.cargo = 100;
    const saved = old.saveDocument();

    const model = relaunch(CONTENT, JSON.stringify(saved));
    for (const key of ["economy", "jobs", "progress", "stationRestock", "tasks"] as const) {
      expect(model.state[key], key).toEqual(saved[key]);
    }
    expect(model.state.stationRestock?.stations).not.toEqual({});

    expect(model.allies(1).map(({ project }) => project)).toEqual(["greenhouseRing"]);
    expect(model.worldChanges(1)).toEqual([
      { project: "greenhouseRing", revealed: true, site: "growers" },
    ]);
    const left = cost("workshopCrane") - 100;
    expect(projectViews(sunflower, model.state.progress[1])).toMatchObject([
      { funded: true, id: "greenhouseRing", remaining: 0 },
      { funded: false, id: "workshopCrane", paid: 100, remaining: left },
      { funded: false, id: "salvageBeacons", paid: 0, remaining: cost("salvageBeacons") },
    ]);
    expect(donate(sunflower, model.state.progress[1], left, "workshopCrane")).toEqual({
      amount: left,
      funded: true,
      kind: "paid",
    });
    expect(model.projects?.map(({ funded }) => funded)).toEqual([true, true]);
    expect(hubBay(model.state.progress[2])).toBe(true);
    expect(hubWorn(model.state.progress[2])).toBe(false);
    expect(model.achievements.find(({ id }) => id === "builder:cartwheel")?.unlocked).toBe(true);
    expect(model.state.achievements.projects).toContain("greenhouseRing");

    const balance = model.state.economy.stardust;
    model.undock();
    expect(model.contextAction).toBe("deposit");
    model.interact();
    expect(model.state.economy.stardust).toBe(balance + 100);
    expect(model.state.tasks[2]).toBeUndefined();
  });

  it("funds a project whose lower cost its donation reaches, with its thanks, reveal and Builder", () => {
    const old = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    old.state.unlocked.push(3, 4, 5);
    // Below, at and above the current costs, then others funded at the previous ones.
    const donated = {
      currentBuoys: cost("currentBuoys"),
      nurseryBeacon: cost("nurseryBeacon") - 1,
      quietCrossing: cost("quietCrossing") + 1,
    };
    Object.assign(old.state.progress[3], {
      donated,
      holodisk: true,
      questComplete: true,
      resolved: true,
    });
    for (const galaxy of [4, 5] as const) {
      Object.assign(old.state.progress[galaxy], {
        donated: previouslyFunded(galaxy),
        holodisk: true,
        questComplete: true,
        resolved: true,
        revealed: galaxyProjects(galaxy).map(({ id }) => id),
      });
    }
    old.startGalaxy(3);
    old.state.docked = "station:0,0";
    const model = relaunch(CONTENT, old.save());
    expect(model.state.progress[3].donated).toEqual(donated);
    expect(model.projects).toMatchObject([
      { funded: false, id: "nurseryBeacon", remaining: 1 },
      { funded: true, id: "currentBuoys", remaining: 0 },
      { funded: true, id: "quietCrossing", paid: cost("quietCrossing"), remaining: 0 },
    ]);
    expect(model.donationRequest("quietCrossing")).toEqual({ kind: "refused" });
    const { talk } = model as unknown as { talk: { pending: (id: string) => boolean } };
    expect(talk.pending("funded:currentBuoys")).toBe(true);
    expect(talk.pending("funded:quietCrossing")).toBe(true);
    expect(talk.pending("funded:nurseryBeacon")).toBe(false);
    expect(model.revealWorldChange(3, "quietCrossing")).toBe(true);
    expect(model.state.achievements.projects).toEqual(
      expect.arrayContaining(["currentBuoys", "quietCrossing"]),
    );
    for (const galaxy of [4, 5] as const) {
      const ids = galaxyProjects(galaxy).map(({ id }) => id);
      expect(model.allies(galaxy).map((ally) => ally.project)).toEqual(ids);
      expect(model.worldChanges(galaxy).every(({ revealed }) => revealed)).toBe(true);
      expect(model.state.achievements.projects).toEqual(expect.arrayContaining(ids));
    }

    model.state.economy.stardust = 1;
    expect(model.donate("nurseryBeacon")).toEqual({ amount: 1, funded: true, kind: "paid" });
    expect(model.achievements.find(({ id }) => id === "builder:whirlpool")?.unlocked).toBe(true);
    expect(relaunch(CONTENT, model.save()).state.progress[3]).toEqual(model.state.progress[3]);
  });
});

describe("donating at a station", () => {
  it("offers the docked galaxy's projects only once its chapter is complete, and only docked", () => {
    const model = docked(1000);
    expect(model.projects?.map(({ id }) => id)).toEqual(sunflower.map(({ id }) => id));
    model.state.progress[1].resolved = false;
    expect(model.projects).toBeNull();
    model.state.progress[1].resolved = true;
    model.state.docked = null;
    expect(model.projects).toBeNull();
  });

  it("keeps Jobs and held-task access in resolved Phantom without offering any projects", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked.push(6);
    model.startGalaxy(6);
    Object.assign(model.state.progress[6], { holodisk: true, questComplete: true, resolved: true });
    const flight = model.state.flight!;
    const sites = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      6,
      30_000,
      flight.player,
    );
    const [jobs, equipment] = sites;
    for (const site of [jobs!, equipment!]) {
      expect(ensureStation(CONTENT, site.id, flight)).not.toBeNull();
    }

    model.state.docked = equipment!.id;
    expect(model.stationServices).toMatchObject({
      heldTask: false,
      jobs: true,
      projects: false,
    });
    expect(model.projects).toBeNull();
    expect(model.jobBoard().filter(({ state }) => state === "offer")).toHaveLength(3);

    model.state.docked = jobs!.id;
    expect(model.stationServices).toMatchObject({ heldTask: false, jobs: true, projects: false });
    const offer = model
      .jobBoard()
      .find(({ state, type }) => state === "offer" && type !== "survey")!;
    expect(model.acceptJob(offer.id)).toBe("accepted");

    model.state.docked = equipment!.id;
    expect(model.stationServices).toMatchObject({ heldTask: true, jobs: true, projects: false });
    const rows = model.jobBoard();
    expect(rows[0]).toMatchObject({ id: offer.id, state: "held" });
    expect(rows.slice(1).map(({ state }) => state)).toEqual(["busy", "busy", "busy"]);
    expect(model.projects).toBeNull();
  });

  it("offers unlocked projects beside Jobs at a shop station without an active task", () => {
    const model = docked(1000);
    const flight = model.state.flight!;
    const site = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      30_000,
      flight.player,
    )[0]!;
    expect(ensureStation(CONTENT, site.id, flight)).not.toBeNull();
    model.state.docked = site.id;
    expect(model.stationServices).toMatchObject({ heldTask: false, jobs: true, projects: true });
    expect(model.jobBoard().filter(({ state }) => state === "offer")).toHaveLength(3);
    expect(model.projects?.map(({ id }) => id)).toEqual(sunflower.map(({ id }) => id));
    expect(model.donationRequest("salvageBeacons")).toMatchObject({
      amount: cost("salvageBeacons"),
    });
  });

  it("spends the exact remaining Stardust, closes the card and thanks Ada", () => {
    const model = docked(100);
    const stationId = model.state.docked!;
    const authoredOrder = sunflower.map(({ id }) => id);
    expect(model.projects?.map(({ id }) => id)).toEqual(authoredOrder);
    model.state.progress[1].donated.salvageBeacons = 100;
    expect(model.donationRequest("salvageBeacons")).toEqual({ kind: "refused" });
    expect(model.donate("salvageBeacons")).toEqual({ kind: "refused" });
    expect(model.state.progress[1].donated.salvageBeacons).toBe(100);
    expect(model.state.achievements.projects).toEqual([]);
    expect(model.state.economy.stardust).toBe(100);
    expect(model.state.docked).toBe(stationId);
    model.state.economy.stardust = cost("salvageBeacons") - 100;
    expect(model.donate("salvageBeacons")).toMatchObject({ funded: true, kind: "paid" });
    expect(model.state.achievements.projects).toEqual(["salvageBeacons"]);
    expect(model.state.achievements.unlocked).not.toContain("goodCause");
    expect(model.achievements.find(({ id }) => id === "builder:sunflower")).toMatchObject({
      progress: { have: 1, need: 3 },
      unlocked: false,
    });
    expect(model.state.achievements.allies).toEqual(["project:1:salvageBeacons"]);
    expect(model.state.economy.stardust).toBe(0);
    expect(model.state.docked).toBeNull();
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const thanks = sunflower.find(({ id }) => id === "salvageBeacons")!.thanks;
    let acknowledgement: GameModel["conversation"] = null;
    for (let t = 0; t < CONVERSATION_TUNING.gapSeconds * 4; t += 0.5) {
      model.step(0.5, idle);
      const line = model.conversation;
      expect(model.achievementNotice).toBeUndefined();
      if (line?.text === thanks) {
        acknowledgement = line;
        break;
      }
    }
    expect(acknowledgement).toMatchObject({
      name: "Patch",
      quest: { category: "project" },
      speaker: "salvager",
      text: thanks,
    });

    const flight = model.state.flight!;
    const station = ensureStation(CONTENT, stationId, flight)!;
    model.state.progress[1].stations = [stationId];
    flight.player = { x: station.x, y: station.y };
    flight.velocity = { x: 0, y: 0 };
    flight.dangerFor = 0;
    expect(model.achievementNotice).toBeUndefined();
    for (let step = 0; step < 24; step++) {
      model.step(0.25, idle);
      expect(model.achievementNotice).toBeUndefined();
    }
    expect(model.contextAction).toBe("dock");
    model.interact();
    expect(model.state.docked).toBe(stationId);
    expect(model.projects?.map(({ id }) => id)).toEqual(authoredOrder);
    expect(model.projects?.find(({ id }) => id === "salvageBeacons")).toMatchObject({
      funded: true,
      paid: cost("salvageBeacons"),
    });
  });

  it("holds all final-funding awards behind the triggering keeper and celebrates the Builder first", () => {
    const seed = docked(1);
    const last = sunflower.at(-1)!;
    for (const galaxy of ROUTE) {
      for (const project of galaxyProjects(galaxy)) {
        seed.state.progress[galaxy].donated[project.id] = project.cost - Number(project === last);
        if (project !== last) {
          seed.state.seenConversations.push(`funded:${project.id}`);
        }
      }
      if (galaxy !== 6) {
        seed.state.progress[galaxy].activityCompleted = true;
      }
    }
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, seed.save());
    model.continueGame();
    expect(model.state.docked).toBe("station:0,0");
    expect(model.achievements.find(({ id }) => id === "builder:sunflower")?.progress).toEqual({
      have: 2,
      need: 3,
    });
    expect(model.donate(last.id)).toEqual({ amount: 1, funded: true, kind: "paid" });
    expect(model.state.economy.stardust).toBe(0);
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    for (let step = 0; step < 2; step++) {
      model.step(0.25, idle, undefined, false, true);
      expect(model.conversation?.text).not.toBe(last.thanks);
      expect(model.achievementNotice).toBeUndefined();
    }
    for (let step = 0; step < 100 && model.conversation?.text !== last.thanks; step++) {
      model.step(0.25, idle);
      expect(model.achievementNotice).toBeUndefined();
    }
    expect(model.conversation).toMatchObject({ speaker: last.speaker, text: last.thanks });
    const heard = model.conversation!.elapsed;
    expect(heard).toBe(0);
    model.step(0.25, idle, undefined, false, true);
    expect(model.conversation).toBeNull();
    expect(model.achievementNotice).toBeUndefined();
    model.step(0.25, idle);
    expect(model.conversation?.text).toBe(last.thanks);
    expect(model.conversation?.elapsed).toBeCloseTo(heard + 0.25);
    expect(model.achievementNotice).toBeUndefined();
    model.dismissConversation();
    for (const name of ["Sunflower Builder", "Friends Everywhere"]) {
      // Each award waits out the conversation gap after the line before it.
      let waited = 0;
      while (!model.achievementNotice && waited < 2 * CONVERSATION_TUNING.gapSeconds) {
        model.step(0.05, idle);
        waited += 0.05;
      }
      expect(waited).toBeGreaterThan(CONVERSATION_TUNING.gapSeconds - 0.1);
      expect(model.achievementNotice).toEqual({ name });
      expect(model.conversation).toMatchObject({ achievement: true, speaker: "astra" });
      if (name === "Sunflower Builder") {
        expect(model.conversation?.text).toBe(
          "The growers, tinkerers and salvagers are all set. Even the spare parts have a home.",
        );
      }
      model.dismissConversation();
    }
    for (let waited = 0; waited < 2 * CONVERSATION_TUNING.gapSeconds; waited += 0.05) {
      model.step(0.05, idle);
      expect(model.achievementNotice).toBeUndefined();
    }
    expect(model.worldChanges(1)).toContainEqual({
      project: last.id,
      revealed: false,
      site: last.site,
    });
  });

  it("keeps donations and reveals across a save", () => {
    const model = docked(1000);
    model.donate("greenhouseRing");
    expect(model.revealWorldChange(1, "greenhouseRing")).toBe(true);
    const restored = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save()).state
      .progress[1];
    expect(restored.donated).toEqual({ greenhouseRing: cost("greenhouseRing") });
    expect(restored.revealed).toEqual(["greenhouseRing"]);
  });

  it.each([
    [3, "quietCrossing"],
    [4, "practiceBerth"],
    [5, "routeExchange"],
  ] as const)("retains partial funding and one reveal on Continue in galaxy %i", (galaxy, id) => {
    const price = cost(id);
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked.push(galaxy);
    model.startGalaxy(galaxy);
    const progress = model.state.progress[galaxy];
    Object.assign(progress, { holodisk: true, questComplete: true, resolved: true });
    model.state.docked = "station:0,0";
    progress.donated[id] = price - 1;
    expect(model.revealWorldChange(galaxy, id)).toBe(false);
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(resumed.state.progress[galaxy].donated[id]).toBe(price - 1);
    expect(resumed.state.flight?.galaxy).toBe(galaxy);
    resumed.state.docked = "station:0,0";
    resumed.state.economy.stardust = 1;
    expect(resumed.donate(id)).toEqual({ amount: 1, funded: true, kind: "paid" });
    expect(resumed.revealWorldChange(galaxy, id)).toBe(true);
    const revealed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, resumed.save());
    revealed.continueGame();
    expect(revealed.worldChanges(galaxy)).toContainEqual({
      project: id,
      revealed: true,
      site: galaxyProjects(galaxy).at(-1)!.site,
    });
    expect(revealed.revealWorldChange(galaxy, id)).toBe(false);
  });

  it("rejects a save revealing a project twice, unfunded or from another galaxy", () => {
    const model = docked(1000);
    model.donate("greenhouseRing");
    for (const revealed of [
      ["greenhouseRing", "greenhouseRing"],
      ["workshopCrane"],
      ["hubRepairs"],
    ]) {
      const saved = JSON.parse(model.save()) as {
        progress: Record<string, Record<string, unknown>>;
      };
      saved.progress["1"]!.revealed = revealed;
      expect(restoreSave(saved), JSON.stringify(revealed)).toBeNull();
    }
  });

  it("rejects a save paying an unknown project or an invalid amount", () => {
    const model = docked(1000);
    for (const donated of [{ hubRepairs: 100 }, { greenhouseRing: -1 }, { greenhouseRing: 1.5 }]) {
      const saved = JSON.parse(model.save()) as {
        progress: Record<string, Record<string, unknown>>;
      };
      saved.progress["1"]!.donated = donated;
      expect(restoreSave(saved), JSON.stringify(donated)).toBeNull();
    }
  });
});
