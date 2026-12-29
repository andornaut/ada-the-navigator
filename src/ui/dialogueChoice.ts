import { uiIconUrl } from "../data/uiIconUrl.ts";
import { STORY_CHOICE_QUEST_ICON_SIZE, units } from "./layout/index.ts";

function questMarker(): HTMLImageElement {
  const image = document.createElement("img");
  image.alt = "";
  image.src = uiIconUrl("map-destination");
  image.style.height = units(STORY_CHOICE_QUEST_ICON_SIZE);
  return image;
}

export function showDialogueChoiceStatus(
  button: HTMLButtonElement,
  label: string,
  status: "completed" | "quest",
): void {
  const marker = status === "quest" ? questMarker() : document.createElement("span");
  if (status === "completed") {
    marker.textContent = "✓";
  }
  marker.dataset.dialogueStatus = status;
  marker.setAttribute("aria-hidden", "true");
  // Both marks take one slot and centre in it, so they share a column down a choice list.
  marker.style.flex = "none";
  marker.style.width = units(STORY_CHOICE_QUEST_ICON_SIZE);
  marker.style.textAlign = "center";
  button.setAttribute(
    "aria-label",
    `${label}, ${status === "quest" ? "Advances the quest" : "Topic completed"}`,
  );
  button.append(marker);
}

/**
 * A button on the route to the quest outcome keeps its Kit role and draws the story face
 * (art/controls.md "Story face").
 */
export function showStoryRoute(button: HTMLButtonElement, route = true): void {
  button.classList.toggle("ada-story-route", route);
}
