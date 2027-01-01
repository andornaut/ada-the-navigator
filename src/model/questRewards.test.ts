import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { JOB_REWARDS } from "../data/jobs.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { inRewardRange } from "../data/questRewards.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { completeActivity, validActivity } from "./activities.ts";
import { GameModel } from "./game/gameModel.ts";
import { type BoardContext, completeJob } from "./jobs.ts";
import { landmarkSites } from "./landmarks.ts";
import { stationsNear } from "./stations/index.ts";
import type { JobOffer } from "./types.ts";

const context: BoardContext = {
  galaxy: 1,
  hostiles: [],
  outposts: [],
  progress: { charted: [], stations: [] },
};

describe("saved quest reward boundaries", () => {
  const station = stationsNear(ECONOMY, 1, 20000, { x: 0, y: 0 })[0]!;
  const survey = {
    id: "survey",
    item: "",
    reward: 25,
    rewardIsFinal: true,
    station: station.id,
    target: landmarkSites({}, 1)[0]!,
    type: "survey",
  } as const;

  it.each(["offer", "held job"] as const)(
    "resets a save whose %s lacks a final amount",
    (where) => {
      const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      const place = (offer: JobOffer) => {
        if (where === "offer") {
          game.state.jobs.boards[1] = { [station.id]: [offer] };
        } else {
          game.state.tasks[1] = { ...offer, kind: "job" };
        }
      };
      place(survey);
      expect(restoreSave(game.save())).not.toBeNull();
      place(
        Object.fromEntries(
          Object.entries(survey).filter(([key]) => key !== "rewardIsFinal"),
        ) as unknown as JobOffer,
      );
      expect(restoreSave(game.save())).toBeNull();
    },
  );

  it("keeps a held job's final quote through save and pays it once", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    game.state.tasks[1] = { ...survey, kind: "job" };
    const balance = game.state.economy.stardust;
    const restored = restoreSave(game.save())!;
    expect(restored.tasks[1]?.reward).toBe(survey.reward);
    expect(inRewardRange(JOB_REWARDS[1]!.survey!, survey.reward)).toBe(true);
    expect(completeJob(context, null, restored)).toBe(survey.reward);
    expect(completeJob(context, null, restored)).toBe(0);
    expect(restored.economy.stardust).toBe(balance);
  });

  it.each([
    [2, "miningContract", "hub", 100],
    [3, "guideCalf", "family", 150],
    [4, "threadNeedle", "elderLoom", 110],
    [5, "courierRun", "pip", 180],
    [6, "dockRepairRun", PHANTOM_DESTINATIONS[0]!, 125],
  ] as const)(
    "keeps galaxy %i's accepted activity quote, whatever the current reward, valid through save and completion",
    (galaxy, id, place, reward) => {
      const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      game.state.tasks[galaxy] = {
        id,
        kind: "activity",
        place,
        reward,
        rewardIsFinal: true,
        ...(id === "miningContract" ? { shipmentOre: reward } : {}),
        ...(id === "threadNeedle" ? { lit: 0 } : {}),
        ...(id === "guideCalf" || id === "courierRun" ? { start: { x: 100, y: 100 } } : {}),
        ...(id === "dockRepairRun"
          ? { carrying: true, target: { id: PHANTOM_DESTINATIONS[1]!, x: 1000, y: 0 } }
          : {}),
        ...(id === "courierRun"
          ? {
              courier: { patrolSpawned: false, position: { x: 100, y: 100 } },
              target: { id: "pip", x: 1000, y: 0 },
            }
          : {}),
      };
      const restored = restoreSave(game.save())!;
      expect(restored).not.toBeNull();
      expect(validActivity({}, galaxy, { ...restored.tasks[galaxy] })).toBe(true);
      expect(restored.tasks[galaxy]?.reward).toBe(reward);
      expect(completeActivity(galaxy, restored)).toBe(reward);
      expect(completeActivity(galaxy, restored)).toBe(0);
    },
  );
});
