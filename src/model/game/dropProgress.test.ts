import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import type { HeldActivity, HeldJob } from "../types.ts";
import { hasDropProgress } from "./dropProgress.ts";
import { dockedJobRows } from "./jobBoard.ts";

const flight = { galaxy: 3 } as const;
const pos = { x: 1, y: 2 };
const job: HeldJob = {
  id: "job:drop-test",
  item: "a parcel",
  kind: "job",
  reward: 10,
  rewardIsFinal: true,
  station: "issuer",
  target: { ...pos, id: "target" },
  type: "delivery",
};
const activity: HeldActivity = {
  id: "threadNeedle",
  kind: "activity",
  place: "elderLoom",
  reward: 10,
  rewardIsFinal: true,
};
const warning = "Dropping this will erase your progress on it.";

it("recognizes cargo pickup, tow attachment and entry into a hunt's search phase only", () => {
  expect(hasDropProgress(job, flight)).toBe(false);
  expect(hasDropProgress({ ...job, carrying: true }, flight)).toBe(true);
  expect(hasDropProgress({ ...job, type: "rescue" }, flight)).toBe(false);
  expect(hasDropProgress({ ...job, type: "rescue" }, { ...flight, tow: pos })).toBe(true);
  expect(hasDropProgress({ ...job, type: "hunt" }, flight)).toBe(false);
  expect(hasDropProgress({ ...job, entered: true, type: "hunt" }, flight)).toBe(true);
  expect(hasDropProgress({ ...job, type: "survey" }, flight)).toBe(false);
});

it("recognizes run-specific activity progress and ignores acceptance, drift and carried stock", () => {
  expect(hasDropProgress(activity, flight)).toBe(false);
  expect(hasDropProgress({ ...activity, cleanRun: false, lit: 0 }, flight)).toBe(false);
  expect(hasDropProgress({ ...activity, lit: 1 }, flight)).toBe(true);
  const calf = { ...pos, following: false, velocity: { x: 0, y: 1 } };
  const guide = { ...activity, id: "guideCalf" } as const;
  expect(hasDropProgress(guide, { ...flight, calf })).toBe(false);
  expect(hasDropProgress(guide, { ...flight, calf: { ...calf, following: true } })).toBe(true);
  const completed = [{ object: "activity:calf", task: "activity:3:guideCalf" }];
  const taskGuidance = { completed, pending: [] };
  expect(hasDropProgress(guide, { ...flight, calf, taskGuidance })).toBe(true);
  expect(hasDropProgress(guide, { calf, galaxy: 4, taskGuidance })).toBe(false);
  expect(hasDropProgress(guide, { ...flight, taskGuidance })).toBe(false);
  const courier = { patrolSpawned: true, position: pos };
  const run = { ...activity, courier, id: "courierRun", start: pos } as const;
  expect(hasDropProgress(run, flight)).toBe(false);
  expect(
    hasDropProgress({ ...run, courier: { ...courier, position: { x: 1, y: 3 } } }, flight),
  ).toBe(true);
  for (const scout of ["depart", "patrol", "return"] as const) {
    expect(
      hasDropProgress({ ...run, courier: { ...courier, approach: "scout", scout } }, flight),
    ).toBe(scout !== "depart");
  }
  expect(hasDropProgress({ ...run, courier: { ...courier, approach: "scout" } }, flight)).toBe(
    true,
  );
  for (const id of ["miningContract", "supplyRun", "dockRepairRun"] as const) {
    expect(hasDropProgress({ ...activity, carrying: true, id }, flight)).toBe(false);
  }
});

it("projects progress and issuing-station consequences independently on held rows", () => {
  const board = {
    activity: null,
    busy: true,
    galaxy: 2,
    held: job,
    jobText: () => ({ detail: "Deliver cargo.", title: "Parcel" }),
    label: (key: string) => CONTENT.labels[key] ?? "",
  } as const;
  const remote = "If you drop this job, you can only accept it again at Iris Station.";
  expect(dockedJobRows(board, [job])[0]?.dropWarning).toBeUndefined();
  expect(dockedJobRows({ ...board, dropLosesProgress: true }, [job])[0]?.dropWarning).toBe(warning);
  expect(dockedJobRows({ ...board, remoteIssuer: "Iris Station" }, [])[0]?.dropWarning).toBe(
    remote,
  );
  expect(
    dockedJobRows({ ...board, dropLosesProgress: true, remoteIssuer: "Iris Station" }, [])[0]
      ?.dropWarning,
  ).toBe(`${warning} ${remote}`);
  const featured = { held: true, id: activity.id, reward: activity.reward };
  const rows = dockedJobRows(
    { ...board, activity: featured, dropLosesProgress: true, galaxy: 4, held: undefined },
    [job],
  );
  expect(rows.map((row) => row.dropWarning)).toEqual([warning, undefined]);
});
