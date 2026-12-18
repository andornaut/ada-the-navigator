import { TASK_COLORS } from "../data/taskCategories.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { units } from "./layout/index.ts";
import { MAP_COLORS, MAP_SYMBOL } from "./map/index.ts";

/**
 * The tracked badge (gameplay/quests.md "Tracked quest objective"): the destination glyph on a
 * disc in the quest's task tint, else generic cream, with the Map chip's ink edge. The tracked highlight's label pill
 * carries it, and so do a tracked quest's Quests row and Quest Details title.
 */
export const TRACKED_BADGE = { glyph: 12, size: 16 } as const;

/** The tracked badge's accessible name where it stands alone. */
export const TRACKED_BADGE_NAME = "Tracked";

export const TRACKED_BADGE_STYLE = `
.ada-tracked-badge{flex:none;display:inline-grid;place-items:center;box-sizing:border-box;
width:${units(TRACKED_BADGE.size)};height:${units(TRACKED_BADGE.size)};border-radius:50%;
background:var(--tracked-face,${TASK_COLORS.generic});
box-shadow:inset 0 0 0 ${units(MAP_SYMBOL.edge)} ${MAP_COLORS.ink};color:${MAP_COLORS.ink};
vertical-align:middle}
.ada-tracked-badge::before{content:"";width:${units(TRACKED_BADGE.glyph)};
height:${units(TRACKED_BADGE.glyph)};background:currentColor;
mask:url('${uiIconUrl("map-destination")}') center / contain no-repeat;
-webkit-mask:url('${uiIconUrl("map-destination")}') center / contain no-repeat}
@media (forced-colors:active){
  .ada-tracked-badge{forced-color-adjust:none;background:ButtonFace;
    box-shadow:inset 0 0 0 ${units(MAP_SYMBOL.edge)} ButtonText;color:ButtonText}
}
`;

/**
 * A tracked badge in a task tint. Standing alone it is an image named "Tracked"; inside the
 * highlight's label pill, which is hidden from assistive technology, it is decoration.
 */
export function createTrackedBadge(
  doc: Pick<Document, "createElement">,
  face: string,
  decorative = false,
): HTMLElement {
  const badge = doc.createElement("span");
  badge.className = "ada-tracked-badge";
  badge.style.setProperty("--tracked-face", face);
  if (decorative) {
    badge.setAttribute("aria-hidden", "true");
  } else {
    badge.setAttribute("role", "img");
    badge.setAttribute("aria-label", TRACKED_BADGE_NAME);
  }
  return badge;
}

/** Updates the badge while leaving the Details heading text and accessible name in place. */
export function syncTrackedTitleBadge(
  title: HTMLElement,
  face: string | null,
  placement: "inline" | "trailing" = "inline",
): void {
  const badge = title.querySelector<HTMLElement>(".ada-tracked-badge");
  const end = title.querySelector<HTMLElement>(".ada-tracked-title-end");
  if (face === null) {
    const label = end?.parentElement;
    if (label) {
      label.replaceChildren(label.textContent ?? "");
    } else {
      badge?.remove();
    }
    return;
  }

  if (badge) {
    badge.style.setProperty("--tracked-face", face);
    return;
  }

  if (placement === "trailing") {
    title.append(createTrackedBadge(document, face));
    return;
  }

  const label = title.children[title.children.length - 1];
  const text = label?.textContent;
  const lastWord = text?.match(/\S+\s*$/u);
  if (!label || !text || !lastWord) {
    return;
  }
  const tail = document.createElement("span");
  tail.className = "ada-tracked-title-end";
  tail.textContent = lastWord[0];
  tail.append(createTrackedBadge(document, face));
  label.textContent = text.slice(0, lastWord.index);
  label.append(tail);
}
