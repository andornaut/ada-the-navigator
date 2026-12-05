import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { questReward, taskReward } from "../data/questRewards.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { completeActivity, validActivity } from "./activities.ts";
import { GameModel } from "./game/gameModel.ts";
import { acceptJob, type BoardContext, completeJob, stationBoard } from "./jobs.ts";
import { landmarkSites } from "./landmarks.ts";
import { stationsNear } from "./stations/index.ts";
import type { HeldJob } from "./types.ts";

const context: BoardContext = {
  galaxy: 1,
  hostiles: [],
  outposts: [],
  progress: { charted: [], stations: [] },
};

describe("saved quest reward boundaries", () => {
  it("reprices unaccepted legacy offers in their slots and saves a new final quote", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    game.state.economy.stardust = 175;
    const station = stationsNear(ECONOMY, 1, 20000, { x: 0, y: 0 })[0]!;
    const legacy = [
      {
        id: "old-survey",
        item: "",
        reward: 30,
        station: station.id,
        target: landmarkSites(1)[0]!,
        type: "survey",
      },
      {
        id: "lead:poi:1:0,0:0",
        item: "a seed pod",
        reward: 75,
        station: station.id,
        target: { id: "", x: station.x + 3000, y: station.y },
        type: "rescue",
      },
    ] as const;
    game.state.jobs.boards[1] = { [station.id]: [...legacy] };
    const restored = restoreSave(game.save())!;
    expect(restored.jobs.boards[1]?.[station.id]).toEqual(legacy);
    expect(restored.tasks[1]).toBeUndefined();
    expect(restored.economy).toEqual(game.state.economy);

    const offered = stationBoard(context, restored, station);
    expect(offered[0]).toEqual({ ...legacy[0], reward: 75, rewardIsFinal: true });
    expect(offered.at(-1)).toEqual({ ...legacy[1], reward: 150, rewardIsFinal: true });
    expect(acceptJob(1, station.id, legacy[0].id, restored, station)).toBe("accepted");
    const accepted = restoreSave(JSON.stringify(restored))!;
    expect(accepted.tasks[1]).toEqual({
      ...legacy[0],
      kind: "job",
      reward: 75,
      rewardIsFinal: true,
    });
    expect(taskReward(accepted.tasks[1]!)).toBe(75);
    expect(completeJob(context, null, accepted)).toBe(75);
    expect(completeJob(context, null, accepted)).toBe(0);
  });

  it("retains legacy supply base and pays its displayed reward once", () => {
    const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const station = stationsNear(ECONOMY, 1, 20000, { x: 0, y: 0 })[0]!;
    game.state.tasks[1] = {
      carrying: true,
      id: "supplyRun",
      kind: "activity",
      place: "growers",
      reward: 45,
      target: station,
    };
    const restored = restoreSave(game.save())!;
    expect(restored).not.toBeNull();
    expect(restored.tasks[1]?.reward).toBe(45);
    expect(completeActivity(1, restored)).toBe(200);
    expect(completeActivity(1, restored)).toBe(0);
  });

  it.each([30, 73, 100])(
    "preserves saved base %i and pays its displayed amount only once",
    (base) => {
      const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      const task: HeldJob = {
        id: "legacy-survey",
        item: "landmark",
        kind: "job",
        reward: base,
        station: stationsNear(ECONOMY, 1, 20000, { x: 0, y: 0 })[0]!.id,
        target: landmarkSites(1)[0]!,
        type: "survey",
      };
      game.state.tasks[1] = task;
      const balance = game.state.economy.stardust;
      const restored = restoreSave(game.save())!;
      expect(restored).not.toBeNull();
      expect(restored.tasks[1]?.reward).toBe(base);
      expect(restored.economy.stardust).toBe(balance);
      const expected = questReward(base);
      expect(completeJob(context, null, restored)).toBe(expected);
      expect(completeJob(context, null, restored)).toBe(0);
      expect(restored.economy.stardust).toBe(balance);
    },
  );

  it.each([
    [2, "miningContract", "hub", 180],
    [3, "guideCalf", "family", 105],
    [4, "threadNeedle", "elderLoom", 50],
    [5, "courierRun", "pip", 165],
  ] as const)(
    "keeps galaxy %i's accepted activity base valid through save and completion",
    (galaxy, id, place, base) => {
      const game = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      game.state.tasks[galaxy] = {
        id,
        kind: "activity",
        place,
        reward: base,
        ...(id === "miningContract" ? { deposited: 0 } : {}),
        ...(id === "threadNeedle" ? { lit: 0 } : {}),
        ...(id === "guideCalf" || id === "courierRun" ? { start: { x: 100, y: 100 } } : {}),
        ...(id === "courierRun"
          ? {
              courier: { patrolSpawned: false, position: { x: 100, y: 100 } },
              target: { id: "pip", x: 1000, y: 0 },
            }
          : {}),
      };
      const restored = restoreSave(game.save())!;
      expect(restored).not.toBeNull();
      expect(validActivity(galaxy, { ...restored.tasks[galaxy] })).toBe(true);
      expect(restored.tasks[galaxy]?.reward).toBe(base);
      expect(completeActivity(galaxy, restored)).toBe(questReward(base));
      expect(completeActivity(galaxy, restored)).toBe(0);
    },
  );
});
