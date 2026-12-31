import { describe, expect, it } from "vitest";

import { STATION_JOB_TYPE_LABELS, STATION_JOB_TYPES } from "../../data/jobs.ts";
import { COLOURS } from "../layout/core/colours.ts";
import { STATION_STYLE } from "../layout/stationStyle.ts";
import type { StationJob } from "./station.ts";
import { stationJobRowTree } from "./stationJobsTree.ts";

const labels = { jobActive: "Active", repeatable: "Repeatable" };
const job: StationJob = {
  detail: "Detail",
  id: "opaque-job",
  kind: "job",
  reward: 45,
  rewardText: "45 Stardust",
  state: "offer",
  title: "Title",
  type: "delivery",
};
describe("native Jobs configuration", () => {
  it("uses the station job labels and leaves each objective and glyph in its existing slot", () => {
    const categories = STATION_JOB_TYPES.map((type) => {
      const row = stationJobRowTree(labels, { ...job, type });
      const [well, name, reward] = row.slots!.parts!;
      expect(reward).toMatchObject({ props: { className: "ada-price", text: "+45" } });
      expect(well).toMatchObject({ props: { glyphType: type } });
      const lead = STATION_JOB_TYPE_LABELS[type];
      expect(name).toMatchObject({ props: { detail: "Detail", lead, title: "Title" } });
      expect(row.props.ariaLabel).toBe(`Title, ${lead} · Detail, 45 Stardust`);
      return lead;
    });
    expect(categories).toEqual(["Survey", "Delivery", "Rescue", "Search", "Bounty", "Rematch"]);
    expect(stationJobRowTree(labels, { ...job, detail: "" }).props.ariaLabel).toBe(
      "Title, Delivery, 45 Stardust",
    );
  });

  it("gives an activity a job's two lines: its goal, then its name and the Repeatable mark", () => {
    for (const state of ["held", "busy", "offer"] as const) {
      const activity = stationJobRowTree(labels, {
        ...job,
        kind: "activity",
        name: "Mining contract",
        state,
        type: "activity",
      });
      expect(activity.slots!.parts![1]).toMatchObject({
        props: { detail: "", lead: "Mining contract", repeatable: "Repeatable", title: "Title" },
      });
      expect(activity.slots!.parts![2]).toMatchObject({
        props: { text: state === "held" ? "Active" : "+45" },
      });
      expect(activity.props.ariaLabel).toBe(
        `Title, Mining contract · Repeatable, ${state === "held" ? "Active" : "45 Stardust"}`,
      );
      const plain = stationJobRowTree(labels, { ...job, state });
      expect(plain.slots!.parts![1]).not.toMatchObject({
        props: { repeatable: expect.anything() },
      });
    }
    expect(STATION_STYLE).toMatch(
      new RegExp(
        `\\.ada-job-detail>\\.ada-repeatable\\{[^}]*--ada-repeat-icon:${COLOURS.cream}`,
        "u",
      ),
    );
  });
});
