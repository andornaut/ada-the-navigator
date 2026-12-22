import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { describe, expect, it } from "vitest";

import { questsBodyTree } from "./questsBodyTree.ts";

const schema = {
  body: ["content"],
  heading: [],
  log: ["entries"],
  logEntry: [],
  objective: [],
  paragraph: [],
  quest: [],
  route: [],
  section: ["content"],
} as const;
describe("Quest body configuration", () => {
  it("keeps the log's stable IDs and canonical text without rendering attribution metadata", () => {
    const entries = [{ id: "transmission", speaker: "hidden", text: "Orders from fleet command." }];
    const tree = questsBodyTree({ entries, mode: "flightLog" });
    validateLayoutTree(schema, tree);
    expect(tree.slots!.content).toEqual([
      {
        component: "log",
        key: "flight-log",
        kind: "component",
        props: {},
        slots: {
          entries: [
            {
              component: "logEntry",
              key: "transmission",
              kind: "component",
              props: { id: "transmission", text: "Orders from fleet command." },
            },
          ],
        },
      },
    ]);
  });
  it("does not invent description, route endpoints, future steps or rewards", () => {
    const tree = questsBodyTree({
      mode: "detail",
      objectives: [],
      objectivesName: "Objectives",
      reward: { name: undefined, text: undefined },
    });
    expect(tree.slots!.content![0]).toMatchObject({ slots: { content: [] } });
    expect(tree.slots!.content?.map(({ key }) => key)).toEqual(["objective", "reward"]);
    expect(tree.slots!.content![1]).toMatchObject({ props: { name: undefined, text: undefined } });
  });
});
