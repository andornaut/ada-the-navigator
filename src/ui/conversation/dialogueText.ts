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
  margin-inline-start:${units(INLINE_CONTROL.gap)};
  vertical-align:-0.15em
}
`;

/** Each valid ordered range keeps its words and adjacent decorative icon together. */
export function setDialogueText(element: HTMLElement, content: DialogueText): void {
  if (typeof content === "string") {
    element.textContent = content;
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
    word.append(text.slice(start, end), image);
    nodes.push(text.slice(offset, start), word);
    offset = end;
  }
  element.replaceChildren(...nodes, text.slice(offset));
}
