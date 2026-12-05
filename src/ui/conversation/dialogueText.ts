import type { DialogueIcon, DialogueText } from "../../data/dialogueText.ts";
import { INLINE_CONTROL } from "../../data/layout.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { units } from "../layout/index.ts";

const ICONS: Readonly<Record<DialogueIcon, string>> = {
  cargo: "icon-cargo-20",
  holodisk: "icon-holodisk-20",
  ore: "icon-ore-20",
  stardust: "icon-stardust-20",
  towing: "icon-tow-20",
};

export const DIALOGUE_TEXT_STYLE = `
.ada-dialogue-inline{
  white-space:nowrap
}
.ada-dialogue-inline > img{
  display:inline-block;
  width:${units(INLINE_CONTROL.icon)};
  height:${units(INLINE_CONTROL.icon)};
  margin-inline-end:${units(INLINE_CONTROL.gap)};
  vertical-align:-0.15em
}
`;

/** Offsets describe the original text and cannot be applied to a different wording. */
export function matchingDialogueText(text: string, inline?: DialogueText): DialogueText {
  return typeof inline === "object" && inline.text === text && inline.icons.length ? inline : text;
}

/** Each valid ordered range keeps its words and adjacent decorative icon together. */
export function setDialogueText(
  element: HTMLElement,
  content: DialogueText,
  renderRun?: (text: string) => readonly (Node | string)[],
): void {
  if (typeof content === "string") {
    if (renderRun) {
      element.replaceChildren(...renderRun(content));
    } else {
      element.textContent = content;
    }
    return;
  }
  const { icons, text } = content;
  const document = element.ownerDocument;
  const nodes: (Node | string)[] = [];
  let offset = 0;
  for (const { end, icon, start } of icons) {
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < offset ||
      end <= start ||
      end > text.length
    ) {
      continue;
    }
    const word = document.createElement("span");
    word.className = "ada-dialogue-inline";
    const image = document.createElement("img");
    image.src = uiIconUrl(ICONS[icon]);
    image.alt = "";
    image.setAttribute("aria-hidden", "true");
    word.append(image, text.slice(start, end));
    const gap = text.slice(offset, start);
    nodes.push(...(renderRun ? renderRun(gap) : [gap]), word);
    offset = end;
  }
  const tail = text.slice(offset);
  element.replaceChildren(...nodes, ...(renderRun ? renderRun(tail) : [tail]));
}
