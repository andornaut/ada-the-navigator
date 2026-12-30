import { STORY_CALL_ACTIONS, type StoryCall, storyCallCopy } from "../../data/storyCalls.ts";
import type { DialogueState } from "../types.ts";

/** A story call on its first page (gameplay/rules.md "Story calls"). */
export function storyCallPanel(call: StoryCall): DialogueState {
  const { lines, party } = storyCallCopy(call);
  return {
    choices: [{ id: "continue", label: STORY_CALL_ACTIONS[call] ?? "Continue" }],
    context: call,
    page: 0,
    presentation: { category: "story" },
    text: lines[0]!.text,
    title: party,
  };
}
