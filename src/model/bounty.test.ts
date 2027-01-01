import { describe, expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { ambientCapitalHull } from "../data/enemyIdentity.ts";
import { GALAXY_ID, GALAXY_NUMBERS } from "../data/galaxies.ts";
import { JOB_LORE, JOB_POOL, JOB_REWARDS, JOB_TUNING } from "../data/jobs.ts";
import { ENEMY_GROUP_SHARES } from "../data/spawnTargets.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { bountyMember, bountyShip, bountyShipId } from "./bounty.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { hit } from "./flight/hitResolution.ts";
import { GameModel } from "./game/gameModel.ts";
import { type BoardContext, type JobBook, stationBoard } from "./jobs.ts";
import { spawnRules } from "./spawn/targets/index.ts";
import { flightStationContext, stationsNear, worldStationsNear } from "./stations/index.ts";
import type { FlightState, HeldJob, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const station = (galaxy: GalaxyNumber) =>
  stationsNear(ECONOMY, galaxy, 20_000, { x: 0, y: 0 }).sort(
    (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
  )[0]!;

/** A new flight in a galaxy whose story is complete, docked at a station. */
function cleared(galaxy: GalaxyNumber): { flight: FlightState; model: GameModel; site: string } {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(({ trigger }) => !["job", "jobLore"].includes(trigger.kind)).map(
      ({ id }) => id,
    ),
  );
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    introduced: true,
    opened: true,
    questComplete: true,
    resolved: true,
  });
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  delete flight.awaitsSteering;
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40_000, {
    x: 0,
    y: 0,
  })[0]!;
  return { flight, model, site: site.id };
}

/** Holds a bounty whose ship waits 4000 from the flight start, and steps once. */
function held(galaxy: GalaxyNumber = 1) {
  const { flight, model, site } = cleared(galaxy);
  const job: HeldJob = {
    id: "job:7",
    item: JOB_POOL[galaxy]!.bounty,
    kind: "job",
    reward: 50,
    rewardIsFinal: true,
    station: site,
    target: { id: "", x: 4000, y: 0 },
    type: "bounty",
  };
  model.state.tasks[galaxy] = job;
  model.step(0.05, idle);
  return { flight, job, model };
}
const everywhere = (flight: FlightState): SpaceObject[] => [
  ...flight.objects,
  ...Object.values(flight.world.notables).filter((object) => object !== null),
];
const formation = (flight: FlightState, job: HeldJob) =>
  everywhere(flight).filter((object) => bountyMember(job, object));
/** Puts Ada beside the ship, out of harm, with nothing else near. */
function beside(model: GameModel, job: HeldJob): SpaceObject {
  const flight = model.state.flight!;
  const at = bountyShip(flight, job)!;
  flight.player = { x: at.x - 300, y: at.y };
  flight.velocity = { x: 0, y: 0 };
  model.state.dialogue = null;
  model.step(0.05, idle);
  return flight.objects.find(({ id }) => id === bountyShipId(job))!;
}

describe("bounty offers", () => {
  const board = (made: number, bountyClear?: BoardContext["bountyClear"]) => {
    const book: JobBook = { jobs: { boards: {}, made }, tasks: {} };
    const context: BoardContext = {
      galaxy: 1,
      hostiles: [],
      outposts: [{ id: "growers", x: 9000, y: 0 }],
      progress: { charted: [], stations: [], unsoldCharts: [] },
      ...(bountyClear ? { bountyClear } : {}),
    };
    return stationBoard(context, book, station(1));
  };

  it("fill one slot on about one full board in three, only in a cleared galaxy", () => {
    let boards = 0;
    for (let made = 0; made < 900; made += 3) {
      const offers = board(made, () => true);
      const bounties = offers.filter(({ type }) => type === "bounty");
      expect(offers).toHaveLength(JOB_TUNING.boardSize);
      expect(bounties.length).toBeLessThanOrEqual(1);
      boards += bounties.length;
      for (const { item, reward, target } of bounties) {
        const away = Math.hypot(target.x - station(1).x, target.y - station(1).y);
        expect(away).toBeGreaterThanOrEqual(3000);
        expect(away).toBeLessThanOrEqual(7000);
        expect(item).toBe("seed raider");
        expect(reward).toBeGreaterThanOrEqual(JOB_REWARDS[1]!.bounty![0]);
        expect(reward).toBeLessThanOrEqual(JOB_REWARDS[1]!.bounty![1]);
      }
      const ordinary = offers.filter(({ type }) => type !== "bounty").map(({ type }) => type);
      expect(new Set(ordinary).size).toBe(ordinary.length);
      expect(board(made).some(({ type }) => type === "bounty")).toBe(false);
    }
    expect(boards / 300).toBeGreaterThan(0.25);
    expect(boards / 300).toBeLessThan(0.42);
  });

  it("give the slot an ordinary job when no spot is clear", () => {
    for (let made = 0; made < 60; made++) {
      const offers = board(made, () => false);
      expect(offers).toHaveLength(JOB_TUNING.boardSize);
      expect(offers.some(({ type }) => type === "bounty")).toBe(false);
    }
  });

  it("come from the docked board of a cleared galaxy's flight alone", () => {
    const { model, site } = cleared(1);
    model.state.docked = site;
    const offered = (resolved: boolean) => {
      model.state.progress[1].resolved = resolved;
      let count = 0;
      for (let made = 0; made < 60; made += 3) {
        model.state.jobs = { boards: {}, made };
        count += model.jobBoard().filter(({ type }) => type === "bounty").length;
      }
      return count;
    };
    expect(offered(false)).toBe(0);
    expect(offered(true)).toBeGreaterThan(0);
  });
});

describe("a held bounty's ship", () => {
  it.each([1, 6] as const)(
    "waits at the job's spot as an ambient capital in galaxy %i",
    (galaxy) => {
      const { flight, job } = held(galaxy);
      const [ship, ...escorts] = formation(flight, job);
      expect(ship).toMatchObject({ enemy: { archetype: "capital" }, persistent: true });
      expect(worldDistance(flightWorldContext(flight), ship!, job.target)).toBeLessThan(100);
      expect(ambientCapitalHull(ship!.enemy!, GALAXY_ID[galaxy])).toBeDefined();
      expect(escorts.length).toBeGreaterThan(0);
      expect(new Set(escorts.map(({ enemy }) => enemy!.archetype)).size).toBe(1);
      expect(escorts.every(({ enemy }) => enemy!.escortOf === ship!.id)).toBe(true);
    },
  );

  it("survives a save with its damage, and paging out and back", () => {
    const { flight, job, model } = held();
    const ship = beside(model, job);
    ship.enemy!.hp = ship.hp = 40;
    ship.enemy!.hullRecoversAt = 1e6;
    flight.player = { x: -9000, y: 0 };
    model.step(0.05, idle);
    expect(flight.objects.some(({ id }) => id === ship.id)).toBe(false);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.tasks[1]).toEqual(job);
    expect(formation(resumed.state.flight!, job)).toHaveLength(formation(flight, job).length);
    expect(beside(resumed, job).hp).toBe(40);
  });

  it("is placed again whole in a new flight", () => {
    const { flight, job, model } = held();
    const size = formation(flight, job).length;
    model.returnHome();
    model.startGalaxy(1);
    model.state.dialogue = null;
    const next = model.state.flight!;
    expect(next).not.toBe(flight);
    model.step(0.05, idle);
    expect(formation(next, job)).toHaveLength(size);
    expect(
      worldDistance(flightWorldContext(next), bountyShip(next, job)!, job.target),
    ).toBeLessThan(100);
  });

  it("carries the job's marker as it flies", () => {
    const { flight, job, model } = held();
    model.state.flight!.track = { id: `job:1:${job.id}`, kind: "quest" };
    const ship = bountyShip(flight, job)!;
    ship.x += 700;
    const { x, y } = ship;
    expect(model.map!.places.find(({ kind }) => kind === "job")).toMatchObject({
      jobType: "bounty",
      x,
      y,
    });
  });

  it.each(["attack", "ally"] as const)("completes the job once destroyed by an %s", (source) => {
    const { flight, job, model } = held();
    model.state.rivetGift = true;
    const ship = beside(model, job);
    const { stardust } = model.state.economy;
    // The kill lands between steps, as a shot's does within one.
    hit(CONTENT, 1e6, null, ship, flight, [], source);
    flight.player = { x: -200, y: 0 };
    model.step(0.05, idle);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBeGreaterThanOrEqual(stardust + job.reward);
    expect(model.state.progress[1].lastCompletedStationJob).toBe("bounty");
    expect(everywhere(flight).some(({ id }) => id === ship.id)).toBe(false);
    expect(formation(flight, job).some(({ persistent }) => persistent)).toBe(false);
  });

  it("is followed by Ada's word to the station and a lore line", () => {
    const { flight, job, model } = held();
    model.state.rivetGift = true;
    hit(CONTENT, 1e6, null, beside(model, job), flight, []);
    flight.player = { x: -200, y: 0 };
    model.step(0.05, idle);
    const said: string[] = [];
    const lore = (text: string) => JOB_LORE[1]!.includes(text);
    for (let time = 0; time < 120 && !said.some(lore); time += 0.5) {
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      flight.shield = model.shieldMax;
      const text = model.conversation?.text;
      if (text) {
        said.push(text);
        model.dismissConversation();
      }
      model.step(0.5, idle);
    }
    expect(said).toContain("That was the one. I'll let the station know it's gone.");
    expect(said.some(lore)).toBe(true);
  });

  it("leaves with a dropped job out of view, and flies on as an ordinary capital in view", () => {
    const far = held();
    expect(far.model.dropJob()).toBe(true);
    expect(formation(far.flight, far.job)).toEqual([]);

    const near = held();
    const ship = beside(near.model, near.job);
    expect(near.model.dropJob()).toBe(true);
    expect(near.flight.objects).toContain(ship);
    expect(ship.persistent).toBe(false);
    near.flight.player = { x: -9000, y: 0 };
    near.model.step(0.05, idle);
    expect(formation(near.flight, near.job)).toEqual([]);
  });

  it("still fights during Phantom's truce, which holds every other drone's fire", () => {
    const { flight, job, model } = held(6);
    flight.phantom!.phase = "salvaged";
    const ship = beside(model, job);
    let engaged = false;
    for (let time = 0; time < 5 && !engaged; time += 0.05) {
      flight.shield = model.shieldMax;
      model.step(0.05, idle);
      engaged ||= ship.enemy!.engaged;
    }
    expect(engaged).toBe(true);
    model.dropJob();
    model.step(0.05, idle);
    expect(flight.objects.filter(({ enemy }) => enemy?.engaged)).toEqual([]);
  });
});

describe("a saved bounty", () => {
  it("shows the pool's current name in every place that names it", () => {
    const { job, model } = held(6);
    const old = "last patrol ship";
    const document = model.saveDocument();
    const offer = { ...job, id: "job:8", item: old } as Partial<HeldJob>;
    delete offer.kind;
    (document.tasks[6] as HeldJob).item = old;
    document.jobs.boards[6] = { [job.station]: [offer as HeldJob] };
    document.flight!.track = { id: `job:6:${job.id}`, kind: "quest" };
    const resumed = relaunch(CONTENT, JSON.stringify(document));
    const name = JOB_POOL[6]!.bounty;
    const task = resumed.state.tasks[6] as HeldJob;
    const posted = resumed.state.jobs.boards[6]![job.station]![0]!;
    expect([task.item, posted.item]).toEqual([old, old]);
    expect(resumed.jobText(task).title).toBe(`Destroy the ${name}`);
    expect(resumed.jobText(posted).title).toBe(`Destroy the ${name}`);
    const shown = JSON.stringify([resumed.map, resumed.quests, resumed.targetMarkers(GAME_AREA)]);
    expect(shown).toContain(name);
    expect(shown).not.toContain(old);
  });
});

describe("a cleared galaxy", () => {
  it("adds ambient capitals to Sunflower and Whirlpool at Needle's share", () => {
    for (const galaxy of [1, 3] as const) {
      const before = spawnRules(galaxy);
      const after = spawnRules(galaxy, undefined, true);
      for (const [index, band] of after.bands.entries()) {
        const total = band.enemies.reduce((sum, { density }) => sum + density, 0);
        const own = before.bands[index]!.enemies;
        expect(own.some(({ kind }) => kind === "capital")).toBe(false);
        const capital = band.enemies.find(({ kind }) => kind === "capital")!;
        expect(capital.density / total).toBeCloseTo(ENEMY_GROUP_SHARES[4].capital, 9);
        expect(capital.escorts!.length).toBeGreaterThan(0);
        expect(total).toBeCloseTo(
          own.reduce((sum, { density }) => sum + density, 0),
          12,
        );
      }
    }
    const needle = (isCleared: boolean) =>
      spawnRules(4, undefined, isCleared).bands.map(({ enemies }) =>
        enemies.map(({ density, kind }) => [kind, density]),
      );
    expect(needle(true)).toEqual(needle(false));
  });

  it("keeps Sunflower's beaten boss gone", () => {
    const { model } = cleared(1);
    const relaunched = (capitalBoss?: object) => {
      Object.assign(model.state.progress[1], {
        capitalBoss,
        requiredSites: {
          growers: { x: 3000, y: 0 },
          salvagers: { x: 0, y: 3000 },
          workshop: { x: -3000, y: 0 },
        },
        stage: 4,
      });
      model.returnHome();
      model.startGalaxy(1);
      model.state.dialogue = null;
      model.step(0.05, idle);
      return everywhere(model.state.flight!).some(({ id }) => id === SUNFLOWER_CAPITAL_BOSS.id);
    };
    const beaten = { cacheClaimed: true, outcome: "defeated", phase: "resolved" };
    expect(relaunched({ ...beaten, site: { x: 900, y: 0 } })).toBe(false);
    // The same launch places a boss not yet met.
    expect(relaunched()).toBe(true);
  });
});
