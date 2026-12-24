import { randomInt, randomStream } from "@andornaut/game-kit/runtime/random";

import { STORY_LEAD_TUNING } from "../data/storyLeads.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { galaxyRoute } from "./campaignState.ts";

/**
 * The mapped percentage at which Astra leads Ada to the galaxy's unfound story place
 * (gameplay/rules.md "Unfound story place"). It derives from the geography seed, which every
 * flight and reload keeps and Restart draws again.
 */
export function storyLeadPercent(galaxy: GalaxyNumber, seed: number): number {
  const { least, most } = STORY_LEAD_TUNING.mapped;
  return randomInt(randomStream(seed, `story-lead:${galaxy}`), least, most + 1);
}

/** The places that can be a galaxy's first: any Phantom settlement, else the route's opener. */
export function storyLeadPlaces(galaxy: GalaxyNumber): readonly string[] {
  return galaxy === 6 ? galaxyRoute(galaxy) : galaxyRoute(galaxy).slice(0, 1);
}
