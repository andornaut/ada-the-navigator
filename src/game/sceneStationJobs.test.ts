import { expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { type JobType, STATION_JOB_TYPES } from "../data/jobs.ts";
import { labelKey } from "../data/labels.ts";
import STATION_JOB_BRIEFS from "../data/station-job-briefs.json" with { type: "json" };
import type { GalaxyNumber } from "../data/types.ts";
import type { JobRow } from "../model/game/gameModel.ts";
import { fill } from "../model/shop.ts";
import type { StationJob } from "../ui/station/index.ts";
import { stationJobs } from "./sceneUi.ts";

vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));

const label = (key: string) => CONTENT.labels[labelKey(key)];
function board(rows: readonly JobRow[], galaxy?: GalaxyNumber): readonly StationJob[] {
  const scene = { model: { jobBoard: () => rows, state: { flight: galaxy ? { galaxy } : null } } };
  return stationJobs(scene as unknown as Parameters<typeof stationJobs>[0], CONTENT.labels);
}

const job: JobRow = {
  detail: "Canonical objective",
  id: "actual-job",
  kind: "job",
  reward: 125,
  state: "held",
  title: "Exact target name",
  type: "survey",
};

it.each([1, 4, 6] as const)("projects every brief from actual flight galaxy %i", (galaxy) => {
  const rows = STATION_JOB_TYPES.map((type): JobRow => ({ ...job, type }));
  for (const [index, actual] of board(rows, galaxy).entries()) {
    const row = rows[index]!;
    const briefs: Readonly<Partial<Record<JobType, string>>> = STATION_JOB_BRIEFS[galaxy];
    const brief = briefs[STATION_JOB_TYPES[index]!];
    expect(actual).toEqual({
      ...row,
      ...(brief === undefined ? {} : { brief }),
      rewardText: fill(label("jobReward"), { amount: row.reward }),
    });
  }
});

it("keeps the existing objective and reward without adding a brief to activities", () => {
  const activity = { ...job, kind: "activity", type: "activity" } as const;
  expect(board([activity], 2)).toEqual([
    { ...activity, rewardText: fill(label("jobReward"), { amount: activity.reward }) },
  ]);
  expect(board([job])[0]).not.toHaveProperty("brief");
});
