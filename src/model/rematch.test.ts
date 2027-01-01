import { describe, expect, it } from "vitest";

import { BOSS_ESCORTS } from "../data/bossEscorts.ts";
import { CONTENT } from "../data/content.ts";
import { CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { JOB_TUNING } from "../data/jobs.ts";
import { REMATCHES } from "../data/rematches.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { beatBossFixture } from "../testing/cartwheel.fixture.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { bountyMember, bountyShip } from "./bounty.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import { GameModel } from "./game/gameModel.ts";
import { dockedJobRows } from "./game/jobBoard.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, GalaxyProgress, HeldJob, JobOffer, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const GALAXIES = [1, 2, 3, 4, 5] as const;
const PAY = { 1: 80, 2: 160, 3: 100, 4: 120, 5: 140 } as const;
const COMPLETE = {
  holodisk: true,
  introduced: true,
  opened: true,
  questComplete: true,
  resolved: true,
};
/** What a finished story leaves of its boss: a beaten one, or one no site had room for. */
const over = (galaxy: GalaxyNumber): Partial<GalaxyProgress> =>
  galaxy === 1
    ? {
        capitalBoss: {
          cacheClaimed: true,
          outcome: "defeated",
          phase: "resolved",
          site: { x: 900, y: 0 },
        },
        stage: 4,
      }
    : { captainReleased: true };

/** A new flight beside a station, with the galaxy's and Phantom's chapters complete. */
function finished(galaxy: GalaxyNumber, story = over(galaxy)): GameModel {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
  Object.assign(model.state.progress[6], COMPLETE);
  Object.assign(model.state.progress[galaxy], COMPLETE, story);
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  delete model.state.flight!.awaitsSteering;
  return model;
}

/** The nearest station's board, with Ada docked for as long as `use` runs. */
function atBoard<T>(model: GameModel, use: () => T): T {
  const flight = model.state.flight!;
  model.state.docked = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    40_000,
    { x: 0, y: 0 },
  )[0]!.id;
  const result = use();
  model.state.docked = null;
  return result;
}
const offered = (model: GameModel) =>
  atBoard(model, () => model.jobBoard().map(({ type }) => type));

/** Accepts the board's rematch and steps once. */
function accept(model: GameModel): HeldJob {
  const { galaxy } = model.state.flight!;
  atBoard(model, () => {
    const { id } = model.jobBoard().find(({ type }) => type === "rematch")!;
    expect(model.acceptJob(id)).toBe("accepted");
  });
  model.step(0.05, idle);
  return model.state.tasks[galaxy] as HeldJob;
}
const everywhere = (flight: FlightState): SpaceObject[] => [
  ...flight.objects,
  ...Object.values(flight.world.notables).filter((object) => object !== null),
];
const formation = (model: GameModel, job: HeldJob) =>
  everywhere(model.state.flight!).filter((object) => bountyMember(job, object));

/** Flies beside the captain, unhurt, until its meter shows. */
function fight(model: GameModel, job: HeldJob): SpaceObject {
  const flight = model.state.flight!;
  const at = bountyShip(flight, job)!;
  flight.player = { x: at.x - 300, y: at.y };
  flight.velocity = { x: 0, y: 0 };
  for (let time = 0; time < 5 && !model.bossHud(); time += 0.05) {
    flight.shield = model.shieldMax;
    model.state.dialogue = null;
    model.step(0.05, idle);
  }
  return flight.objects.find(({ id }) => id === at.id)!;
}

/** The lines said until `line`, away from every enemy. */
function hears(model: GameModel, line: string): boolean {
  const flight = model.state.flight!;
  for (let time = 0; time < 60; time += 0.1) {
    flight.shield = model.shieldMax;
    const text = model.conversation?.text;
    if (text === line) {
      return true;
    }
    if (text) {
      model.dismissConversation();
    }
    model.step(0.1, idle);
  }
  return false;
}

describe("a rematch's offer", () => {
  it.each(GALAXIES)("follows galaxy %i's ordinary offers", (galaxy) => {
    const board = offered(finished(galaxy)).filter((type) => type !== "activity");
    expect(board).toHaveLength(JOB_TUNING.boardSize + 1);
    expect(board.indexOf("rematch")).toBe(JOB_TUNING.boardSize);
  });

  it("waits for Phantom's chapter and for the galaxy's own story boss", () => {
    const model = finished(1);
    model.state.progress[6].holodisk = false;
    expect(offered(model)).not.toContain("rematch");
    model.state.progress[6].holodisk = true;
    expect(offered(model)).toContain("rematch");
    model.state.progress[1].capitalBoss = { phase: "active", site: { x: 900, y: 0 } };
    expect(offered(model)).not.toContain("rematch");
    expect(offered(finished(6))).not.toContain("rematch");
  });
});

it("an accepted rematch keeps its quoted pay, and an open offer takes the current one", () => {
  const model = finished(5);
  const quote = () => {
    atBoard(model, () => model.jobBoard());
    for (const offers of Object.values(model.state.jobs.boards[5]!)) {
      for (const offer of offers.filter(({ type }) => type === "rematch")) {
        Object.assign(offer, { reward: 260 });
      }
    }
  };
  quote();
  const shown = atBoard(model, () => model.jobBoard().find(({ type }) => type === "rematch")!);
  expect(shown.reward).toBe(PAY[5]);
  const job = accept(model);
  Object.assign(job, { reward: 260 });
  quote();
  atBoard(model, () => model.jobBoard());
  expect(relaunch(CONTENT, model.save()).state.tasks[5]).toMatchObject({ reward: 260 });
});

it("a rematch beyond the pane's rows takes the last ordinary offer's row", () => {
  const offer = (id: string, type: JobOffer["type"] = "survey", station = "here"): JobOffer => ({
    id,
    item: "",
    reward: 100,
    rewardIsFinal: true,
    station,
    target: { id: "", x: 0, y: 0 },
    type,
  });
  const lead = offer("lead:poi:2:0,0:0", "rescue");
  const board = [offer("a"), offer("b"), offer("c"), offer("captain", "rematch"), lead];
  const shown = (held?: JobOffer) =>
    dockedJobRows(
      {
        activity: { held: false, id: "contract", reward: 50 },
        busy: held !== undefined,
        galaxy: 2,
        held,
        jobText: () => ({ detail: "", title: "" }),
        label: (key) => key,
      },
      board,
    )
      .slice(0, JOB_TUNING.paneRows)
      .map(({ id }) => id);
  expect(shown()).toEqual(["contract", lead.id, "a", "captain"]);
  expect(shown(board[3])).toEqual(["contract", lead.id, "a", "captain"]);
  expect(shown(board[2])).toEqual(["contract", lead.id, "captain", "c"]);
  expect(shown(offer("far", "survey", "there"))).toEqual(["far", "contract", lead.id, "captain"]);
});

describe("a held rematch", () => {
  it.each(GALAXIES)(
    "brings galaxy %i's captain back whole, saves mid-fight and after it, pays and can be taken again",
    (galaxy) => {
      const rematch = REMATCHES[galaxy]!;
      let model = finished(galaxy);
      const job = accept(model);
      const [boss, ...escorts] = formation(model, job);
      expect(boss).toMatchObject({ enemy: { archetype: "capital" }, id: rematch.id });
      expect(boss!.hp).toBe(enemyEquipmentDefinition(galaxy, boss!.enemy!).hp);
      expect(escorts).toHaveLength(BOSS_ESCORTS.get(rematch.id)!.initial);
      const world = flightWorldContext(model.state.flight!);
      expect(worldDistance(world, boss!, job.target)).toBeLessThan(100);

      const loaded = fight(model, job);
      expect(model.bossHud()).toMatchObject({ captain: rematch.captain, ship: rematch.ship });
      expect(hears(model, rematch.approach.text)).toBe(true);
      loaded.enemy!.hp = loaded.hp = 90;
      loaded.enemy!.hullRecoversAt = 1e6;
      model = relaunch(CONTENT, model.save());
      expect(model.state.tasks[galaxy]).toEqual(job);
      expect(bountyShip(model.state.flight!, job)!.hp).toBe(90);

      const { economy, progress } = model.state;
      const story = structuredClone(progress[galaxy]);
      const { stardust } = economy;
      const { defeats = 0, jobs } = model.state.achievements;
      const { claimAllies, objects } = model.state.flight!;
      const places = objects.filter(({ kind }) => kind === "destination").length;
      beatBossFixture(CONTENT, rematch.id, model);
      expect(model.state.tasks[galaxy]).toBeUndefined();
      expect(progress[galaxy].lastCompletedStationJob).toBe("rematch");
      expect(economy.stardust).toBeGreaterThanOrEqual(stardust + PAY[galaxy]);
      expect(model.state.achievements.defeats).toBe(defeats + 1);
      expect(model.state.achievements.jobs).toBe(jobs + 1);
      for (const key of [
        "capitalBoss",
        "claim",
        "holodisk",
        "known",
        "redact",
        "sounder",
        "stage",
      ] as const) {
        expect(progress[galaxy][key], key).toEqual(story[key]);
      }
      const after = model.state.flight!;
      expect(after.objects.filter(({ kind }) => kind === "destination")).toHaveLength(places);
      expect(after.claimAllies).toEqual(claimAllies);
      expect(hears(model, rematch.resolved.text)).toBe(true);
      model = relaunch(CONTENT, model.save());
      expect(model.state.progress[galaxy].lastCompletedStationJob).toBe("rematch");

      const again = accept(model);
      expect(again.id).not.toBe(job.id);
      const next = formation(model, again);
      expect(next).toHaveLength(1 + escorts.length);
      expect(
        next.every(({ enemy, hp }) => hp === enemyEquipmentDefinition(galaxy, enemy!).hp),
      ).toBe(true);
      expect(relaunch(CONTENT, model.save()).state.tasks[galaxy]).toEqual(again);
    },
  );

  it.each([
    [
      1,
      {
        requiredSites: {
          growers: { x: 3000, y: 0 },
          salvagers: { x: 0, y: 3000 },
          workshop: { x: -3000, y: 0 },
        },
        stage: 4,
      },
    ],
    [2, { known: ["hub"], stage: 5 }],
    [3, { holodisk: false, resolved: false, stage: 5 }],
    [5, { stage: 6 }],
  ] as const)("follows galaxy %i's own fight in the same flight", (galaxy, story) => {
    const model = finished(galaxy, structuredClone(story) as Partial<GalaxyProgress>);
    const { id } = REMATCHES[galaxy]!;
    model.step(0.05, idle);
    expect(offered(model)).not.toContain("rematch");
    beatBossFixture(CONTENT, id, model);
    model.state.dialogue = null;
    const job = accept(model);
    const boss = bountyShip(model.state.flight!, job)!;
    expect(boss.hp).toBe(enemyEquipmentDefinition(galaxy, boss.enemy!).hp);
    fight(model, job);
    const saved = relaunch(CONTENT, model.save());
    expect(saved.state.tasks[galaxy]).toEqual(job);
    expect(saved.state.progress[galaxy]).toEqual(model.state.progress[galaxy]);
  });

  it("leaves with a dropped job out of view, and flies on in view until the job is taken again", () => {
    const far = finished(1);
    const job = accept(far);
    expect(far.dropJob()).toBe(true);
    expect(formation(far, job)).toEqual([]);

    const near = finished(1);
    const held = accept(near);
    const boss = fight(near, held);
    expect(near.dropJob()).toBe(true);
    expect(near.state.flight!.objects).toContain(boss);
    expect(boss.persistent).toBe(false);
    expect(() => relaunch(CONTENT, near.save())).not.toThrow();
    expect(accept(near).id).toBe(held.id);
    expect(boss.persistent).toBe(true);
  });

  it("carries the job's marker in place of its own while Ada tracks it", () => {
    const model = finished(1);
    const job = accept(model);
    fight(model, job);
    model.state.flight!.player.x -= 1500;
    model.step(0.05, idle);
    const { id, x, y } = bountyShip(model.state.flight!, job)!;
    const own = (marker: { readonly id: string }) => marker.id === id || marker.id.includes(job.id);
    const places = model.map!.places.filter(own);
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ jobType: "rematch", kind: "job", x, y });
    const markers = model.targetMarkers(GAME_AREA).filter(own);
    expect(markers).toHaveLength(1);
    expect(markers[0]).toMatchObject({ jobType: "rematch", taskCategory: "job" });
  });

  it("keeps its marker's card working once Ada stops tracking it there", () => {
    const model = finished(2);
    const job = accept(model);
    const quest = model.trackedQuest!;
    const marker = model.targetMarkers(GAME_AREA).find(({ jobType }) => jobType === "rematch")!;
    const shown = model.markerDetails(marker);
    if (shown?.kind !== "quest") {
      throw new Error("The rematch's marker should offer Quest Details");
    }
    const card = model.markerQuestActions(marker, shown.details);
    expect(card.toggle()).toBe(true);
    expect(model.trackedQuest).toBeNull();
    expect(card.details()?.quests.map(({ id }) => id)).toEqual([quest]);
    expect(card.tracking()?.tracked).toBe(false);
    expect(card.toggle()).toBe(true);
    expect(model.trackedQuest).toBe(quest);
    expect(card.tracking()?.tracked).toBe(true);

    expect(card.toggle()).toBe(true);
    expect(model.dropJob()).toBe(true);
    expect(model.state.tasks[2]).not.toEqual(job);
    expect(card.details()).toBeNull();
    expect(card.tracking()).toBeNull();
  });

  it("launches its waves", () => {
    const model = finished(1);
    const job = accept(model);
    const boss = fight(model, job);
    boss.enemy!.hp = boss.hp = 40;
    const seen = new Set<string>();
    for (let time = 0; time < 12; time += 0.05) {
      model.state.flight!.shield = model.shieldMax;
      model.step(0.05, idle);
      for (const { type } of model.flightEvents) {
        seen.add(type);
      }
    }
    expect([...seen]).toContain("bossWaveLaunched");
  });

  it("waits whole again after a lost fight, and outlasts a reset of Phantom", () => {
    let model = finished(1);
    const job = accept(model);
    const boss = fight(model, job);
    boss.enemy!.hp = boss.hp = 90;
    const flight = model.state.flight!;
    flight.shield = 1;
    flight.shots.push({
      damage: 1000,
      enemy: true,
      hitIds: [],
      id: "loser",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: flight.player.x,
      y: flight.player.y,
    });
    model.step(0.01, idle);
    expect(model.state.flight).toBeNull();
    model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    model.startGalaxy(1);
    model.state.dialogue = null;
    model.step(0.05, idle);
    expect(model.state.tasks[1]).toEqual(job);
    const [whole, ...escorts] = formation(model, job);
    expect(whole!.hp).toBe(enemyEquipmentDefinition(1, whole!.enemy!).hp);
    expect(escorts).toHaveLength(BOSS_ESCORTS.get(whole!.id)!.initial);
    // The job outlasts a reset of Phantom.
    model.state.progress[6].holodisk = false;
    expect(relaunch(CONTENT, model.save()).state.tasks[1]).toEqual(job);
  });
});
