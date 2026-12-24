import { type ChapterStoryPlaces, STORY_PLACES, STORY_SPACING } from "../data/storyPlaces.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { dropRandom } from "./drops.ts";
import { type WorldContext, worldDistance } from "./world/index.ts";

/** Candidate distances step this far inside the spacing range. */
const RING_STEP = 500;
/** Candidate bearings per distance. */
const SPOKES = 24;

/** Whether `id` is one of the galaxy's story places. */
export function isStoryPlace(galaxy: GalaxyNumber, id: string): boolean {
  return STORY_PLACES[galaxy]?.places.includes(id) ?? false;
}

/**
 * The chapter whose spacing places `id`: a listed story place after its chapter's first that
 * keeps no placement rules of its own; null otherwise.
 */
export function spacedStoryChapter(galaxy: GalaxyNumber, id: string): ChapterStoryPlaces | null {
  const chapter = STORY_PLACES[galaxy];
  return chapter &&
    chapter.places.includes(id) &&
    chapter.places[0] !== id &&
    !chapter.own.includes(id)
    ? chapter
    : null;
}

function leg(chapter: ChapterStoryPlaces, id: string, other: string): boolean {
  return chapter.legs.some(([a, b]) => (a === id && b === other) || (a === other && b === id));
}

/**
 * Whether `point` keeps `id` at least the least spacing from each placed story place, and within
 * the longest leg of each placed place a step flies between them.
 */
export function storyPlaceClear(
  world: WorldContext,
  chapter: ChapterStoryPlaces,
  placed: ReadonlyMap<string, Vec>,
  id: string,
  point: Vec,
): boolean {
  for (const [other, at] of placed) {
    if (other === id) {
      continue;
    }
    const apart = worldDistance(world, at, point);
    if (
      apart < STORY_SPACING.least ||
      (leg(chapter, id, other) && apart > STORY_SPACING.longestLeg)
    ) {
      return false;
    }
  }
  return true;
}

/**
 * The placed place `id` is measured from: its latest leg partner in step order, else the latest
 * placed story place; null when none is placed.
 */
export function storyPlaceOrigin(
  chapter: ChapterStoryPlaces,
  placed: ReadonlyMap<string, Vec>,
  id: string,
): Vec | null {
  const earlier = chapter.places.filter((other) => other !== id && placed.has(other)).reverse();
  const from = earlier.find((other) => leg(chapter, id, other)) ?? earlier[0];
  return from === undefined ? null : placed.get(from)!;
}

/**
 * Seeded, ordered candidates inside the spacing range of `from`: the seed's preferred distance
 * first, then the nearer distances, each on bearings from the seed's own starting bearing.
 */
export function* storyPlaceCandidates(seed: number, id: string, from: Vec): Iterable<Vec> {
  const next = dropRandom(seed, `story:${id}`);
  const start = next() * Math.PI * 2;
  const { least, longestLeg } = STORY_SPACING;
  const rings = Math.floor((longestLeg - least) / RING_STEP);
  const radii = Array.from({ length: rings }, (_, index) => least + (index + 0.5) * RING_STEP);
  // The seed prefers a distance in the middle half of the range.
  const preferred = least + (longestLeg - least) * (0.25 + next() * 0.5);
  radii.sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || a - b);
  for (const radius of [preferred, ...radii]) {
    for (let spoke = 0; spoke < SPOKES; spoke++) {
      const angle = start + (spoke * Math.PI * 2) / SPOKES;
      yield { x: from.x + Math.cos(angle) * radius, y: from.y + Math.sin(angle) * radius };
    }
  }
}
