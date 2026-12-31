import { readFileSync } from "node:fs";

import * as random from "@andornaut/game-kit/runtime/random";
import { describe, expect, it, vi } from "vitest";

import { ModelFeedback } from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING, CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { FLIGHT_GUIDANCE_COPY, FLIGHT_GUIDANCE_TUNING } from "../data/flightGuidance.ts";
import { ROUTE } from "../data/galaxies.ts";
import { carriedItemName } from "../data/itemNames.ts";
import {
  GALAXY_LANDMARK_KINDS,
  JOB_REWARDS,
  JOB_TUNING,
  JOB_TYPES,
  type JobRewardKind,
  type JobType,
  LANDMARK_GALAXIES,
  LANDMARK_KINDS,
  LANDMARK_TUNING,
  landmarkKinds,
  landmarkNameKey,
} from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import { inRewardRange } from "../data/questRewards.ts";
import { radarRanges } from "../data/ranges.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { galaxyCard } from "../data/storybook.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { markdownTable } from "../testing/markdownTable.ts";
import { chartPrice } from "./chartSales.ts";
import { interactionCopy } from "./conversations/interaction/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureDestination, ensureStation, stepFlight, towing } from "./flight/index.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";
import {
  acceptJob,
  type BoardContext,
  completeJob,
  dropJob,
  explorationLeadOffer,
  type JobBook,
  postExplorationLead,
  pullTow,
  rerollBoards,
  stationBoard,
} from "./jobs.ts";
import { stationKeeperPersonalName, worldStationKeeper } from "./keepers.ts";
import { chartLandmarks, landmarkLabel, landmarkSites, landmarkTotal } from "./landmarks.ts";
import { markerKnowledgeStore } from "./markerBindings.ts";
import { taskQuestId } from "./questDetails.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import {
  flightStationContext,
  stationDisplayName,
  stationsNear,
  worldStationById,
  worldStationsNear,
} from "./stations/index.ts";
import type { FlightState, HeldJob } from "./types.ts";
import { noLevels, shipTuning } from "./upgrades.ts";
import { worldDistance, wrapPoint } from "./world/index.ts";

/** The level 1 radar's points of interest range. */
const PLACES_RANGE = radarRanges(1).places;

/**
 * The same held target is absent beyond PLACES_RANGE and present just inside it, without
 * advancing play.
 */
function expectJobIndicatorRange(model: GameModel, target: Vec & { id: string }): void {
  const flight = model.state.flight!;
  const before = flight.player;
  const match = expect.objectContaining({ id: target.id, kind: "job", x: target.x, y: target.y });
  flight.player = { x: target.x + PLACES_RANGE + 1, y: target.y };
  expect(model.indicatorTargets).not.toContainEqual(match);
  flight.player = { x: target.x + PLACES_RANGE - 1, y: target.y };
  expect(model.indicatorTargets).toContainEqual(match);
  flight.player = before;
}

const QUESTS = readFileSync(new URL("../../gameplay/quests.md", import.meta.url), "utf8");
/** A Markdown table's body rows as trimmed cells, from the table after a heading or lead-in. */
function tableRows(after: string): string[][] {
  const from = QUESTS.indexOf(after);
  expect(from, after).toBeGreaterThanOrEqual(0);
  const lines = QUESTS.slice(from).split("\n");
  const start = lines.findIndex((line) => line.startsWith("|"));
  const table = lines
    .slice(start)
    .filter((_, index, all) => all.slice(0, index + 1).every((line) => line.startsWith("|")));
  return table.slice(2).map((line) =>
    line
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim()),
  );
}
// Landmark names by their legacy galaxy number (LandmarkGalaxy): Phantom is 4.
// By galaxy: Sunflower, Cartwheel, Whirlpool, Needle, Andromeda, Phantom.
const GALAXY_NAMES = ["Sunflower", "Cartwheel", "Whirlpool", "Needle", "Andromeda", "Phantom"];
const label = (key: string) => CONTENT.labels[labelKey(key)];

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const use = { ...idle, use: true };
const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const emptyBook = (made = 0): JobBook => ({ jobs: { boards: {}, made }, tasks: {} });
const context = (
  galaxy: GalaxyNumber = 1,
  charted: string[] = [],
  unsoldCharts: string[] = charted,
): BoardContext => ({
  galaxy,
  hostiles: [],
  outposts: [],
  progress: { charted, stations: [], unsoldCharts },
});
/** Galaxy one's station nearest the world origin. */
function firstStation(galaxy: GalaxyNumber = 1) {
  const [site] = stationsNear(ECONOMY, galaxy, 20_000, { x: 0, y: 0 }).sort(
    (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
  );
  return site!;
}
/** A galaxy-one flight docked at its first station. */
function docked(): {
  model: GameModel;
  flight: FlightState;
  station: ReturnType<typeof firstStation>;
} {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  // Every lesson and lore line but the jobs' is already heard, so only job lines and Penny talk.
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(
      ({ trigger }) => trigger.kind !== "job" && trigger.kind !== "jobLore",
    ).map(({ id }) => id),
  );
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const station = worldStationById(flightStationContext(flight), ECONOMY, 1, firstStation().id)!;
  ensureStation(CONTENT, station.id, flight);
  flight.player = { x: station.x, y: station.y };
  model.state.docked = station.id;
  return { flight, model, station };
}
/** Takes the docked board's offer of a type and undocks. */
function take(model: GameModel, type: HeldJob["type"]): HeldJob {
  const offer = model.jobBoard().find((row) => row.type === type);
  expect(offer).toBeDefined();
  expect(model.acceptJob(offer!.id)).toBe("accepted");
  expect(offer!.reward).toBe(model.state.tasks[1]!.reward);
  expect(model.jobBoard().find(({ id }) => id === offer!.id)?.reward).toBe(offer!.reward);
  model.undock();
  return structuredClone(model.state.tasks[1] as HeldJob);
}
/** Places Ada at a point at rest with a full shield, out of danger, and steps once. */
function flyTo(model: GameModel, point: Vec, input = idle): void {
  const flight = model.state.flight!;
  flight.player = { ...point };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  flight.shield = model.shieldMax;
  model.state.dialogue = null;
  model.step(0.05, input);
}
/** Removes the flight's drones, their shots, hazards and moving debris: everything that damages. */
function calm(flight: FlightState): void {
  flight.objects = flight.objects.filter(
    (object) => object.kind !== "enemy" && object.kind !== "hazard" && object.kind !== "debris",
  );
  flight.shots = flight.shots.filter((shot) => !shot.enemy);
  flight.dangerFor = 0;
}
/**
 * Holds Ada at a point in calm space, tapping through each line until the time limit or terminal
 * instance. Generates the area before clearing its drones so a drone warning in the launch's
 * world never takes the box's slot from the line listened for. Its rocks are cleared too, since no
 * line depends on them and each step would otherwise resolve Ada against every one.
 */
const { gapSeconds } = CONVERSATION_TUNING;

function listen(
  model: GameModel,
  point: Vec,
  seconds: number,
  terminalInstance?: string,
  keepShowing?: (line: NonNullable<GameModel["conversation"]>) => boolean,
): string[] {
  const flight = model.state.flight!;
  flight.player = { ...point };
  stepFlight(CONTENT, 0.05, idle, flight);
  flight.objects = flight.objects.filter((object) => object.kind !== "rock");
  const heard: string[] = [];
  for (let step = 0; step < seconds / 0.05; step++) {
    calm(flight);
    flyTo(model, point);
    const line = model.conversation;
    if (line) {
      const instance = line.key.slice(0, line.key.lastIndexOf(":"));
      if (!heard.includes(instance)) {
        heard.push(instance);
      }
      if (!keepShowing?.(line)) {
        model.dismissConversation();
      }
      if (instance === terminalInstance) {
        break;
      }
    }
  }
  return heard;
}

describe("landmarks", () => {
  it("places the target per galaxy within its extent, 3000 from the start, 10000 apart and 1500 from stations", () => {
    for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
      const sites = landmarkSites({}, galaxy);
      expect(sites).toHaveLength(landmarkTotal({}, galaxy));
      expect(new Set(sites.map(({ kind }) => kind))).toEqual(new Set(landmarkKinds(galaxy)));
      for (const site of sites) {
        expect(Math.hypot(site.x, site.y)).toBeLessThanOrEqual(LANDMARK_TUNING.radius);
        expect(Math.hypot(site.x, site.y)).toBeGreaterThanOrEqual(3000);
        expect(worldStationsNear({ worldSide: GALAXY_SIDE }, ECONOMY, galaxy, 1500, site)).toEqual(
          [],
        );
        for (const other of sites.filter((entry) => entry !== site)) {
          expect(distance(site, other)).toBeGreaterThanOrEqual(10000);
        }
      }
    }
  });

  it("have four of each kind per galaxy, the seed's kinds and names on every flight", () => {
    for (const galaxy of [1, 2, 3] as const) {
      const sites = retainedLandmarkSites({}, galaxy);
      for (const kind of LANDMARK_KINDS) {
        // Names follow the table's order within a kind, in id order.
        expect(sites.filter((site) => site.kind === kind).map(({ name }) => name)).toEqual(
          [1, 2, 3, 4].map((nth) => landmarkNameKey(galaxy, kind, nth)),
        );
      }
      // The seed assigns the kinds: not the plain nebula, wreck, beacon cycle.
      expect(sites.map(({ kind }) => kind)).not.toEqual(
        sites.map((_, index) => LANDMARK_KINDS[index % 3]),
      );
    }
    // Two flights with different seeds chart the same landmark under the same name.
    const names = [11, 22].map((seed) => {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      model.startGalaxy(1);
      const flight = model.state.flight!;
      flight.seed = seed;
      const site = landmarkSites({}, 1)[5]!;
      model.state.progress[1].charted.push(site.id);
      exploreAround(model.state.progress[1], [site]);
      return model.map?.places.find(({ id }) => id === site.id)?.label;
    });
    expect(names[0]).toBe(label(landmarkSites({}, 1)[5]!.name));
    expect(names[1]).toBe(names[0]);
  });

  it("keeps all 72 retained base names aligned with the authored landmark table", () => {
    const rows = tableRows("`LandmarkSite.name` remains a canonical base-name key.");
    // The table lists all six galaxies in route order.
    expect(rows.map(([galaxy]) => galaxy)).toEqual(ROUTE.map((galaxy) => galaxyCard(galaxy).name));
    const named = LANDMARK_GALAXIES.flatMap((galaxy) =>
      LANDMARK_KINDS.flatMap((kind) =>
        [1, 2, 3, 4].map((nth) => label(landmarkNameKey(galaxy, kind, nth))),
      ),
    );
    expect(named).toHaveLength(72);
    expect(new Set(named).size).toBe(72);
    for (const galaxy of LANDMARK_GALAXIES) {
      const row = rows.find(([name]) => name === GALAXY_NAMES[galaxy - 1])!;
      const cells = row.slice(1).map((cell) => cell.split(", "));
      // Table columns: nebulae, wrecks, beacons.
      expect(cells).toEqual(
        LANDMARK_KINDS.map((kind) =>
          [1, 2, 3, 4].map((nth) => label(landmarkNameKey(galaxy, kind, nth))),
        ),
      );
    }
  });

  it("name each galaxy's own kinds from the authored table, four in order", () => {
    const rows = tableRows("Each galaxy's own landmark kinds use these four canonical names");
    const kinds = tableRows("| Galaxy    | Own landmark kinds");
    expect(rows).toHaveLength(12);
    for (const galaxy of LANDMARK_GALAXIES) {
      const name = GALAXY_NAMES[galaxy - 1]!;
      const own = GALAXY_LANDMARK_KINDS[galaxy];
      // The kinds table names each galaxy's keys in the same order.
      expect(kinds.find(([row]) => row === name)![2]).toBe(
        own.map((kind) => `\`${kind}\``).join(", "),
      );
      const named = rows.filter(([row]) => row === name);
      expect(named.map(([, kind]) => kind)).toEqual(
        own.map((kind) => label(`mapKind${kind[0]!.toUpperCase()}${kind.slice(1)}`)),
      );
      for (const [index, kind] of own.entries()) {
        expect(named[index]![2]!.split(", ")).toEqual(
          [1, 2, 3, 4].map((nth) => label(landmarkNameKey(galaxy, kind, nth))),
        );
      }
    }
  });

  it("use quests.md's player strings", () => {
    const rows = tableRows("### Player strings");
    expect(rows.length).toBeGreaterThan(20);
    // player-copy.md "Refusal lines" sets the refused map rows' labels.
    const mapRows = new Set(["towTravel", "carryTravel"]);
    for (const [key, text] of rows) {
      const name = key!.replaceAll("`", "");
      if (!mapRows.has(name)) {
        expect(label(name), key).toBe(text);
      }
    }
    expect(CONTENT.labels.surveyTitle).toBe("Chart the {landmark}");
  });

  it("use quests.md's Quest details activity strings", () => {
    const rows = tableRows("Activity lines:").filter(([key]) => /^`quest\w+Detail`$/u.test(key!));
    expect(rows.map(([key]) => key)).toEqual([
      "`questSupplyDetail`",
      "`questDockRepairDetail`",
      "`questCalfDetail`",
    ]);
    for (const [key, text] of rows) {
      expect(label(key!.replaceAll("`", "")), key).toBe(text);
    }
  });

  it("chart within 300 of Ada at once and only once", () => {
    const [site] = landmarkSites({}, 1);
    const progress = { charted: [] as string[] };
    expect(chartLandmarks({}, 1, progress, { x: site!.x + 301, y: site!.y })).toEqual([]);
    expect(chartLandmarks({}, 1, progress, { x: site!.x + 299, y: site!.y })).toEqual([site!.id]);
    expect(chartLandmarks({}, 1, progress, site!)).toEqual([]);
    expect(progress.charted).toEqual([site!.id]);
  });
});

describe("job boards", () => {
  it("pays the exact approved reward ranges by route position, as quests.md has them", () => {
    const rows: Readonly<Record<string, JobRewardKind>> = {
      Bounty: "bounty",
      "Delivery, long": "deliveryLong",
      "Delivery, short": "deliveryShort",
      Rematch: "rematch",
      "Rescue and tow": "rescue",
      Search: "search",
      Survey: "survey",
    };
    const rematches = markdownTable(QUESTS, "Galaxy", "Captain", "Ship", "Reward");
    const table = markdownTable(QUESTS, "Job", "Typical minutes", "Sunflower");
    const documented = Object.fromEntries(
      ([1, 2, 3, 4, 5, 6] as const).map((position) => [
        position,
        Object.fromEntries([
          ...rematches.rows
            .slice(position - 1, position)
            .map(([, , , pay]) => [rows.Rematch!, [Number(pay), Number(pay)]]),
          ...table.rows.flatMap(([job, , ...ranges]) => {
            const range = ranges[position - 1]!;
            return rows[job!] && range !== "-" ? [[rows[job!], range.split("–").map(Number)]] : [];
          }),
        ]),
      ]),
    );
    expect(table.header.slice(2)).toEqual(ROUTE.map((galaxy) => galaxyCard(galaxy).name));
    expect(JOB_REWARDS).toEqual(documented);
  });

  it("draws every amount in a job's range in steps of 5, equally likely, kept on the offer", () => {
    const station = firstStation();
    const outpost = { id: "growers", x: station.x + 4000, y: station.y };
    const amounts = new Map<JobType, Map<number, number>>();
    for (let made = 0; made < 600; made++) {
      const book = emptyBook(made);
      const board = stationBoard({ ...context(), outposts: [outpost] }, book, station);
      expect(stationBoard({ ...context(), outposts: [outpost] }, book, station)).toEqual(board);
      for (const { reward, type } of board) {
        const counts = amounts.get(type) ?? new Map<number, number>();
        counts.set(reward, (counts.get(reward) ?? 0) + 1);
        amounts.set(type, counts);
      }
    }
    for (const [type, counts] of amounts) {
      const [low, high] = JOB_REWARDS[1]![type === "delivery" ? "deliveryShort" : type]!;
      expect(
        [...counts.keys()].sort((a, b) => a - b),
        type,
      ).toEqual([low, low + 5, high]);
      const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
      for (const count of counts.values()) {
        expect(Math.abs(count / total - 1 / 3), type).toBeLessThan(0.1);
      }
    }
  });

  it("never send a delivery to a story place that takes none, only to stations and outposts", () => {
    const station = firstStation(3);
    // The whale family, the whale and the hub's buoy-held miner and visitors, nearer than any
    // station and past the delivery minimum: none takes a delivery.
    const story = ["family", "whale", "miner", "visitors"].map((id, index) => ({
      id,
      x: station.x + 3200 + index * 10,
      y: station.y,
    }));
    // A known station farther off, so boards still offer deliveries.
    const far = stationsNear(ECONOMY, 3, 40_000, station).find(
      (site) => site.id !== station.id && distance(site, station) >= 3000,
    )!;
    const known = { ...context(3), progress: { charted: [], stations: [far.id] } };
    const deliveries = [];
    for (let made = 0; made < 40; made++) {
      const board = stationBoard({ ...known, outposts: story }, emptyBook(made), station);
      deliveries.push(...board.filter(({ type }) => type === "delivery"));
    }
    expect(deliveries.length).toBeGreaterThan(0);
    for (const offer of deliveries) {
      expect(offer.target.id).toBe(far.id);
    }
    // An outpost there takes one.
    const sunflower = firstStation();
    const growers = { id: "growers", x: sunflower.x + 3100, y: sunflower.y };
    const boards = Array.from({ length: 40 }, (_, made) =>
      stationBoard({ ...context(), outposts: [growers] }, emptyBook(made), sunflower),
    );
    expect(
      boards.flat().some(({ target, type }) => type === "delivery" && target.id === "growers"),
    ).toBe(true);
  });

  it("offer three jobs of distinct types with targets in their ranges and table rewards", () => {
    const station = firstStation();
    const book = emptyBook();
    const outpost = { id: "growers", x: station.x + 4000, y: station.y };
    const board = stationBoard({ ...context(), outposts: [outpost] }, book, station);
    expect(board).toHaveLength(3);
    expect(new Set(board.map(({ type }) => type)).size).toBe(3);
    for (const offer of board) {
      expect(offer.station).toBe(station.id);
      const reach = distance(offer.target, station);
      if (offer.type === "delivery") {
        expect(offer.target.id).toBe("growers");
        expect(inRewardRange(JOB_REWARDS[1]!.deliveryShort!, offer.reward)).toBe(true);
      } else if (offer.type === "survey") {
        expect(landmarkSites({}, 1).some(({ id }) => id === offer.target.id)).toBe(true);
        expect(inRewardRange(JOB_REWARDS[1]!.survey!, offer.reward)).toBe(true);
      } else {
        expect(reach).toBeGreaterThanOrEqual(3000);
        expect(reach).toBeLessThanOrEqual(7000);
        expect(inRewardRange(JOB_REWARDS[1]![offer.type]!, offer.reward)).toBe(true);
      }
      if (offer.type === "search") {
        expect(distance(offer.spot!, offer.target)).toBeLessThan(JOB_TUNING.search.radius);
      }
    }
    // Offers stay until taken.
    expect(stationBoard(context(), book, station)).toEqual(board);
  });

  it("deliver to the nearest known station or outpost at least 3000 away, with no upper limit", () => {
    const station = firstStation();
    const deliveryTo = (stations: string[], outposts: BoardContext["outposts"]) => {
      for (let made = 0; made < 40; made++) {
        const offer = stationBoard(
          { ...context(), outposts, progress: { charted: [], stations } },
          emptyBook(made),
          station,
        ).find(({ type }) => type === "delivery");
        if (offer) {
          return offer;
        }
      }
      return undefined;
    };
    const near = { id: "growers", x: station.x + 2999, y: station.y };
    const far = { id: "workshop", x: station.x, y: station.y + 20_000 };
    const farther = { id: "salvagers", x: station.x, y: station.y - 30_000 };
    // Nothing known at 3000 or more: no delivery.
    expect(deliveryTo([station.id], [near])).toBeUndefined();
    const offer = deliveryTo([station.id], [near, farther, far]);
    expect(offer?.target).toEqual(far);
    expect(inRewardRange(JOB_REWARDS[1]!.deliveryLong!, offer?.reward)).toBe(true);
    // A discovered station nearer than the outposts is preferred; undiscovered ones never count.
    // Station sites are at least 8000 apart, so a neighbour sits between 3000 and the outpost.
    const [other] = stationsNear(ECONOMY, 1, 19_000, station)
      .filter(({ id }) => id !== station.id)
      .sort((a, b) => distance(a, station) - distance(b, station));
    expect(deliveryTo([], [far])?.target.id).toBe("workshop");
    expect(deliveryTo([station.id, other!.id], [far])?.target.id).toBe(other!.id);
  });

  it("keep rescue and search targets 1000 from frigates and capitals", () => {
    const station = firstStation();
    const hostiles = Array.from({ length: 36 }, (_, index) => ({
      x: station.x + Math.cos(index / 6) * 5000,
      y: station.y + Math.sin(index / 6) * 5000,
    }));
    for (let made = 0; made < 20; made++) {
      const book = emptyBook(made);
      for (const offer of stationBoard({ ...context(), hostiles }, book, station)) {
        if (offer.type === "rescue" || offer.type === "search") {
          for (const hostile of hostiles) {
            expect(distance(hostile, offer.target)).toBeGreaterThanOrEqual(1000);
          }
        }
      }
    }
  });

  it("keeps valid survey offers after charting without accepting them or changing board diversity", () => {
    const station = firstStation();
    const book = emptyBook();
    const board = stationBoard(context(), book, station);
    const survey = board.find(({ type }) => type === "survey")!;
    const slot = board.indexOf(survey);
    const charted = landmarkSites({}, 1).map(({ id }) => id);
    const after = stationBoard(context(1, charted), book, station);
    expect(after.some(({ type }) => type === "survey")).toBe(true);
    expect(after[slot]?.id).toBe(survey.id);
    expect(after).toHaveLength(JOB_TUNING.boardSize);
    expect(new Set(after.map(({ type }) => type)).size).toBe(after.length);
    expect(book.tasks[1]).toBeUndefined();
  });

  it("replaces a survey offer once its landmark's chart has sold, and never offers one", () => {
    const station = firstStation();
    const book = emptyBook();
    const board = stationBoard(context(), book, station);
    const survey = board.find(({ type }) => type === "survey")!;
    const slot = board.indexOf(survey);
    // A landmark pays once: its sold chart leaves no survey to pay.
    const sold = stationBoard(context(1, [survey.target.id], []), book, station);
    expect(sold[slot]?.id).not.toBe(survey.id);
    expect(sold.some(({ target }) => target.id === survey.target.id)).toBe(false);
    const charted = landmarkSites({}, 1).map(({ id }) => id);
    const fresh = stationBoard(context(1, charted, []), emptyBook(), station);
    expect(fresh.some(({ type }) => type === "survey")).toBe(false);
  });

  it("keeps the seeded delivery and reward after a depleted survey pool", () => {
    const station = firstStation();
    const made = 5;
    const stream = `job:1:${station.id}`;
    expect(random.shuffled(random.randomStream(made, stream), JOB_TYPES)).toEqual([
      "survey",
      "delivery",
      "rescue",
      "search",
    ]);
    const charted = landmarkSites({}, 1).map(({ id }) => id);
    const outpost = { id: "growers", x: station.x + 4000, y: station.y };
    const next = random.randomStream(made, stream);
    const draw = vi.fn(next);
    const streams = vi.spyOn(random, "randomStream").mockReturnValueOnce(draw);
    try {
      const board = stationBoard(
        { ...context(1, charted, []), outposts: [outpost] },
        emptyBook(made),
        station,
      );
      expect(streams).toHaveBeenNthCalledWith(1, made, stream);
      expect(board[0]).toEqual({
        id: "job:5",
        item: "seeds",
        reward: 40,
        rewardIsFinal: true,
        station: station.id,
        target: outpost,
        type: "delivery",
      });
      // Three shuffle draws, then the empty survey, delivery item and reward.
      expect(draw).toHaveBeenCalledTimes(6);
      expect(next()).toBe(0.8035436521749943);
    } finally {
      streams.mockRestore();
    }
  });

  it("hold one job per galaxy, refuse others while held and return a dropped job", () => {
    const station = firstStation();
    const book = emptyBook();
    const [first, second] = stationBoard(context(), book, station);
    expect(acceptJob(1, station.id, first!.id, book)).toBe("accepted");
    expect(acceptJob(1, station.id, second!.id, book)).toBe("busy");
    expect(dropJob(1, book)).toBe(true);
    expect(stationBoard(context(), book, station)[0]).toEqual(first);
    expect(acceptJob(1, station.id, second!.id, book)).toBe("accepted");
  });

  it("recreates an absent issuing offer without carrying held progress back to the board", () => {
    const station = firstStation();
    const book = emptyBook();
    const offer = stationBoard(context(), book, station)[0]!;
    expect(acceptJob(1, station.id, offer.id, book)).toBe("accepted");
    Object.assign(book.tasks[1]!, { carrying: true, entered: true });
    delete book.jobs.boards[1];
    expect(dropJob(1, book)).toBe(true);
    expect(book.jobs.boards[1]?.[station.id]).toEqual([offer]);
  });

  it("uses wrapped clearance and seeded order for search leads across the seam", () => {
    const seed = 125;
    const site = { id: "poi:1:0,-1:0", x: 0, y: 0 };
    const next = random.randomStream(seed, `lead:${site.id}`);
    const { max, min } = JOB_TUNING.search;
    const offsets = Array.from({ length: 24 }, () => {
      const reach = min + next() * (max - min);
      const angle = next() * Math.PI * 2;
      return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    });
    const station = {
      ...firstStation(),
      x: Math.sign(offsets[0]!.x) * (GALAXY_SIDE / 2 - 1),
      y: 0,
    };
    const centres = offsets.map((offset) => ({ x: station.x + offset.x, y: station.y + offset.y }));
    const wrapped = centres.map((point) => wrapPoint(GALAXY_SIDE, point));
    expect(Math.abs(centres[0]!.x)).toBeGreaterThan(GALAXY_SIDE / 2);
    const world = { worldSide: GALAXY_SIDE };
    expect(centres.map((point, index) => worldDistance(world, point, wrapped[index]!))).toEqual(
      Array(24).fill(0),
    );

    const blocked = explorationLeadOffer(
      world,
      { ...context(), hostiles: wrapped },
      seed,
      station,
      site,
      "search",
    );
    expect(blocked?.target).toEqual({ id: "", ...wrapped[0]! });

    const firstClear = wrapped.find(
      (point) => worldDistance(world, point, wrapped[0]!) >= JOB_TUNING.hostileClearance,
    )!;
    expect(firstClear).toBeDefined();
    expect(firstClear).not.toEqual(wrapped[0]);
    const clear = explorationLeadOffer(
      world,
      { ...context(), hostiles: [wrapped[0]!] },
      seed,
      station,
      site,
      "search",
      "scan",
    );
    expect(clear?.target).toEqual({ id: "", ...firstClear });
  });

  it("still omits ordinary board Search jobs and rescues when every centre is blocked", () => {
    const station = firstStation();
    const hostiles = Array.from({ length: 225 }, (_, index) => ({
      x: station.x + ((index % 15) - 7) * 1_000,
      y: station.y + (Math.floor(index / 15) - 7) * 1_000,
    }));
    const ordinary = stationBoard({ ...context(), hostiles }, emptyBook(), station);
    expect(ordinary.some(({ type }) => type === "survey")).toBe(true);
    expect(ordinary.some(({ type }) => type === "search" || type === "rescue")).toBe(false);
  });

  it("keeps one untaken lead beyond the ordinary board and restores a dropped lead", () => {
    const station = firstStation();
    const book = emptyBook();
    const contextAt = context();
    const board = stationBoard(contextAt, book, station);
    const craft = { id: "poi:1:0,0:0", x: station.x + 1800, y: station.y };
    const first = explorationLeadOffer({}, contextAt, 173, station, craft, "rescue")!;
    const second = explorationLeadOffer(
      {},
      contextAt,
      173,
      station,
      { ...craft, id: "poi:1:1,0:0" },
      "rescue",
    )!;
    expect(first.target).toEqual({ id: "", x: craft.x, y: craft.y });
    expect(
      explorationLeadOffer({}, { ...contextAt, hostiles: [craft] }, 173, station, craft, "rescue"),
    ).toBeNull();
    postExplorationLead(1, book, first);
    postExplorationLead(1, book, second);
    expect(stationBoard(contextAt, book, station)).toEqual([...board, second]);
    expect(acceptJob(1, station.id, second.id, book)).toBe("accepted");
    postExplorationLead(1, book, first);
    rerollBoards(1, book);
    expect(book.jobs.boards[1]![station.id]).toEqual([second, first]);
    expect(dropJob(1, book)).toBe(true);
    expect(book.jobs.boards[1]![station.id]).toEqual([second]);
    expect(acceptJob(1, station.id, second.id, book)).toBe("accepted");
    expect(completeJob(contextAt, station, book)).toBe(second.reward);
    expect(book.jobs.boards[1]![station.id]).toEqual([]);
  });

  it("refill a completed job's slot from the pool and pay its reward", () => {
    const station = firstStation();
    const book = emptyBook();
    const board = stationBoard(context(), book, station);
    const taken = board[1]!;
    acceptJob(1, station.id, taken.id, book);
    expect(completeJob(context(), station, book)).toBe(taken.reward);
    expect(book.tasks[1]).toBeUndefined();
    const after = stationBoard(context(), book, station);
    expect(after).toHaveLength(3);
    expect(after[1]!.id).not.toBe(taken.id);
    expect(after[0]).toEqual(board[0]);
  });
});

describe("tow handling", () => {
  it("pulls the craft only while the 80 unit line is taut", () => {
    const tow = { x: 50, y: 0 };
    pullTow({ x: 0, y: 0 }, tow);
    expect(tow).toEqual({ x: 50, y: 0 });
    pullTow({ x: -100, y: 0 }, tow);
    expect(tow.x).toBeCloseTo(-20);
    expect(tow.y).toBeCloseTo(0);
  });

  it("scales Ada's current handling: top speed 0.65, speed changes 2, turns 1.5", () => {
    const physics = shipTuning(ECONOMY, CONTENT, newGameState().economy.levels).physics;
    expect(towing({}, physics)).toBe(physics);
    expect(towing({ tow: { x: 0, y: 0 } }, physics)).toEqual({
      ...physics,
      accelerationSeconds: physics.accelerationSeconds * 2,
      brakingSeconds: physics.brakingSeconds * 2,
      maxSpeed: physics.maxSpeed * 0.65,
      turnSeconds: physics.turnSeconds * 1.5,
    });
    // The base engine's 175 tows at 113.75.
    expect(towing({ tow: { x: 0, y: 0 } }, physics).maxSpeed).toBeCloseTo(113.75, 9);
  });

  it("slows a flight with a craft in tow", () => {
    const run = (tow: boolean) => {
      const { flight, model } = docked();
      model.state.docked = null;
      flight.player = { x: 0, y: 0 };
      // Each launch draws a random flight seed, so scenery near the origin could slow either
      // run; clear space leaves the tow as the only difference.
      flight.objects = [];
      flight.shots = [];
      if (tow) {
        flight.tow = { x: 0, y: 0 };
      }
      for (let step = 0; step < 120; step++) {
        stepFlight(CONTENT, 1 / 60, { ...idle, move: { x: 1, y: 0 } }, flight);
        flight.dangerFor = 0;
      }
      return Math.hypot(flight.velocity.x, flight.velocity.y);
    };
    expect(run(true)).toBeLessThan(run(false) * 0.66);
  });
});

describe("jobs in play", () => {
  it("continues a paid chart receipt with its icon and clears it when dismissed", () => {
    const { model, station } = docked();
    const site = landmarkSites({}, 1)[0]!;
    Object.assign(model.state.progress[1], { charted: [site.id], unsoldCharts: [site.id] });
    model.undock();
    flyTo(model, { x: station.x + 100, y: station.y });
    const before = model.state.economy.stardust;
    expect(model.contextAction).toBe("dock");
    model.interact();
    const amount = chartPrice({}, 1, site.id);
    const text = `Charts sold: +${amount} Stardust`;
    expect(model.state.economy.stardust).toBe(before + amount);
    expect(model.state.notice).toBe(text);
    expect(model.noticeInlineText).toEqual({
      icons: [{ end: text.length, icon: "stardust", start: "Charts sold: ".length }],
      text,
    });
    expect(model.saveDocument().notice).toBe(text);
    const restored = relaunch(CONTENT, model.save());
    expect(restored.noticeInlineText).toEqual(model.noticeInlineText);
    expect(restored.state.economy.stardust).toBe(before + amount);
    expect(restored.dockedNotice?.text).toEqual(model.noticeInlineText);
    restored.undock();
    expect(restored.textNoticeOpacity).toBe(0);
    flyTo(restored, { x: station.x + 100, y: station.y });
    restored.interact();
    expect(restored.state.economy.stardust).toBe(before + amount);
    model.dismissNotice();
    expect(model.noticeInlineText).toBeUndefined();
    model.undock();
    model.interact();
    expect(model.state.economy.stardust).toBe(before + amount);
    expect(model.noticeInlineText).toBeUndefined();
  });

  it("forgets only a successfully dropped search's synthetic marker without a render read", () => {
    const { flight, model } = docked();
    const held = take(model, "search");
    const store = markerKnowledgeStore(
      model.state.progress[1],
      flight,
      (id) => id === held.target.id,
    );
    const id = `job:${held.id}`;
    store.set(id, "sensed");
    store.set(held.target.id, "identified");
    const money = model.state.economy.stardust;
    expect(model.saveDocument().flight?.markerActors?.knowledge).toEqual({
      [id]: "sensed",
    });
    expect(model.dropJob()).toBe(true);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(store.get(id)).toBeUndefined();
    expect(model.saveDocument().flight?.markerActors?.knowledge).toEqual({});
    expect(model.saveDocument().progress[1].markerKnowledge).toEqual({
      [held.target.id]: "identified",
    });
    expect(model.state.economy.stardust).toBe(money);
    expect(model.dropJob()).toBe(false);
    expect(store.get(held.target.id)).toBe("identified");
  });

  it("does not forget matching flight knowledge when dropping another galaxy's task", () => {
    const { flight, model } = docked();
    const held = take(model, "search");
    model.state.tasks[3] = { ...held, id: "other-galaxy-job" };
    const store = markerKnowledgeStore(model.state.progress[1], flight, () => false);
    const id = "job:other-galaxy-job";
    store.set(id, "identified");
    const tracked = `job:1:${held.id}`;
    expect(model.trackQuest(tracked)).toBe(true);
    model.state.selectedGalaxy = 3;
    expect(model.dropJob()).toBe(true);
    expect(model.state.tasks[1]?.id).toBe(held.id);
    expect(store.get(id)).toBe("identified");
    expect(flight.track).toEqual({ id: tracked, kind: "quest" });
  });

  it("shows the held job first on other stations' boards and drops it back to its issuer", () => {
    const { model } = docked();
    const issuerRows = model.jobBoard();
    const held = take(model, "survey");
    const flight = model.state.flight!;
    const sites = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 30_000, {
      x: 0,
      y: 0,
    }).filter(({ id }) => id !== held.station);
    expect(sites.length).toBeGreaterThan(1);
    for (const site of sites) {
      ensureStation(CONTENT, site.id, model.state.flight!);
      model.state.docked = site.id;
      expect(model.stationServices).toMatchObject({ heldTask: true, jobs: true });
      const rows = model.jobBoard();
      expect(rows[0]).toMatchObject({
        dropWarning: `If you drop this job, you can only accept it again at ${stationDisplayName(held.station)}.`,
        id: held.id,
        state: "held",
        stationNotice: `Accepted at ${stationDisplayName(held.station)}`,
      });
      expect(rows.length).toBeGreaterThan(1);
      expect(rows.slice(1).every(({ state }) => state === "busy")).toBe(true);
      expect(model.acceptJob(rows[1]!.id)).toBe("busy");
      expect(model.jobObjective).toBe(model.jobText(held).title);
    }
    const visiting = sites.at(-1)!;
    expect(model.trackedQuest).toBe(taskQuestId(1, held));
    expect(model.dropJob()).toBe(true);
    expect(model.trackedQuest).toBeNull();
    const rows = model.jobBoard();
    expect(rows[0]).toMatchObject({
      id: held.id,
      state: "dropped",
      stationNotice: `Dropped · Available at ${stationDisplayName(held.station)}`,
    });
    expect(rows[0]).not.toHaveProperty("dropWarning");
    expect(rows.slice(1).every(({ state }) => state === "offer")).toBe(true);
    expect(model.jobBoard()).toEqual(rows);
    expect(model.acceptJob(held.id)).toBe("missing");
    expect(model.state.jobs.boards[1]?.[held.station]).toContainEqual(
      expect.objectContaining({ id: held.id }),
    );

    model.undock();
    expect(model.jobBoard()).toEqual([]);
    model.state.progress[1].stations.push(visiting.id);
    flight.player = { x: visiting.x + 100, y: visiting.y };
    calm(flight);
    model.state.dialogue = null;
    expect(model.contextAction).toBe("dock");
    model.interact();
    expect(model.state.docked).toBe(visiting.id);
    expect(model.jobBoard().some(({ id }) => id === held.id)).toBe(false);

    model.undock();
    model.state.docked = held.station;
    expect(model.jobBoard()).toEqual(issuerRows);
    expect(model.acceptJob(held.id)).toBe("accepted");
    const local = model.jobBoard().find(({ id }) => id === held.id)!;
    expect(local).not.toHaveProperty("dropWarning");
    expect(local).not.toHaveProperty("stationNotice");
    expect(model.dropJob()).toBe(true);
    expect(model.jobBoard()).toEqual(issuerRows);
  });

  it("complete a survey on charting its landmark: notice, reward, refill and a lore line", () => {
    const { model } = docked();
    model.state.achievements.jobs = 9;
    const held = take(model, "survey");
    Object.assign(model.state.progress[1], { introduced: true, stage: 1 });
    expect(model.state.progress[1].lastCompletedStationJob).toBeUndefined();
    expect(model.trackQuest(`job:1:${held.id}`)).toBe(true);
    const stardust = model.state.economy.stardust;
    expectJobIndicatorRange(model, held.target);
    flyTo(model, held.target);
    expect(model.state.progress[1].charted).not.toContain(held.target.id);
    model.interact();
    expect(model.state.progress[1].charted).toContain(held.target.id);
    // Charting and the completed job count toward Astra's Atlas and Helping Hand.
    expect(model.state.achievements.charted[1]).toEqual([held.target.id]);
    expect(model.state.achievements.jobs).toBe(10);
    expect(model.state.achievements.unlocked).toContain("reliableHand");
    expect(model.state.progress[1].lastCompletedStationJob).toBe("survey");
    expect(model.state.achievements.unlocked).toContain("helpingHand");
    expect(model.state.tasks[1]).toBeUndefined();
    // The tracked survey ended with no next objective: nothing is tracked.
    expect(model.trackedQuest).toBeNull();
    expect(model.state.flight!.track).toBeUndefined();
    expect(model.state.economy.stardust).toBe(stardust + held.reward);
    expect(model.state.notice).toBe(`Job complete: +${held.reward} Stardust`);
    // Keep the scan receipt while the independent badge carries the reward.
    expect(model.conversation?.text).toMatch(/^Scan complete:/u);
    const completionText = model.state.notice;
    expect(model.drainCompletionCues(model.state.flight)).toEqual([
      { amount: held.reward, kind: "job" },
    ]);
    model.dismissConversation();
    expect(model.conversation?.text).not.toBe(completionText);
    expect(model.textNoticeOpacity).toBe(0);
    const board = model.state.jobs.boards[1]![held.station]!;
    expect(board).toHaveLength(3);
    expect(board.some(({ id }) => id === held.id)).toBe(false);
    const heard = listen(model, held.target, 120, "jobLore:1:0");
    expect(heard).toContain("jobLore:1:0");
    const discovery = heard.findIndex((instance) =>
      /^poi:1:(?:namedLandmark|generatedLandmark):/u.test(instance),
    );
    expect(discovery).toBeGreaterThanOrEqual(0);
    expect(discovery).toBeLessThan(heard.indexOf("jobLore:1:0"));
  });

  it("mark the job's target on the Map and show charted landmarks there by name", () => {
    const { model } = docked();
    const held = take(model, "survey");
    const title = model.jobObjective!;
    const site = landmarkSites({}, 1).find(({ id }) => id === held.target.id)!;
    // Surveys name their landmark.
    expect(title).toBe(`Chart the ${landmarkLabel((key) => label(key), site)}`);
    // The survey step names its landmark, so the Map shows it uncharted with its real icon.
    expect(model.map?.places.find(({ job }) => job)).toMatchObject({
      id: site.id,
      kind: "landmark",
      label: landmarkLabel((key) => label(key), site),
      symbol: site.kind,
      travel: false,
      x: site.x,
      y: site.y,
    });
    const before = model.map!.mapped;
    flyTo(model, site);
    model.interact();
    const charted = model.map!.places.find(({ id }) => id === site.id)!;
    expect(charted).toMatchObject({ job: false, kind: "landmark", travel: false });
    expect(charted.label).toBe(landmarkLabel((key) => label(key), site));
    expect(model.map!.places.some(({ job }) => job)).toBe(false);
    expect(model.map!.mapped).toBeGreaterThanOrEqual(before);
  });

  it("mark a delivery's station on the Map once known, and show the Job line's objective", () => {
    const { model, station } = docked();
    model.state.progress[1].stations.push(station.id);
    model.state.tasks[1] = {
      carrying: false,
      id: "job:map",
      item: "seeds",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: station.id,
      target: { id: "growers", x: 0, y: 0 },
      type: "delivery",
    };
    model.undock();
    // Without the item, Ada goes back to the issuing station, which the Map marks.
    expect(model.map?.places.find(({ id }) => id === station.id)?.job).toBe(true);
    expect(model.jobObjective).toBe("Deliver seeds to Growers' Outpost");
  });

  it("tow a rescue: Tow within 150, Travel refused, the tow saved and returned on Return home", () => {
    const { model, station } = docked();
    model.state.progress[1].stations.push(station.id);
    const held = take(model, "rescue");
    const flight = model.state.flight!;
    flyTo(model, { x: held.target.x + 151, y: held.target.y });
    expect(model.contextLabel).not.toBe("Tow");
    flyTo(model, { x: held.target.x + 100, y: held.target.y });
    expect(model.contextAction).toBe("tow");
    expect(model.contextLabel).toBe("Tow");
    flyTo(model, { x: held.target.x + 100, y: held.target.y }, use);
    expect(flight.tow).toEqual({ x: held.target.x, y: held.target.y });
    expect(model.towing).toBe(true);
    expect(model.state.dialogue?.context).toBe("tow");
    model.choose("continue");
    expect(model.jobScenery).toMatchObject({ craft: flight.tow, towing: true });
    // Out of danger, so towing alone refuses Travel.
    flight.dangerFor = 0;
    model.state.economy.stardust = 50;
    const before = { ...flight.player };
    expect(model.canTeleport(station.id)).toBe(false);
    expect(model.teleport(station.id)).toBe(false);
    expect(flight.player).toEqual(before);
    expect(model.state.economy.stardust).toBe(50);
    expect(REFUSAL_LINES.towing).toContain(model.state.notice);
    expect(distance(flight.player, held.target)).toBeLessThan(200);
    // Closing the game resumes the tow exactly.
    expect(relaunch(CONTENT, model.save()).state.flight!.tow).toEqual(flight.tow);
    flight.dangerFor = 0;
    model.returnHome();
    expect(model.state.flight).toBeNull();
    expect(model.state.tasks[1]).toEqual(held);
    model.startGalaxy(1);
    expect(model.jobScenery).toMatchObject({
      craft: { x: held.target.x, y: held.target.y },
      towing: false,
    });
    flyTo(model, held.target);
    expect(model.useTarget).toEqual({ action: "tow", id: held.target.id || `job:${held.id}` });
  });

  it("launch a mid-flight save on the start screen; Continue resumes that flight exactly", () => {
    const { model, station } = docked();
    model.state.progress[1].stations.push(station.id);
    const held = take(model, "rescue");
    flyTo(model, { x: held.target.x + 100, y: held.target.y }, use);
    const flight = model.state.flight!;
    expect(flight.tow).not.toBeNull();
    flight.dangerFor = 4;
    expect(model.inDanger).toBe(true);
    model.state.notice = "Unavailable while towing.";
    const saved = model.save();
    const launched = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    expect(launched.screen).toBe("start");
    // The flight's notice waits with it.
    expect(launched.state.notice).toBe("");
    // Nothing in flight runs behind the start screen, and the save stays as it was.
    launched.step(1, { ...idle, move: { x: 1, y: 0 } });
    expect(launched.conversation).toBeNull();
    expect(launched.save()).toBe(saved);
    launched.continueGame();
    expect(launched.screen).toBe("space");
    expect(launched.state).toEqual(JSON.parse(saved));
    expect(launched.state.selectedGalaxy).toBe(1);
    expect(launched.state.flight!.player).toEqual(flight.player);
    expect(launched.state.flight!.tow).toEqual(flight.tow);
    expect(launched.towing).toBe(true);
    expect(launched.inDanger).toBe(true);
    expect(launched.state.notice).toBe("Unavailable while towing.");
    // Restart from that start screen clears the held flight with the rest of the story.
    const restarted = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, saved);
    restarted.restart();
    expect(restarted.screen).toBe("start");
    expect(JSON.parse(restarted.save())).toMatchObject({
      flight: null,
      mode: "home",
      notice: "",
      started: false,
      tasks: {},
    });
  });

  it("keeps the named rescue instruction across Continue during the tow acknowledgement", () => {
    const { model, station } = docked();
    model.state.progress[1].stations.push(station.id);
    const held = take(model, "rescue");
    flyTo(model, held.target, use);
    expect(model.state.dialogue?.context).toBe("tow");
    expect(model.conversation).toBeNull();

    const resumed = relaunch(CONTENT, model.save());
    const flight = resumed.state.flight!;
    expect(resumed.state.dialogue?.context).toBe("tow");
    expect(resumed.conversation).toBeNull();
    expect(flight.taskGuidance?.pending).toHaveLength(1);
    const task = structuredClone(resumed.state.tasks[1]);
    const tracked = flight.track;
    const stardust = resumed.state.economy.stardust;
    calm(flight);

    resumed.choose("continue");
    resumed.step(0.05, idle);
    const item = carriedItemName(held.item).toLowerCase();
    const destination = stationDisplayName(station.id);
    const instruction = `Let’s tow the ${item} to ${destination}. Use Deliver when we get there.`;
    expect(resumed.conversation).toMatchObject({
      quest: { category: "job" },
      speaker: "astra",
      text: instruction,
    });
    const key = resumed.conversation!.key;
    expect(flight.taskGuidance?.pending).toEqual([]);
    expect(resumed.useView).toBeUndefined();
    resumed.interact();
    resumed.step(0.05, idle);
    expect(resumed.conversation?.key).toBe(key);

    const after = relaunch(CONTENT, resumed.save());
    const afterFlight = after.state.flight!;
    calm(afterFlight);
    after.step(0.05, idle);
    expect(after.conversation?.text).not.toBe(instruction);
    expect(after.useView).toBeUndefined();
    after.interact();
    after.step(0.05, idle);
    expect(after.conversation?.text).not.toBe(instruction);
    expect(afterFlight.tow).toEqual(flight.tow);
    expect(afterFlight.track).toEqual(tracked);
    expect(after.state.tasks[1]).toEqual(task);
    expect(after.state.economy.stardust).toBe(stardust);
    expect(after.drainRescueHandoffs()).toEqual([]);
  });

  it("offers Deliver only with both ranges and pays once across Continue", () => {
    const { model, station } = docked();
    const held = take(model, "rescue");
    const flight = model.state.flight!;
    flyTo(model, held.target, use);
    model.choose("continue");
    expect(flight.tow).toBeDefined();
    ensureStation(CONTENT, station.id, flight);
    const stardust = model.state.economy.stardust;
    const talkRange = CONTENT.tuning.talkRange;
    const towRange = JOB_TUNING.tow.complete;
    const at = (offset: number) => ({ x: station.x + offset, y: station.y });

    flight.player = at(talkRange - 1);
    flight.tow = at(towRange - 1);
    expect(model.contextAction).not.toBe("deliver");
    model.state.progress[1].stations.push(station.id);

    flight.player = at(talkRange + 1);
    expect(model.contextAction).not.toBe("deliver");
    model.interact();
    expect(model.state.economy.stardust).toBe(stardust);
    flight.player = at(talkRange - 1);
    flight.tow = at(towRange + 1);
    expect(model.useTarget).toEqual({ action: "dock", id: station.id });

    flight.tow = at(towRange - 1);
    expect(model.useTarget).toEqual({ action: "deliver", id: station.id });
    flyTo(model, station);
    expect(model.state.tasks[1]?.id).toBe(held.id);
    expect(model.towing).toBe(true);
    expect(model.drainRescueHandoffs()).toEqual([]);
    expect(model.state.economy.stardust).toBe(stardust);

    const resumed = relaunch(CONTENT, model.save());
    const pending = resumed.state.flight!;
    const departure = { ...pending.tow! };
    expect(pending.tow).toEqual(flight.tow);
    expect(resumed.useTarget).toEqual({ action: "deliver", id: station.id });
    expect(resumed.contextLabel).toBe("Deliver");
    resumed.interact();
    const reward = held.reward;
    expect(resumed.state.tasks[1]).toBeUndefined();
    expect(pending.tow).toBeUndefined();
    expect(resumed.state.economy.stardust).toBe(stardust + reward);
    expect(resumed.state.dialogue).toBeNull();
    expect(resumed.useTarget).toEqual({ action: "dock", id: station.id });

    const received = relaunch(CONTENT, resumed.save());
    expect(received.state.tasks[1]).toBeUndefined();
    expect(received.state.flight!.tow).toBeUndefined();
    expect(received.useTarget).toEqual({ action: "dock", id: station.id });
    received.interact();
    expect(received.state.docked).toBe(station.id);
    expect(received.state.economy.stardust).toBe(stardust + reward);
    expect(received.drainRescueHandoffs()).toEqual([]);

    expect(resumed.drainRescueHandoffs()).toEqual([
      {
        contact: {
          name: stationKeeperPersonalName({}, 1, station.id),
          portrait: worldStationKeeper(flightStationContext(flight), ECONOMY, 1, station.id)?.key,
          speaker: "station",
        },
        craft: { ...departure, id: held.target.id || `job:${held.id}`, item: held.item },
        galaxy: 1,
        onReceiptFinished: expect.any(Function),
        quest: {
          icon: { jobType: "rescue", symbol: "job" },
          id: taskQuestId(1, held),
          itemText: held.item.replace(/^(?:an?) /u, "the "),
          name: expect.any(String),
        },
        recipient: { id: station.id, x: station.x, y: station.y },
        reward: { amount: reward, kind: "stardust" },
      },
    ]);
    expect(resumed.drainRescueHandoffs()).toEqual([]);
  });

  it("offers and delivers to the same known outpost across the world seam", () => {
    const { flight, model } = docked();
    const held = take(model, "rescue");
    const outpost = ensureDestination(CONTENT, "growers", flight);
    calm(flight);
    outpost.x = -GALAXY_SIDE / 2 + 20;
    outpost.y = 0;
    flight.player = { x: GALAXY_SIDE / 2 - 130, y: 0 };
    flight.tow = { x: GALAXY_SIDE / 2 - 380, y: 0 };

    expect(model.contextAction).not.toBe("deliver");
    model.state.progress[1].known.push(outpost.id);
    expect(model.useTarget).toEqual({ action: "deliver", id: outpost.id });
    expect(model.useView).toEqual({
      action: "deliver",
      glyph: "deliver",
      label: "Deliver",
      targetId: outpost.id,
    });
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.drainRescueHandoffs()).toMatchObject([
      {
        contact: { name: "Grower", speaker: "grower" },
        craft: { x: GALAXY_SIDE / 2 - 380, y: 0 },
        quest: { id: taskQuestId(1, held) },
        recipient: { id: outpost.id, x: outpost.x, y: outpost.y },
        reward: { amount: held.reward },
      },
    ]);
  });

  it("drops a paid rescue's undrained handoff when its flight ends", () => {
    const { flight, model } = docked();
    take(model, "rescue");
    const outpost = ensureDestination(CONTENT, "growers", flight);
    calm(flight);
    model.state.progress[1].known.push(outpost.id);
    flight.player = { x: outpost.x + 20, y: outpost.y };
    flight.tow = { x: outpost.x + 60, y: outpost.y };
    expect(model.useTarget).toEqual({ action: "deliver", id: outpost.id });
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    model.returnHome();
    expect(model.state.flight).toBeNull();
    expect(model.drainRescueHandoffs()).toEqual([]);
  });

  it("find a lost item: the area's indicator shows outside it and contact collects the item", () => {
    const { model } = docked();
    const held = take(model, "search");
    const spot = held.spot!;
    expectJobIndicatorRange(model, { ...held.target, id: `job:${held.id}` });
    expect(model.jobScenery.area).toEqual({ radius: 900, x: held.target.x, y: held.target.y });
    // The far side of the area from the item, so nothing is collected on entry.
    const away = Math.atan2(held.target.y - spot.y, held.target.x - spot.x);
    flyTo(model, {
      x: held.target.x + Math.cos(away) * 899,
      y: held.target.y + Math.sin(away) * 899,
    });
    expect((model.state.tasks[1] as HeldJob | undefined)?.entered).toBe(true);
    expect(model.indicatorTargets.some(({ kind }) => kind === "job")).toBe(false);
    flyTo(model, { x: spot.x + 161, y: spot.y });
    expect(model.jobScenery.glint).toBeNull();
    flyTo(model, { x: spot.x + 150, y: spot.y });
    expect(model.jobScenery.glint).toEqual({ ...spot, id: `job:${held.id}` });
    const stardust = model.state.economy.stardust;
    const feedback = new ModelFeedback();
    feedback.baseline(model.state);
    flyTo(model, spot);
    expect(feedback.observe(Infinity, model.state, model.flightEvents)).toContain("pickup");
    expect(feedback.pulses.filter(({ kind }) => kind === "pickup")).toHaveLength(1);
    expect(model.state.tasks[1]).toBeUndefined();
    // Collected at contact, with the event the view zips its glint into the ship from.
    expect(model.flightEvents).toContainEqual({
      id: "hunt-glint",
      lostItem: true,
      type: "collected",
      x: spot.x,
      y: spot.y,
    });
    expect(model.state.economy.stardust).toBe(stardust + held.reward);
  });

  it.each([
    [1, 60, 150],
    [2, 90, 175],
    [3, 120, 200],
  ])(
    "pulls a lost item at tractor level %i from within %i at %i a second, as every pickup",
    (level, radius, speed) => {
      const { model } = docked();
      const held = take(model, "search");
      const spot = { ...held.spot! };
      model.state.flight!.levels = { ...noLevels(), tractor: level };
      flyTo(model, { x: spot.x + radius - 1, y: spot.y });
      const moved = (model.state.tasks[1] as HeldJob).spot!;
      expect(moved.x).toBeCloseTo(spot.x + speed * 0.05, 6);
      expect(moved.y).toBeCloseTo(spot.y, 9);
      // Just outside the pull radius it stays put.
      const still = { ...moved };
      flyTo(model, { x: still.x + radius + 1, y: still.y });
      expect((model.state.tasks[1] as HeldJob).spot).toEqual(still);
    },
  );

  it("deliver to a station with Use before Dock, and replace a lost item on docking at the issuing station", () => {
    const { model, station } = docked();
    const target = worldStationsNear(
      flightStationContext(model.state.flight!),
      ECONOMY,
      1,
      20_000,
      station,
    ).find(({ id }) => id !== station.id)!;
    model.state.tasks[1] = {
      carrying: true,
      id: "job:test",
      item: "seeds",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: station.id,
      target: { id: target.id, x: target.x, y: target.y },
      type: "delivery",
    };
    model.undock();
    expect(model.jobObjective).toBe(`Deliver seeds to ${stationDisplayName(target.id)}`);
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    // The item stays aboard with the job (rules.md "What each event keeps"), so the indicator
    // marks the destination.
    expect(model.state.tasks[1]?.carrying).toBe(true);
    model.startGalaxy(1);
    expectJobIndicatorRange(model, target);
    (model.state.tasks[1] as HeldJob).carrying = false;
    const reach = (site: Vec & { id: string }) => {
      ensureStation(CONTENT, site.id, model.state.flight!);
      flyTo(model, { x: site.x + 100, y: site.y });
    };
    // Docking at the issuing station replaces the lost item.
    reach(station);
    expect(model.contextAction).toBe("dock");
    expect(model.useView).toEqual({
      action: "dock",
      glyph: "dock",
      label: "Dock",
      targetId: station.id,
    });
    model.interact();
    expect(model.state.docked).toBe(station.id);
    expect(model.state.tasks[1]?.carrying).toBe(true);
    model.undock();
    // At the target, Use delivers before Dock.
    const stardust = model.state.economy.stardust;
    reach(target);
    expect(model.contextAction).toBe("deliver");
    model.interact();
    expect(model.state.docked).toBeNull();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBe(stardust + 15);
    expect(model.state.dialogue?.context).toBe("deliver");
    const serialized = model.save();
    const resumed = relaunch(CONTENT, serialized);
    const panel = resumed.state.dialogue!;
    expect(typeof panel.text).toBe("string");
    expect(interactionCopy(1, panel).lines[0]?.inlineText).toEqual(model.noticeInlineText);
    expect(resumed.state.economy.stardust).toBe(model.state.economy.stardust);
    expect(resumed.state.tasks[1]).toBeUndefined();
    model.choose("continue");
    expect(model.contextAction).toBe("dock");
  });

  it("report the towed craft, then a carried item, as what Ada has aboard", () => {
    const { model } = docked();
    const held = take(model, "rescue");
    expect(model.aboard).toBeNull();
    model.state.flight!.tow = { x: 1, y: 2 };
    expect(model.aboard).toEqual({ kind: "towing", name: carriedItemName(held.item) });
    expect(model.ship.aboard).toEqual(model.aboard);
    delete model.state.flight!.tow;
    (model.state.tasks[1] as HeldJob).carrying = true;
    expect(model.aboard).toEqual({ kind: "carrying", name: carriedItemName(held.item) });
    expect(model.aboard?.name).toMatch(/^[A-Z]/u);
    model.returnHome();
    expect(model.aboard).toBeNull();
  });

  it("give the Ship card the flight's ore, the levels, holodisks and owned weapons in HUD order", () => {
    const { model } = docked();
    model.state.flight!.cargo = 7;
    model.state.progress[1].holodisk = true;
    const ship = model.ship;
    expect(ship).toMatchObject({
      engine: 1,
      holodisks: 1,
      ore: 7,
      shield: 1,
      stardust: model.state.economy.stardust,
      tractor: 1,
    });
    expect(ship.weapons.map(({ id }) => id)).toEqual(model.weapons().map(({ id }) => id));
    expect(ship.weapons[0]).toEqual({ ammo: null, id: "laser", level: 1 });
  });

  it("restore saved jobs, charted landmarks and the tow, and reject invalid ones", () => {
    const { model } = docked();
    take(model, "rescue");
    model.state.progress[1].charted.push(landmarkSites({}, 1)[0]!.id);
    model.state.flight!.tow = { x: 1, y: 2 };
    const saved = JSON.parse(model.save()) as ReturnType<typeof newGameState>;
    expect(restoreSave(saved)).toEqual(model.state);
    const badLandmark = structuredClone(saved);
    badLandmark.progress[1].charted = ["landmark:1:nowhere"];
    expect(restoreSave(badLandmark)).toBeNull();
    const badJob = structuredClone(saved);
    (badJob.tasks[1] as HeldJob).station = "station:nowhere";
    expect(restoreSave(badJob)).toBeNull();
  });
});

describe("search guidance", () => {
  const { radius } = JOB_TUNING.search;
  /** A point at distance from the ring's centre, on the side away from the lost item. */
  function ringPoint(held: HeldJob, distance: number): Vec {
    const spot = held.spot!;
    const away = Math.atan2(held.target.y - spot.y, held.target.x - spot.x);
    return {
      x: held.target.x + Math.cos(away) * distance,
      y: held.target.y + Math.sin(away) * distance,
    };
  }

  it("keeps a saved sensed item and its direct point pin off the map and flight markers", () => {
    const { model } = docked();
    const held = take(model, "search");
    const id = `job:${held.id}`;
    const flight = model.state.flight!;
    flight.track = { id, kind: "point" };
    flight.player = { x: held.spot!.x + 300, y: held.spot!.y };
    model.state.progress[1].markerKnowledge = { [id]: "sensed" };
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.flight!.track).toBeUndefined();
    expect(resumed.map?.searchArea).toEqual({ radius, x: held.target.x, y: held.target.y });
    expect(resumed.map?.places.find((marker) => marker.id === id)).toMatchObject({
      x: held.target.x,
      y: held.target.y,
    });
    expect(resumed.targetMarkers(GAME_AREA).map((marker) => marker.id)).not.toContain(id);
  });

  it("normalizes saved Search jobs and cue history while keeping the tracked job's identity", () => {
    const { model } = docked();
    const held = take(model, "search");
    const quest = taskQuestId(1, held);
    const approach = `guidance:searchApproach:1:${held.id}`;
    const area = `guidance:searchArea:1:${held.id}`;
    const oldApproach = `guidance:huntApproach:1:${held.id}`;
    const oldArea = `guidance:huntSearch:1:${held.id}`;
    const save = model.saveDocument();
    const offers = save.jobs.boards[1]![held.station]!;
    const legacy = {
      ...save,
      jobs: {
        ...save.jobs,
        boards: {
          ...save.jobs.boards,
          1: {
            ...save.jobs.boards[1],
            [held.station]: offers.map((offer) =>
              offer.type === "search" ? { ...offer, type: "hunt" } : offer,
            ),
          },
        },
      },
      seenConversations: [...save.seenConversations, oldApproach, oldArea],
      tasks: { ...save.tasks, 1: { ...held, type: "hunt" } },
    };
    const resumed = relaunch(CONTENT, legacy);
    const output = JSON.parse(resumed.save()) as typeof save;
    expect(output.tasks[1]).toEqual(held);
    expect(output.jobs.boards[1]![held.station]).toEqual(offers);
    expect(output.flight?.track).toEqual({ id: quest, kind: "quest" });
    expect(output.seenConversations).toEqual([...save.seenConversations, approach, area]);
    expect(legacy.tasks[1].type).toBe("hunt");
    expect(resumed.trackedQuest).toBe(quest);
    expect(resumed.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: `job:${held.id}:search`, jobType: "search" }),
    );
    const heard = listen(resumed, ringPoint(held, radius - 1), 8 + gapSeconds);
    expect(heard).not.toContain(approach);
    expect(heard).not.toContain(area);
  });

  it("gives Astra's instruction and the one-time Penny and Ada exchange in the approach band", () => {
    const { model } = docked();
    const held = take(model, "search");
    const approach = `guidance:searchApproach:1:${held.id}`;
    const search = `guidance:searchArea:1:${held.id}`;
    const outside = radius + FLIGHT_GUIDANCE_TUNING.searchApproach;
    const beyondBand = listen(model, ringPoint(held, outside + 1), 3);
    expect(beyondBand).not.toContain(approach);
    expect(beyondBand).not.toContain(search);
    // Each line waits out the conversation gap after the one before it.
    expect(listen(model, ringPoint(held, outside - 1), 3 + gapSeconds, approach)).toContain(
      approach,
    );
    expect(model.state.seenConversations).toContain(approach);
    const point = ringPoint(held, outside - 1);
    expect(distance(point, held.spot!)).toBeGreaterThan(JOB_TUNING.search.glint);
    const flight = model.state.flight!;
    const item = `job:${held.id}`;
    expect(model.stopTrackingQuest(taskQuestId(flight.galaxy, held))).toBe(true);
    const beat: string[] = [];
    const nearby = listen(model, point, 5 + gapSeconds, undefined, (line) => {
      if (!line.key.startsWith(`${search}:`)) {
        return false;
      }
      const spoken = `${line.speaker}: ${line.text}`;
      if (beat.at(-1) !== spoken) {
        beat.push(spoken);
      }
      return true;
    });
    expect(beat).toEqual([
      "penny: Sniff, sniff.",
      "ada: This is the area, Penny. Let’s look for a glint.",
    ]);
    expect(model.jobScenery.glint).toBeNull();
    const nearItem = { x: held.spot!.x + 300, y: held.spot!.y };
    expect(model.trackQuest(taskQuestId(flight.galaxy, held))).toBe(true);
    expect(listen(model, nearItem, gapSeconds + 1)).not.toContain(`penny:1:${item}`);
    expect(model.targetMarkers(GAME_AREA).map((marker) => marker.id)).toContain(`${item}:search`);
    expect(model.targetMarkers(GAME_AREA).map((marker) => marker.id)).not.toContain(item);
    const store = markerKnowledgeStore(model.state.progress[1], flight, () => false);
    expect(store.get(item)).toBeUndefined();
    expect(nearby).toContain(search);
    expect(nearby).not.toContain(approach);
    expect(nearby).not.toContain("job:searchEntered");
    expect(listen(model, ringPoint(held, outside - 1), 1)).not.toContain(approach);
    expect(listen(model, ringPoint(held, radius - 1), 3)).not.toContain(search);
  });

  it("gives the same instruction on direct entry before the sniff, in place of the entry line", () => {
    const { model } = docked();
    const held = take(model, "search");
    const heard = listen(model, ringPoint(held, radius - 1), 8 + gapSeconds).filter(
      (instance) => !instance.startsWith("penny:") && !instance.startsWith("task:"),
    );
    expect(heard).toEqual(
      expect.arrayContaining([
        `guidance:searchApproach:1:${held.id}`,
        `guidance:searchArea:1:${held.id}`,
      ]),
    );
    expect(heard.indexOf(`guidance:searchApproach:1:${held.id}`)).toBeLessThan(
      heard.indexOf(`guidance:searchArea:1:${held.id}`),
    );
    expect(heard).not.toContain("job:searchEntered");
  });

  it.each(["leaves the approach band", "collects the item"] as const)(
    "drops Ada's pending reply after Penny sniffs if Ada %s",
    (action) => {
      const { model } = docked();
      const held = take(model, "search");
      const search = `guidance:searchArea:1:${held.id}`;
      const point = ringPoint(held, radius - 1);
      listen(model, point, 8 + gapSeconds, search, ({ key }) => key === `${search}:0`);
      expect(model.conversation?.key).toBe(`${search}:0`);
      const next =
        action === "collects the item"
          ? held.spot!
          : ringPoint(held, radius + FLIGHT_GUIDANCE_TUNING.searchApproach + 1);
      const heard = listen(model, next, 5 + gapSeconds);
      expect(heard).not.toContain(search);
      expect(model.state.tasks[1] === undefined).toBe(action === "collects the item");
    },
  );

  it("replays the area cue for a new acceptance of the same offer", () => {
    const { model, station } = docked();
    const held = take(model, "search");
    const search = `guidance:searchArea:1:${held.id}`;
    const point = ringPoint(held, radius - 1);
    expect(listen(model, point, 8 + gapSeconds)).toContain(search);
    expect(model.dropJob()).toBe(true);
    model.state.docked = station.id;
    expect(model.acceptJob(held.id)).toBe("accepted");
    model.undock();
    expect(model.state.seenConversations).not.toContain(search);
    expect(listen(model, point, 24 + gapSeconds)).toContain(search);
  });

  it("drops a waiting instruction when the search is dropped before it shows", () => {
    const { model } = docked();
    const held = take(model, "search");
    const approach = `guidance:searchApproach:1:${held.id}`;
    // The step queues the instruction; it is marked heard only when it first shows.
    flyTo(model, ringPoint(held, radius - 1));
    expect(model.state.seenConversations).not.toContain(approach);
    expect(model.dropJob()).toBe(true);
    expect(model.conversation?.text).not.toBe(FLIGHT_GUIDANCE_COPY.searchApproach.text);
    const heard = listen(model, ringPoint(held, radius - 1), 2 * gapSeconds);
    expect(heard).not.toContain(approach);
    expect(heard).not.toContain("job:searchEntered");
    expect(model.state.seenConversations).not.toContain(approach);
    expect(model.state.seenConversations).not.toContain("job:searchEntered");
  });

  it.each(["on entry", "while the entry lines are queued"] as const)(
    "keeps the Search receipt and drops pending search guidance when the glint is collected %s",
    (when) => {
      const { model } = docked();
      const held = take(model, "search");
      if (when === "while the entry lines are queued") {
        flyTo(model, ringPoint(held, radius - 1));
        expect(model.state.tasks[1]).toMatchObject({ entered: true, id: held.id });
        expect(model.state.seenConversations).not.toContain(`guidance:searchApproach:1:${held.id}`);
      }
      const stardust = model.state.economy.stardust;
      flyTo(model, held.spot!);
      expect(model.flightEvents).toContainEqual({
        id: "hunt-glint",
        lostItem: true,
        type: "collected",
        ...held.spot,
      });
      expect(model.state.tasks[1]).toBeUndefined();
      expect(model.state.economy.stardust).toBe(stardust + held.reward);
      expect(model.conversation?.text).not.toBe(model.state.notice);
      expect(model.textNoticeOpacity).toBe(0);
      const resumed = relaunch(CONTENT, model.save());
      expect(resumed.state.notice).toBe("");
      expect(resumed.drainCompletionCues(resumed.state.flight)).toEqual([]);
      expect(resumed.state.economy.stardust).toBe(stardust + held.reward);
      const flight = model.state.flight!;
      expect(model.drainCompletionCues(flight)).toEqual([{ amount: held.reward, kind: "job" }]);
      expect(listen(model, held.spot!, 2 * gapSeconds)).not.toContain(
        `guidance:searchArea:1:${held.id}`,
      );
      expect(model.drainCompletionCues(flight)).toEqual([]);
      expect(model.state.economy.stardust).toBe(stardust + held.reward);
    },
  );
});

describe("job conversations", () => {
  it("include the tow, the bounty and every galaxy's lore lines", () => {
    expect(CONVERSATIONS.map(({ id }) => id)).toEqual(
      expect.arrayContaining([
        "job:bountyComplete",
        "job:towAttached",
        "jobLore:1:0",
        "jobLore:1:1",
        "jobLore:2:0",
        "jobLore:2:1",
        "jobLore:3:0",
        "jobLore:3:1",
      ]),
    );
  });
});
