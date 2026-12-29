import { describe, expect, it } from "vitest";

import { STATION_JOB_TYPE_LABELS, STATION_JOB_TYPES } from "../../data/jobs.ts";
import { SPACING } from "../../data/layout.ts";
import { COLOURS } from "../layout/core/colours.ts";
import { units } from "../layout/core/css.ts";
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
    expect(categories).toEqual(["Survey", "Delivery", "Rescue", "Search", "Bounty"]);
    expect(stationJobRowTree(labels, { ...job, detail: "" }).props.ariaLabel).toBe(
      "Title, Delivery, 45 Stardust",
    );
  });

  it("names only activities Repeatable and keeps their goal spoken in full", () => {
    for (const state of ["held", "busy", "offer"] as const) {
      const activity = stationJobRowTree(labels, { ...job, kind: "activity", state });
      expect(activity.slots!.parts![1]).toMatchObject({
        props: { detail: "Detail", repeatable: "Repeatable", title: "Title" },
      });
      expect(activity.slots!.parts![2]).toMatchObject({
        props: { text: state === "held" ? "Active" : "+45" },
      });
      expect(activity.props.ariaLabel).toContain("Title, Repeatable, Detail");
      expect(activity.slots!.parts![1]).not.toMatchObject({
        props: { lead: expect.anything() },
      });
      const plain = stationJobRowTree(labels, { ...job, state });
      expect(plain.slots!.parts![1]).not.toMatchObject({
        props: { repeatable: expect.anything() },
      });
    }
    const title = /\.ada-job-title\{([^}]+)\}/u.exec(STATION_STYLE)![1]!;
    expect(title).toContain(`gap:${units(SPACING.gap)}`);
    expect(STATION_STYLE).toMatch(
      new RegExp(
        `\\.ada-job-title>\\.ada-repeatable\\{[^}]*--ada-repeat-icon:${COLOURS.cream}`,
        "u",
      ),
    );
  });
});
