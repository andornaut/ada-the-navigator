import type { GalaxyNumber } from "./types.ts";

/**
 * Each chapter's story objectives, by index, whose step names no place: the opening exploration
 * and Whirlpool's search for the whale's family. Every other story step reveals its destination
 * when it becomes current (gameplay/quests.md "Marker eligibility").
 */
export const UNNAMED_OBJECTIVES: Readonly<Record<GalaxyNumber, readonly number[]>> = {
  1: [0],
  2: [0],
  3: [0, 3],
  4: [0],
  5: [0],
  6: [0],
};
