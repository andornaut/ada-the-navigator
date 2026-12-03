import { type Background, BACKGROUND_ART } from "../../data/storybook.ts";
import { roomBackground, type StoryPage } from "../../model/storybook.ts";

/** Whether a background is a variant of Ada's room, all of which share one strip in a run. */
export function isBedroom(key: Background): boolean {
  return (
    key in BACKGROUND_ART &&
    BACKGROUND_ART[key as keyof typeof BACKGROUND_ART].startsWith("story-ada-room")
  );
}

/** The room at the end of an overnight visit keeps that visit's explicit morning light. */
export function bedroomBackground(
  run: readonly StoryPage[] | undefined,
  key: Background,
): Background {
  return key === "adaRoom" ? roomBackground(run ?? []) : key;
}
