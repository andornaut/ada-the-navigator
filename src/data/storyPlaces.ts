import { ANDROMEDA_PLACES } from "./andromeda.ts";
import { NEEDLE_PLACES } from "./needle.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP } from "./phantom.ts";
import type { GalaxyNumber } from "./types.ts";

/** Story place spacing (gameplay/rules.md "Aboard and the galaxy map"), in world units. */
export const STORY_SPACING = {
  /** The least distance between two of a chapter's story places. */
  least: 6000,
  /** The longest leg a step flies between two of a chapter's story places. */
  longestLeg: 12000,
} as const;

/** How far the whale family stands from its current's centre line (gameplay/rules.md). */
export const FAMILY_CURRENT_DISTANCE = { least: 950, most: 1200 } as const;

/** A chapter's story places: the places its steps send Ada to. */
export interface ChapterStoryPlaces {
  /** In step order. The first has its own placement (gameplay/rules.md "First story place"). */
  readonly places: readonly string[];
  /** Places that keep their own placement rules; the others still keep their spacing. */
  readonly own: readonly string[];
  /** Places with a guard or a boss whose site a save remembers, kept away from stations for the fight. */
  readonly fights: readonly string[];
  /** Each pair a step flies between, in either direction, returns included. */
  readonly legs: readonly (readonly [string, string])[];
}

const [loom, practice, bobbin, braid, eye] = NEEDLE_PLACES;
const [settlement1, settlement2, settlement3] = PHANTOM_DESTINATIONS;

/**
 * Cartwheel's miner and visitors wait beside the hub and Needle's holodisk lies in the Eye's
 * layout, so neither is listed. Needle's Bobbin and Braid may lie any distance away, so they have
 * no leg; the same holds for Andromeda's lost ships. Andromeda's settlers' station and settlement
 * are the nearest seeded outposts, which keep their own rules; the dark beacon stands on its guide
 * line. Phantom
 * frees its settlements in any order, so every pair is a leg, and each can precede the flagship.
 */
export const STORY_PLACES: Readonly<Partial<Record<GalaxyNumber, ChapterStoryPlaces>>> = {
  1: {
    fights: ["workshop", "salvagers"],
    legs: [
      ["growers", "workshop"],
      ["workshop", "salvagers"],
    ],
    own: [],
    places: ["growers", "workshop", "salvagers"],
  },
  2: { fights: [], legs: [], own: [], places: ["hub"] },
  3: {
    fights: ["family", "holodisk"],
    legs: [
      ["whale", "family"],
      ["whale", "holodisk"],
    ],
    own: [],
    places: ["whale", "family", "holodisk"],
  },
  4: {
    fights: [],
    legs: [
      [loom, practice],
      [practice, eye],
    ],
    own: [practice, bobbin, braid],
    places: [loom, practice, bobbin, braid, eye],
  },
  5: {
    fights: [],
    legs: [[ANDROMEDA_PLACES.beacon, ANDROMEDA_PLACES.pip]],
    own: [ANDROMEDA_PLACES.beacon],
    places: [ANDROMEDA_PLACES.beacon, ANDROMEDA_PLACES.pip],
  },
  6: {
    fights: [],
    legs: [
      [settlement1, settlement2],
      [settlement1, settlement3],
      [settlement2, settlement3],
      [settlement1, PHANTOM_FLAGSHIP],
      [settlement2, PHANTOM_FLAGSHIP],
      [settlement3, PHANTOM_FLAGSHIP],
    ],
    own: [],
    places: [...PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP],
  },
};
