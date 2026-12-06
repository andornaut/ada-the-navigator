import type { DialogueText } from "../data/dialogueText.ts";
import { setDialogueText } from "./dialogueText.ts";

/** The production prose element shared by cards and typed layout ports. */
export function createProse(text = ""): HTMLParagraphElement {
  const prose = document.createElement("p");
  prose.className = "ada-prose";
  prose.textContent = text;
  return prose;
}

/** Standalone card copy, aligned separately from rows and narrative columns. */
export function createCardNote(): HTMLParagraphElement {
  const note = createProse();
  note.classList.add("ada-card-note");
  return note;
}

/** Leads a text run with a semantic label and adds a separator when there is body copy. */
export function setProseText(element: HTMLElement, text: DialogueText, lead?: string): void {
  if (!lead) {
    setDialogueText(element, text);
    return;
  }
  const document = element.ownerDocument;
  const label = document.createElement("strong");
  label.textContent = lead;
  if (!text) {
    element.replaceChildren(label);
    return;
  }
  const body = document.createElement("span");
  if (typeof text === "string") {
    body.textContent = ` · ${text}`;
  } else {
    setDialogueText(body, text);
    body.prepend(" · ");
  }
  element.replaceChildren(label, body);
}
