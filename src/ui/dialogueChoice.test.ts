import { afterEach, expect, it, vi } from "vitest";

import { showDialogueChoiceStatus } from "./dialogueChoice.ts";
import { STORY_CHOICE_QUEST_ICON_SIZE, units } from "./layout/index.ts";

afterEach(() => vi.unstubAllGlobals());

it("gives the quest icon and the completed tick one mark slot on a story choice", () => {
  const node = () => ({ dataset: {}, setAttribute: vi.fn(), style: {} as Record<string, string> });
  vi.stubGlobal("document", { createElement: node });
  const marks = (["quest", "completed"] as const).map((status) => {
    const append = vi.fn();
    const button = { append, setAttribute: vi.fn() } as unknown as HTMLButtonElement;
    showDialogueChoiceStatus(button, "Ask about the signal", status);
    return append.mock.calls[0]![0] as ReturnType<typeof node>;
  });
  expect(marks.map(({ dataset }) => dataset)).toEqual([
    { dialogueStatus: "quest" },
    { dialogueStatus: "completed" },
  ]);
  for (const { style } of marks) {
    expect(style).toMatchObject({
      flex: "none",
      textAlign: "center",
      width: units(STORY_CHOICE_QUEST_ICON_SIZE),
    });
  }
});
