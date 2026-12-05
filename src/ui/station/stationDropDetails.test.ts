import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { stationDropTree } from "./stationDropDetails.ts";

const data = {
  cancelLabel: CONTENT.labels.jobDropCancel!,
  closeLabel: CONTENT.labels.close!,
  dropLabel: CONTENT.labels.jobDrop!,
  subject: "Survey",
  title: CONTENT.labels.jobDropTitle!,
};
describe("the production station detail tree", () => {
  it("includes the optional job brief without replacing the objective or changing the actions", () => {
    const plain = stationDropTree({ ...data, detail: "Find the target." });
    const withBrief = stationDropTree({
      ...data,
      brief: "Keeper brief.",
      detail: "Find the target.",
    });
    if (plain.kind !== "component" || withBrief.kind !== "component") {
      throw Error("Expected component");
    }
    expect(withBrief.slots?.body?.slice(0, 2)).toEqual(plain.slots?.body);
    expect(withBrief.slots?.body?.[2]).toMatchObject({
      key: "brief",
      props: { text: "Keeper brief." },
    });
    expect(withBrief.slots?.footer).toEqual(plain.slots?.footer);
  });

  it("leads a held station job's description without changing the subject or brief", () => {
    const tree = stationDropTree({
      ...data,
      brief: "Keeper brief.",
      detail: "Find the target.",
      lead: "Survey",
    });
    if (tree.kind !== "component") {
      throw Error("Expected component");
    }
    expect(tree.slots?.body).toMatchObject([
      { key: "subject", props: { text: data.subject } },
      { key: "detail", props: { lead: "Survey", text: "Find the target." } },
      { key: "brief", props: { text: "Keeper brief." } },
    ]);
  });
});
