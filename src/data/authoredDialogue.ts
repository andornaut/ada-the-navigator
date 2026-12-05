import type { DialogueIcon, DialogueInlineIcon, DialogueText } from "./dialogueText.ts";

type DialoguePart = string | { readonly text: string; readonly icon: DialogueIcon };

/** Build the visible wording and offsets from the same authored fragments. */
export function authoredDialogue(...parts: readonly DialoguePart[]): {
  readonly text: string;
  readonly inlineText: Exclude<DialogueText, string>;
} {
  let text = "";
  const icons: DialogueInlineIcon[] = [];
  for (const part of parts) {
    if (typeof part === "string") {
      text += part;
    } else {
      const start = text.length;
      text += part.text;
      icons.push({ end: text.length, icon: part.icon, start });
    }
  }
  return { inlineText: { icons, text }, text };
}
