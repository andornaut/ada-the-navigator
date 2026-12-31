import { describe, expect, it } from "vitest";

import { ACTIVITIES } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_REWARDS, JOB_TUNING } from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import { inRewardRange } from "../data/questRewards.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { supportEntropy } from "../testing/launch.ts";
import {
  besideSunflowerPlace,
  completeSunflowerChapter,
  readCards,
  useAtSunflowerPlace,
} from "../testing/sunflowerStory.fixture.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const OUTPOSTS = ["growers", "workshop", "salvagers"] as const;
const STORY_CARDS = ["grower", "workshop", "salvager", "deliveryComplete", "holodiskHandover"];

/** The open card, read afresh past the narrowing of a cleared one. */
const card = (model: GameModel): GameModel["state"]["dialogue"] => model.state.dialogue;

function sunflower(): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  model.state.dialogue = null;
  // Clover's own story, whose offer comes ahead of the growers' supply run, is over.
  Object.assign(model.state.progress[1], friendStoryOver(1));
  return model;
}

/**
 * Makes a station at least the delivery minimum from every outpost known, for their supply runs,
 * the nearest such station to the workshop.
 */
function knowSupplyStation(model: GameModel) {
  const flight = model.state.flight!;
  const outposts = OUTPOSTS.map((id) => besideSunflowerPlace(model, id));
  const workshop = outposts[OUTPOSTS.indexOf("workshop")]!;
  const gap = (from: { x: number; y: number }, site: { x: number; y: number }) =>
    Math.hypot(site.x - from.x, site.y - from.y);
  const station = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, workshop)
    .filter((site) => outposts.every((outpost) => gap(outpost, site) >= JOB_TUNING.delivery.min))
    .sort((a, b) => gap(workshop, a) - gap(workshop, b))[0]!;
  model.state.progress[1].stations = [station.id];
  return station;
}

describe("Sunflower's story cards", () => {
  it("play only at their stage: an outpost ahead of its stage offers no Talk", () => {
    const model = sunflower();
    useAtSunflowerPlace(model, "growers");
    expect(model.state.dialogue?.context).toBe("grower");
    readCards(model);
    besideSunflowerPlace(model, "salvagers");
    expect(model.contextAction).not.toBe("talk");
    model.interact();
    expect(STORY_CARDS).not.toContain(model.state.dialogue?.context);
  });

  it("never replay once the chapter is complete, and the workshop offers its supply run", () => {
    const model = sunflower();
    completeSunflowerChapter(model);
    const progress = model.state.progress[1];
    expect(progress).toMatchObject({ holodisk: true, questComplete: true, resolved: false });
    expect(model.screen).toBe("space");
    model.dismissNotice();
    // Before the home resolution, and after it with no known station far enough, no outpost
    // has an offer, so none offers Talk or replays its card.
    for (const resolved of [false, true]) {
      progress.resolved = resolved;
      for (const id of OUTPOSTS) {
        besideSunflowerPlace(model, id);
        expect(model.contextAction, id).not.toBe("talk");
        model.interact();
        expect(STORY_CARDS, id).not.toContain(model.state.dialogue?.context);
      }
    }
    const station = knowSupplyStation(model);
    for (const id of OUTPOSTS) {
      const issuer = besideSunflowerPlace(model, id);
      const distance = Math.hypot(station.x - issuer.x, station.y - issuer.y);
      const range =
        JOB_REWARDS[1]![
          distance >= JOB_TUNING.delivery.longFrom ? "deliveryLong" : "deliveryShort"
        ]!;
      expect(model.contextAction, id).toBe("talk");
      model.interact();
      const card = model.state.dialogue;
      expect(STORY_CARDS).not.toContain(card?.context);
      const quote = Number(/(\d+) Stardust$/u.exec(card?.text ?? "")?.[1]);
      expect(inRewardRange(range, quote), id).toBe(true);
      expect(card, id).toMatchObject({
        choices: [
          { id: "take", label: CONTENT.labels.activityTake },
          { id: "skip", label: CONTENT.labels.activitySkip },
        ],
        context: `activity:${id}`,
        text: `${CONTENT.labels[labelKey(ACTIVITIES[1]!.places[id]!)]}\n\n${quote} Stardust`,
      });
      model.choose("skip");
    }
  });

  it("refuse the workshop's Accept while a job or another outpost's run holds the slot", () => {
    const model = sunflower();
    completeSunflowerChapter(model);
    model.dismissNotice();
    model.state.progress[1].resolved = true;
    knowSupplyStation(model);
    model.state.tasks[1] = {
      id: "job:0",
      item: "an ore pod",
      kind: "job",
      reward: 35,
      rewardIsFinal: true,
      station: "s",
      target: { id: "", x: 0, y: 0 },
      type: "rescue",
    };
    besideSunflowerPlace(model, "workshop");
    model.interact();
    expect(card(model)?.choices[0]).toMatchObject({ id: "take", refused: true });
    model.choose("take");
    expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
    model.state.dialogue = null;
    model.state.tasks[1] = {
      id: "supplyRun",
      kind: "activity",
      place: "growers",
      reward: 200,
      rewardIsFinal: true,
    };
    besideSunflowerPlace(model, "workshop");
    model.interact();
    expect(card(model)?.choices[0]).toMatchObject({ id: "take", refused: true });
    model.choose("take");
    expect(model.state.notice).toBe(CONTENT.labels.activityBusy);
  });
});
