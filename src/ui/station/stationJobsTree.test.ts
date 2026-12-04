import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { describe, expect, it } from "vitest";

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
  it.each(["held", "busy", "offer"] as const)(
    "retains the %s row's native presentation and identity",
    (state) => {
      const tree = stationJobRowTree(labels, { ...job, state });
      validateLayoutTree({ mark: [], name: [], row: ["parts"], well: [] }, tree);
      expect(tree.props).toEqual({
        ariaLabel: `Title, Detail, ${state === "held" ? "Active" : "45 Stardust"}`,
        id: job.id,
        state: { busy: "unaffordable", held: "inUse", offer: "forSale" }[state],
      });
      expect(tree.slots!.parts!.map((node) => node.key)).toEqual(["well", "name", "mark"]);
      expect(tree.slots!.parts![0]).toMatchObject({ props: { glyphType: "delivery" } });
      expect(tree.slots!.parts![2]).toMatchObject({
        props: {
          className: state === "held" ? "ada-owned" : "ada-price",
          text: state === "held" ? "Active" : "45",
        },
      });
    },
  );
  it("retains the canonical activity sheet without deriving live action policy", () => {
    const tree = stationJobRowTree(labels, { ...job, kind: "activity" });
    expect(tree.slots!.parts![0]).toMatchObject({ props: { glyphType: "activity" } });
  });

  it("leads only an activity's detail line with the Repeatable mark, its goal spoken in full", () => {
    for (const state of ["held", "busy", "offer"] as const) {
      const activity = stationJobRowTree(labels, { ...job, kind: "activity", state });
      expect(activity.slots!.parts![1]).toMatchObject({
        props: { detail: "Detail", repeatable: "Repeatable", title: "Title" },
      });
      expect(activity.props.ariaLabel).toContain("Detail");
      const plain = stationJobRowTree(labels, { ...job, state });
      expect(plain.slots!.parts![1]).not.toMatchObject({
        props: { repeatable: expect.anything() },
      });
    }
    // The cream icon, 6, the word, then 8 to the goal, which truncates (art/shop.md).
    const line = /\.ada-shop-level\.ada-job-detail\{([^}]+)\}/u.exec(STATION_STYLE)![1]!;
    expect(line).toContain(`gap:${units(SPACING.gap)}`);
    expect(STATION_STYLE).toMatch(/\.ada-job-goal\{[^}]*text-overflow:ellipsis/u);
    expect(STATION_STYLE).toMatch(
      new RegExp(
        `\\.ada-job-detail>\\.ada-repeatable\\{[^}]*--ada-repeat-icon:${COLOURS.cream}`,
        "u",
      ),
    );
  });
});
