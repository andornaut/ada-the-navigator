import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { shuffled } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../data/economy.ts";
import {
  LANDMARK_KINDS,
  LANDMARK_TUNING,
  type LandmarkGalaxy,
  type LandmarkKind,
  landmarkNameKey,
  type SharedLandmarkKind,
} from "../data/jobs.ts";
import { type LabelKey, labelKey } from "../data/labels.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { dropRandom } from "./drops.ts";
import { layoutCache, layoutKey } from "./layout/cache.ts";
import { worldLegacyStationsNear } from "./stations/primary/index.ts";
import { type LayoutContext, layoutOf } from "./world/index.ts";

// Each galaxy's landmarks (gameplay/quests.md "Landmarks"): nebulae, wrecks and beacons placed by
// the galaxy's layout, so they stay in the same places on every flight like stations. Flying close
// charts one; charted landmarks are saved with the galaxy's progress.

export interface LandmarkSite extends Vec {
  readonly nameWords?: string;
  readonly id: string;
  readonly kind: LandmarkKind;
  /** The player-string key of its name (landmarkNameKey). */
  readonly name: LabelKey;
}

/**
 * Fixed per-galaxy seeds. They place the landmarks of a galaxy without a layout of its own, and draw
 * the kinds of every layout that is not whole.
 */
export const LANDMARK_SEEDS: Readonly<Partial<Record<LandmarkGalaxy & GalaxyNumber, number>>> = {
  1: 0x1a4d_0101,
  2: 0x1a4d_0202,
  3: 0x1a4d_0303,
  4: 0x1a4d_0404,
  5: 0x1a4d_0505,
  6: 0x1a4d_0606,
};

/** Sets a game's own landmark layout apart from the other draws of its layout seed. */
const LAYOUT_SALT = 0x1a4d_0000;

/** The seed that places the galaxy's landmarks: the game's own, or the galaxy's fixed one. */
export function landmarkSeed(
  { layoutSeed }: LayoutContext,
  galaxy: GalaxyNumber,
): number | undefined {
  return layoutSeed === undefined ? LANDMARK_SEEDS[galaxy] : (layoutSeed ^ LAYOUT_SALT) >>> 0;
}

/** The seed that draws the landmarks' kinds and names: the galaxy's fixed one unless whole. */
export const identitySeed = (context: LayoutContext, galaxy: GalaxyNumber): number =>
  (context.whole ? landmarkSeed(context, galaxy) : LANDMARK_SEEDS[galaxy])!;

/**
 * The number (1 to 4) of the name that the `rank`th landmark of a kind takes, counting from 0: the
 * four names in turn, in quests.md's table order or, in a whole layout, an order of its own.
 */
export function landmarkNameOrder(
  context: LayoutContext,
  galaxy: GalaxyNumber,
): (kind: LandmarkKind, rank: number) => number {
  const orders = new Map<LandmarkKind, readonly number[]>();
  return (kind, rank) =>
    getOrInsertComputed(
      kind,
      () =>
        context.whole
          ? shuffled(
              dropRandom(identitySeed(context, galaxy), `landmark-names:${galaxy}:${kind}`),
              NAME_NUMBERS,
            )
          : NAME_NUMBERS,
      orders,
    )[rank % NAME_NUMBERS.length]!;
}

const NAME_NUMBERS: readonly number[] = [1, 2, 3, 4];

const sites = layoutCache<readonly LandmarkSite[]>();

/**
 * The galaxy's seeded kinds, a third of each in an order its seed shuffles. Their own stream keeps
 * the placement's positions unchanged.
 */
function seededKinds(galaxy: LandmarkGalaxy & GalaxyNumber, seed: number): SharedLandmarkKind[] {
  const per = LANDMARK_TUNING.retained.count / LANDMARK_KINDS.length;
  return shuffled(
    dropRandom(seed, `landmark-kinds:${galaxy}`),
    LANDMARK_KINDS.flatMap((kind) => Array.from({ length: per }, () => kind)),
  );
}

/**
 * The galaxy's landmarks in id order: within the charting circle, startDistance from the flight
 * start, spacing apart and placeClearance from every cell's full-layout station. A seed
 * shuffles the kinds, and each kind's names follow landmarkNameOrder in id order.
 */
export function retainedLandmarkSites(
  context: LayoutContext,
  galaxy: GalaxyNumber,
): readonly LandmarkSite[] {
  return sites(layoutKey(context, galaxy), () => placeRetained(context, galaxy));
}

function placeRetained(context: LayoutContext, galaxy: GalaxyNumber): readonly LandmarkSite[] {
  const seed = landmarkSeed(context, galaxy);
  if (seed === undefined) {
    return [];
  }
  const landmarkGalaxy = galaxy as LandmarkGalaxy & GalaxyNumber;
  const { placeClearance, spacing, startDistance } = LANDMARK_TUNING;
  const { count, radius } = LANDMARK_TUNING.retained;
  const layout = layoutOf(context);
  const next = dropRandom(seed, `landmarks:${galaxy}`);
  const kinds = seededKinds(landmarkGalaxy, identitySeed(context, galaxy));
  const names = landmarkNameOrder(context, galaxy);
  const named = { beacon: 0, nebula: 0, wreck: 0 };
  const placed: LandmarkSite[] = [];
  for (let attempt = 0; placed.length < count && attempt < LANDMARK_TUNING.attempts; attempt++) {
    // Uniform over the disc's area.
    const reach = Math.sqrt(next()) * radius;
    const angle = next() * Math.PI * 2;
    const at = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    if (
      reach < startDistance ||
      placed.some((site) => Math.hypot(site.x - at.x, site.y - at.y) < spacing) ||
      worldLegacyStationsNear(
        { ...layout, worldSide: GALAXY_SIDE },
        ECONOMY,
        galaxy,
        placeClearance,
        at,
      ).length > 0
    ) {
      continue;
    }
    const index = placed.length;
    const kind = kinds[index]!;
    placed.push({
      ...at,
      id: `landmark:${galaxy}:${index}`,
      kind,
      name: labelKey(landmarkNameKey(landmarkGalaxy, kind, names(kind, named[kind]++))),
    });
  }
  return placed;
}
