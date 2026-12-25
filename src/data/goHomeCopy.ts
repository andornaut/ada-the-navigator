import type { GalaxyNumber } from "./types.ts";

/** Astra's line the first time Go home shows in each galaxy (gameplay/player-copy.md). */
export const GO_HOME_LINES: Readonly<Record<GalaxyNumber, string>> = {
  1: "The outposts have each other now. Let's go home, Ada. Press {useIcon} when you're ready.",
  2: "Mica has friends at the hub now. Let's go home and see yours. Press {useIcon} when you're ready.",
  3: "Marlo's family is together again. Let's go home to yours. Press {useIcon} when you're ready.",
  4: "The Eye is lit, and we have the disk. Let's go home, Ada. Press {useIcon} when you're ready.",
  5: "The beacon is guiding everyone again. Let's find our own way home. Press {useIcon} when you're ready.",
  6: "We found every last disk. Let's go home, Ada. Press {useIcon} when you're ready.",
};

/** The line's id, saved once it shows. */
export function goHomeCueId(galaxy: GalaxyNumber): string {
  return `chapter:cue:home:${galaxy}`;
}
