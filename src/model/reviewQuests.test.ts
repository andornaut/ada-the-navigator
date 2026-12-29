import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { enemyStardust, rollEnemyDrop } from "./drops.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { type BoardContext, type JobBook, rerollBoards, stationBoard } from "./jobs.ts";
import { flightStationContext, stationsNear, worldStationsNear } from "./stations/index.ts";
import type { JobOffer } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const legacySites = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
  (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
);

/** Sunflower's flight docked at its nearest station, with the next one discovered too. */
function docked() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true });
  model.startGalaxy(1);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  const sites = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  flight.objects = flight.objects.filter((object) => !object.enemy);
  for (const site of sites.slice(0, 2)) {
    ensureStation(CONTENT, site.id, flight);
  }
  model.state.progress[1].stations = sites.slice(0, 2).map(({ id }) => id);
  flight.player = { x: sites[0]!.x + 100, y: sites[0]!.y };
  flight.dangerFor = 0;
  model.interact();
  expect(model.state.docked).toBe(sites[0]!.id);
  return { model, sites };
}

describe("job board review decisions", () => {
  it("refuses Travel here while a delivery's item is aboard", () => {
    const { model, sites } = docked();
    const delivery = model.jobBoard().find((row) => row.type === "delivery");
    if (!delivery) {
      return;
    }
    expect(model.acceptJob(delivery.id)).toBe("accepted");
    model.undock();
    // Accepting loads the item.
    expect(model.carrying).toBe(true);
    const before = { ...model.state.flight!.player };
    model.state.economy.stardust = 50;
    expect(model.canTeleport(sites[1]!.id)).toBe(false);
    expect(model.teleport(sites[1]!.id)).toBe(false);
    expect(model.state.flight!.player).toEqual(before);
    expect(model.state.economy.stardust).toBe(50);
    expect(REFUSAL_LINES.carrying).toContain(model.state.notice);
  });

  it("re-rolls untaken offers at each new flight, keeping the held job", () => {
    const { model, sites } = docked();
    const first = model.jobBoard().filter((row) => row.kind === "job");
    expect(first).toHaveLength(3);
    expect(model.acceptJob(first[0]!.id)).toBe("accepted");
    model.undock();
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    model.startGalaxy(1);
    const board = model.state.jobs.boards[1]![sites[0]!.id]!;
    // Only the held job is left until the board next shows, then it refills with new offers.
    expect(board.map(({ id }) => id)).toEqual([first[0]!.id]);
    const book: JobBook = model.state;
    rerollBoards(1, book);
    expect(book.jobs.boards[1]![sites[0]!.id]!.map(({ id }) => id)).toEqual([first[0]!.id]);
  });

  it("replaces an offer whose target an earlier offer in the galaxy already uses", () => {
    const [a, b] = legacySites;
    const survey = (id: string, station: string): JobOffer => ({
      id,
      item: "nebula",
      reward: 10,
      rewardIsFinal: true,
      station,
      target: { id: "landmark:1:0", x: 0, y: 0 },
      type: "survey",
    });
    const book: JobBook = {
      jobs: {
        boards: { 1: { [a!.id]: [survey("job:1", a!.id)], [b!.id]: [survey("job:2", b!.id)] } },
        made: 3,
      },
      tasks: {},
    };
    const context: BoardContext = {
      galaxy: 1,
      hostiles: [],
      outposts: [],
      progress: { charted: [], stations: [] },
    };
    // The board read later in station order loses its duplicate.
    const [first, second] = [a!, b!].sort((x, y) => (x.id < y.id ? -1 : 1));
    expect(stationBoard(context, book, first!).map(({ id }) => id)).toContain(
      first!.id === a!.id ? "job:1" : "job:2",
    );
    const later = stationBoard(context, book, second!);
    expect(later.some(({ target }) => target.id === "landmark:1:0")).toBe(false);
  });

  it("delivers to a different known station with Use", () => {
    const { model, sites } = docked();
    const rescue = model.jobBoard().find((row) => row.type === "rescue");
    if (!rescue) {
      return;
    }
    expect(model.acceptJob(rescue.id)).toBe("accepted");
    model.undock();
    const flight = model.state.flight!;
    const other = sites[1]!;
    flight.tow = { x: other.x + 100, y: other.y };
    flight.player = { x: other.x + 100, y: other.y };
    flight.velocity = { x: 0, y: 0 };
    flight.dangerFor = 0;
    model.step(0.05, idle);
    expect(model.state.tasks[1]?.id).toBe(rescue.id);
    expect(model.useTarget).toEqual({ action: "deliver", id: other.id });
    model.interact();
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.drainRescueHandoffs()).toMatchObject([{ recipient: { id: other.id } }]);
  });

  it("pays the platform's full rolled Stardust or one replacement upgrade", () => {
    const seed = 1;
    const chance = ECONOMY.upgradeDropChance.platform;
    const ids = Array.from({ length: 256 }, (_, index) => `field:platform:${index}`);
    const normal = ids.find((id) => randomStream(seed, `salvage:${id}`)() >= chance)!;
    const upgraded = ids.find((id) => randomStream(seed, `salvage:${id}`)() < chance)!;
    const amount = enemyStardust({ galaxy: 1, id: normal, seed }, "platform");
    expect(amount).toBeGreaterThanOrEqual(15);
    expect(amount).toBeLessThanOrEqual(25);
    expect(
      rollEnemyDrop(ECONOMY, { galaxy: 1, id: normal, seed }, "platform", () => 0.999),
    ).toEqual({
      stardust: amount,
      upgrade: false,
    });
    expect(
      rollEnemyDrop(ECONOMY, { galaxy: 1, id: upgraded, seed }, "platform", () => 0.999),
    ).toEqual({
      stardust: 0,
      upgrade: true,
    });
  });
});
