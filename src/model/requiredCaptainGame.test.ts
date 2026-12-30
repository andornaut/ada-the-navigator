import { describe, expect, it } from "vitest";

import { CARRIER_REMINDER, CARTWHEEL_CLAIM } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { HUB_ORE_LINES } from "../data/conversations.ts";
import { LEAVING_STORY_LINES } from "../data/leavingLines.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import {
  beatCarrierFixture,
  completeCartwheelHubIntroductionFixture,
  giveHubOreFixture,
  visitCartwheelHubFixture,
} from "../testing/cartwheel.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc } from "../testing/markdownTable.ts";
import { capitalBossActor } from "./capitalBossEncounter.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { GameModel } from "./game/gameModel.ts";
import { newProgress } from "./progress.ts";
import { captainWaypoint, dueCaptain, placeCaptain } from "./requiredCaptains.ts";
import { fill } from "./shop.ts";
import type { GalaxyProgress } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const { id } = CARTWHEEL_CLAIM;
const { objectives } = CONTENT.chapters[2]!;
const [BEAT, REGULARS, APPROACH, HOME] = objectives.slice(3);
const [, second, last] = CONTENT.tuning.miningMilestones;

/** Ada by the welcomed hub at a story step, before the next step of flight. */
function atStep(progress: Partial<GalaxyProgress>, entropy = supportEntropy): GameModel {
  const model = new GameModel(CONTENT, entropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
  model.startGalaxy(2);
  visitCartwheelHubFixture(CONTENT, model);
  completeCartwheelHubIntroductionFixture(model);
  Object.assign(model.state.progress[2], progress);
  model.state.flight!.dangerFor = 0;
  return model;
}

const progressOf = (model: GameModel) => model.state.progress[2];
const step = (model: GameModel) => model.step(0.001, idle);
const place = (model: GameModel) => model.map!.places.find((at) => at.id === id);

describe("the required captain rule", () => {
  const at = (progress: Partial<GalaxyProgress>) => ({ ...newProgress(), ...progress });
  const site = { x: 0, y: 0 };
  const claim = { fieldId: "field", fieldSite: site, site };

  it.each<[string, Partial<GalaxyProgress>, boolean]>([
    ["before its step", { stage: 2 }, false],
    ["at its step", { stage: 3 }, true],
    ["until the next one", { claim: { ...claim, phase: "active" }, stage: 4 }, true],
    ["beaten", { claim: { ...claim, outcome: "defeated", phase: "resolved" }, stage: 3 }, false],
    ["salvaged", { claim: { ...claim, outcome: "salvaged", phase: "resolved" }, stage: 3 }, false],
    ["without room", { captainReleased: true, stage: 4 }, false],
    ["past its step", { stage: 5 }, false],
    ["with the quest done", { questComplete: true, stage: 4 }, false],
    ["with the holodisk held", { holodisk: true, stage: 4 }, false],
  ])("%s", (_when, progress, due) => {
    expect(dueCaptain(2, at(progress))?.id).toBe(due ? id : undefined);
  });

  it("takes the first site that works, and opens a due step only when none does", () => {
    const due = at({ stage: 3 });
    expect(placeCaptain(2, due, [() => null, () => "second", () => "third"])).toBe("second");
    expect(due.captainReleased).toBeUndefined();
    const passed = at({ stage: 5 });
    expect(placeCaptain(2, passed, [() => null])).toBeNull();
    expect(passed.captainReleased).toBeUndefined();
    expect(placeCaptain(2, due, [() => null])).toBeNull();
    expect(due.captainReleased).toBe(true);
    expect(dueCaptain(2, due)).toBeUndefined();
  });
});

describe("Cartwheel's required carrier", () => {
  it("is absent before Mica's talk", () => {
    const model = atStep({ deposited: second, stage: 2 });
    step(model);
    expect(progressOf(model).claim).toBeUndefined();
    expect(model.objective).not.toBe(BEAT);
  });

  it("is the quest's destination from Mica's talk until it is beaten, before Opal's or after", () => {
    const model = atStep({ deposited: second, stage: 3 });
    step(model);
    expect(model.objective).toBe(BEAT);
    expect(place(model)).toMatchObject({ label: "Outrigger Carrier", objective: true });
    expect(place(model)).not.toHaveProperty("optionalEncounter");
    expect(model.map!.quests.find(({ kind }) => kind === "story")).toMatchObject({
      description: CONTENT.labels.questCarrierDetail,
    });
    const flight = model.state.flight!;
    expect(captainWaypoint(flight, progressOf(model))).toMatchObject({ id });
    expect(model.targetMarkers(GAME_AREA).find((marker) => marker.id === id)).toMatchObject({
      onScreen: false,
      taskCategory: "story",
      trackedLabel: "Outrigger Carrier",
    });
    progressOf(model).stage = 4;
    expect(model.objective).toBe(BEAT);
    progressOf(model).stage = 3;
    beatCarrierFixture(CONTENT, model);
    expect(model.objective).toBe(REGULARS);
    progressOf(model).stage = 4;
    step(model);
    expect(model.objective).toBe(APPROACH);
    expect(progressOf(model)).toMatchObject({ questComplete: false, stage: 4 });
  });

  it("holds the approach with all the ore given, says so, and lets it start once beaten", () => {
    const model = atStep({ deposited: last - 10, stage: 4 });
    const flight = model.state.flight!;
    step(model);
    flight.cargo = 10;
    giveHubOreFixture(model);
    expect(model.stationTalk!.panel!.text).toBe(
      fill(HUB_ORE_LINES.reachedCarrier, { total: last }),
    );
    model.closeStationTalk();
    expect(model.stationTalk!.panel!.text).toBe(HUB_ORE_LINES.carrier);
    model.undock();
    expect(progressOf(model)).toMatchObject({ questComplete: false, stage: 4 });

    // Astra's reminder shows once a flight, however long Ada stays at the hub.
    let shown = 0;
    let showing = false;
    for (let time = 0; time < 40; time += 0.05) {
      model.step(0.05, idle);
      const now = model.conversation?.text === CARRIER_REMINDER.text;
      shown += Number(now && !showing);
      showing = now;
    }
    expect(shown).toBe(1);
    expect(progressOf(model)).toMatchObject({ questComplete: false, stage: 4 });

    beatCarrierFixture(CONTENT, model);
    step(model);
    expect(progressOf(model)).toMatchObject({ questComplete: true, stage: 5 });
    expect(flight.storyScene).toMatchObject({ approach: { phase: "meet" }, id: "docking" });
    expect(model.objective).toBe(APPROACH);
  });

  it("waits, still required, after an emergency jump in the fight", () => {
    const model = atStep({ deposited: last, stage: 4 });
    model.state.progress[1].opened = true;
    step(model);
    const flight = model.state.flight!;
    const { site } = progressOf(model).claim!;
    const carrier = capitalBossActor(flight, id)!;
    flight.player = { x: carrier.x + 300, y: carrier.y };
    endArrivalGrace(flight);
    step(model);
    expect(model.bossHud()).toMatchObject({ id });
    flight.shield = CONTENT.tuning.hazardDamage;
    flight.shots.push({
      damage: 100,
      enemy: true,
      hitIds: [],
      id: "last-hit",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      ...flight.player,
    });
    model.step(0.01, idle);
    expect(model.state.flight).toBeNull();
    expect(progressOf(model)).toMatchObject({
      claim: { phase: "away", site },
      questComplete: false,
      stage: 4,
    });

    const next = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    next.startGalaxy(2);
    step(next);
    expect(progressOf(next)).toMatchObject({ claim: { phase: "active", site }, stage: 4 });
    expect(next.objective).toBe(BEAT);
    beatCarrierFixture(CONTENT, next);
    step(next);
    expect(progressOf(next).stage).toBe(5);
  });

  it("goes on without a fight or a line in a galaxy with no room for it", () => {
    const model = atStep({ captainReleased: true, deposited: last, stage: 4 });
    const loaded = relaunch(CONTENT, model.save());
    expect(progressOf(loaded)).toMatchObject({ captainReleased: true, stage: 5 });
    step(loaded);
    expect(progressOf(loaded).claim).toBeUndefined();
    const malformed = JSON.parse(loaded.save());
    malformed.progress[2].captainReleased = false;
    expect(restoreSave(malformed)).toBeNull();
  });

  it("says Gameplay's lines", () => {
    const copy = gameplayDoc("player-copy.md").replace(/\s+/gu, " ");
    for (const text of [
      HUB_ORE_LINES.carrier,
      HUB_ORE_LINES.reachedCarrier,
      CARRIER_REMINDER.text,
      LEAVING_STORY_LINES[2]!.captain![4]!.text,
      BEAT!,
    ]) {
      expect(copy).toContain(text);
    }
    expect(gameplayDoc("quests.md")).toContain(CONTENT.labels.questCarrierDetail);
  });

  it("has a site in every galaxy tried, near the hub or farther out", () => {
    for (let seed = 1; seed <= 24; seed++) {
      const model = atStep({ deposited: second, stage: 3 }, () => seed * 7919);
      step(model);
      const progress = progressOf(model);
      expect(progress.captainReleased, `seed ${seed}`).toBeUndefined();
      expect(progress.claim?.phase, `seed ${seed}`).toBe("active");
      expect(capitalBossActor(model.state.flight!, id), `seed ${seed}`).toBeTruthy();
    }
  });
});

describe("an earlier save", () => {
  it.each([["in flight"], ["docked"]])(
    "with all the ore given and no carrier placed, %s, gets it at once",
    (where) => {
      const model = atStep({ deposited: last, stage: 4 });
      if (where === "docked") {
        model.interact();
        expect(model.state.docked).toBe("hub");
      }
      expect(progressOf(model).claim).toBeUndefined();
      const loaded = relaunch(CONTENT, model.save());
      expect(progressOf(loaded)).toMatchObject({
        claim: { phase: "active" },
        deposited: last,
        questComplete: false,
        stage: 4,
      });
      expect(loaded.objective).toBe(BEAT);
      expect(place(loaded)).toMatchObject({ objective: true });
      if (loaded.state.docked) {
        loaded.undock();
      }
      beatCarrierFixture(CONTENT, loaded);
      step(loaded);
      expect(progressOf(loaded).stage).toBe(5);
    },
  );

  it("with the carrier placed and alive keeps it and its site", () => {
    const model = atStep({ deposited: last, stage: 4 });
    step(model);
    const { claim } = progressOf(model);
    expect(claim?.phase).toBe("active");
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject({ claim, stage: 4 });
    expect(loaded.objective).toBe(BEAT);
  });

  it("with the carrier beaten goes straight on", () => {
    const model = atStep({ deposited: second, stage: 3 });
    step(model);
    beatCarrierFixture(CONTENT, model);
    Object.assign(progressOf(model), { deposited: last, stage: 4 });
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject({ questComplete: true, stage: 5 });
  });

  it.each<[string, Partial<GalaxyProgress>, string]>([
    ["the approach done", { questComplete: true, stage: 5 }, APPROACH!],
    ["the holodisk held", { holodisk: true, questComplete: true, stage: 5 }, HOME!],
  ])("with %s keeps the carrier an extra encounter", (_when, progress, objective) => {
    const model = atStep({ deposited: last, stage: 4 });
    step(model);
    Object.assign(progressOf(model), progress);
    const loaded = relaunch(CONTENT, model.save());
    step(loaded);
    expect(progressOf(loaded)).toMatchObject(progress);
    expect(loaded.objective).toBe(objective);
    expect(place(loaded)).toMatchObject({ objective: false, optionalEncounter: true });
  });

  it("with the approach under way keeps flying it", () => {
    const model = atStep({ captainReleased: true, deposited: last, stage: 4 });
    step(model);
    delete progressOf(model).captainReleased;
    const scene = model.state.flight!.storyScene!;
    expect(scene).toMatchObject({ approach: { phase: "meet" }, id: "docking" });
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.flight!.storyScene).toEqual(scene);
    expect(progressOf(loaded).stage).toBe(5);
    expect(loaded.objective).toBe(APPROACH);
  });
});
