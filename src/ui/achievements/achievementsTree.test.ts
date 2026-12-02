import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { describe, expect, it } from "vitest";

import { achievementsTree } from "./achievementsTree.ts";

const labels = {
  close: "Close",
  next: "Next",
  page: "{page}/{pages}",
  previous: "Previous",
  progress: "{have}/{need}",
  title: "Achievements",
};
const entry = {
  condition: "Condition",
  name: "Name",
  progress: { have: 3, need: 10 },
  unlocked: false,
};

describe("production Achievements configuration", () => {
  it("arranges native entries and leaves the Kit pager to the card", () => {
    const tree = achievementsTree({
      columnWidth: 293,
      entries: [entry, { ...entry, name: "Second" }, { ...entry, name: "Third" }],
      entryOffset: 6,
      labels,
      pagerHidden: false,
      rows: 2,
    });
    validateLayoutTree({ achievements: ["entries"], entry: [] }, tree);
    expect(Object.keys(tree.slots!)).toEqual(["entries"]);
    expect(tree.props).toEqual({
      card: {
        closeAction: "close-achievements",
        closeLabel: "Close",
        list: true,
        size: "large",
        title: "Achievements",
      },
      pagerHidden: false,
    });
    const group = tree.slots!.entries![0]!;
    if (group.kind !== "columns") {
      throw new Error("Expected structural columns");
    }
    expect(group.gap).toBe(16);
    expect(group.sizing).toEqual({
      mode: "tracks",
      tracks: [
        { kind: "fixed", size: 293 },
        { kind: "fixed", size: 293 },
      ],
    });
    const stacks = group.children.map((column) => {
      if (column.kind !== "stack") {
        throw new Error("Expected a structural column stack");
      }
      expect(column.gap).toBe(8);
      return column.children;
    });
    expect(stacks.map((stack) => stack.map((node) => node.key))).toEqual([
      ["entry:6", "entry:7"],
      ["entry:8"],
    ]);
    const item = stacks[0]![0]!;
    if (item.kind !== "component" || item.component !== "entry") {
      throw new Error("Expected native entry");
    }
    expect(item.props.entry).toBe(entry);
  });
  it("hides the pager for empty or single-page content", () => {
    const tree = achievementsTree({
      columnWidth: 320,
      entries: [],
      entryOffset: 0,
      labels,
      pagerHidden: true,
      rows: 0,
    });
    expect(tree.slots!.entries).toEqual([]);
    expect(tree.props.pagerHidden).toBe(true);
  });
});
