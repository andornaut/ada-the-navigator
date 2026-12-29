import { shuffled } from "@andornaut/game-kit/runtime/random";

import { ECONOMY } from "../../data/economy.ts";
import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import {
  LANDMARK_TUNING,
  LANDMARK_WORDS,
  type LandmarkGalaxy,
  type LandmarkKind,
  landmarkKinds,
  landmarkNameKey,
} from "../../data/jobs.ts";
import { labelKey } from "../../data/labels.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { dropRandom } from "../drops.ts";
import {
  identitySeed,
  landmarkNameOrder,
  landmarkSeed,
  type LandmarkSite,
  retainedLandmarkSites,
} from "../retainedLandmarks.ts";
import {
  retainedSettlementWithin,
  settlementsNear,
  type StationSite,
  worldStationsNear,
} from "../stations/index.ts";
import { type LayoutContext, layoutOf } from "../world/index.ts";
import { drawTotal } from "./cells.ts";
import { clearOf, obstacles } from "./clearance.ts";
import { fixedOreFieldsNear } from "./oreFields.ts";

/** Sets the roll that draws a galaxy's landmark total apart from its other draws. */
const TOTAL_SALT = 0x16;

/** A galaxy's landmarks, the retained ones included: a seeded draw from its layout's range. */
export function landmarkTotal(layout: LayoutContext, galaxy: GalaxyNumber): number {
  const seed = landmarkSeed(layout, galaxy);
  return seed === undefined
    ? 0
    : drawTotal(
        LANDMARK_TUNING.count[layout.layoutSeed === undefined ? "fixed" : "own"],
        seed ^ TOTAL_SALT,
      );
}

/**
 * The kinds of the landmarks after the retained ones, drawn evenly among the galaxy's five
 * (gameplay/quests.md "Landmarks"). Each list has its own shuffle, so more landmarks leave the
 * first list as it is.
 */
function addedKinds(count: number, galaxy: LandmarkGalaxy, seed: number): LandmarkKind[] {
  const { firstKinds, retained } = LANDMARK_TUNING;
  const own = landmarkKinds(galaxy);
  const list = (stream: string, from: number, to: number) =>
    shuffled(
      dropRandom(seed, `${stream}:${galaxy}`),
      Array.from(
        { length: Math.max(0, to - from) },
        (_, index) => own[(from - retained.count + index) % own.length]!,
      ),
    );
  return [
    ...list("expanded-landmark-kinds", retained.count, Math.min(count, firstKinds)),
    ...list("later-landmark-kinds", firstKinds, count),
  ];
}

/** Clearance of a landmark from an ore field's centre. */
export const ORE_FIELD_KEEP = ORE_FIELDS.diameter / 2 + LANDMARK_TUNING.placeClearance;

/** Whether a settlement, or a field of a layout that keeps the fixed ones, stands too near. */
function fixedOrSettled(layout: LayoutContext, galaxy: GalaxyNumber, at: Vec): boolean {
  const { placeClearance } = LANDMARK_TUNING;
  if (galaxy === 5) {
    return layout.layoutSeed === undefined
      ? settlementsNear(layout, ECONOMY, placeClearance, at).length > 0
      : retainedSettlementWithin(
          { ...layout, worldSide: GALAXY_SIDE },
          ECONOMY,
          placeClearance,
          at,
        );
  }
  return !layout.whole && fixedOreFieldsNear({}, galaxy, ORE_FIELD_KEEP, at).length > 0;
}

/** Every station of the wrapped chart. */
export const layoutStations = (layout: LayoutContext, galaxy: GalaxyNumber): StationSite[] =>
  worldStationsNear({ ...layout, worldSide: GALAXY_SIDE }, ECONOMY, galaxy, GALAXY_SIDE, {
    x: 0,
    y: 0,
  });

/** Places a galaxy's landmarks in index order; a higher count only adds to the end. */
export function placeLandmarks(
  context: LayoutContext,
  count: number,
  galaxy: GalaxyNumber,
  oreFields: readonly Vec[] = [],
): readonly LandmarkSite[] {
  const layout = layoutOf(context);
  const seed = landmarkSeed(layout, galaxy)!;
  const retained = retainedLandmarkSites(layout, galaxy);
  const placed = [...retained];
  const { attempts, placeClearance, radius, spacing, startDistance } = LANDMARK_TUNING;
  // The flight's wrapped station layout, so a landmark keeps its clearance from every station.
  const standing = [
    ...obstacles(placeClearance, layoutStations(layout, galaxy)),
    ...obstacles(ORE_FIELD_KEEP, oreFields),
  ];
  const kinds = addedKinds(count, galaxy as LandmarkGalaxy, identitySeed(context, galaxy));
  const names = landmarkNameOrder(layout, galaxy);
  const ranks = new Map<string, number>();
  const next = dropRandom(seed, `expanded-landmarks:${galaxy}`);
  for (let attempt = 0; placed.length < count && attempt < attempts; attempt++) {
    const reach = Math.sqrt(next()) * radius;
    const angle = next() * Math.PI * 2;
    const at = { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    if (
      reach < startDistance ||
      placed.some((site) => Math.hypot(site.x - at.x, site.y - at.y) < spacing)
    ) {
      continue;
    }
    if (!clearOf(GALAXY_SIDE, standing, at) || fixedOrSettled(layout, galaxy, at)) {
      continue;
    }
    const index = placed.length;
    const kind = kinds[index - retained.length]!;
    const rank = layout.whole ? (ranks.get(kind) ?? 0) : index;
    ranks.set(kind, rank + 1);
    placed.push({
      ...at,
      id: `landmark:${galaxy}:${index}`,
      kind,
      name: labelKey(landmarkNameKey(galaxy as LandmarkGalaxy, kind, names(kind, rank))),
    });
  }
  // The nth new landmark sharing a base name, by index over the full placement, takes the nth word
  // of the list, which a whole layout shuffles for each base name.
  const words = (name: string) =>
    layout.whole
      ? shuffled(dropRandom(identitySeed(layout, galaxy), `landmark-words:${name}`), LANDMARK_WORDS)
      : LANDMARK_WORDS;
  return placed.map((site, index) => {
    if (index < retained.length) {
      return site;
    }
    const rank = ranks.get(site.name) ?? 0;
    ranks.set(site.name, rank + 1);
    return { ...site, nameWords: landmarkWord(rank, words(site.name)) };
  });
}

/**
 * The qualifier for the `rank`th new landmark sharing a base name, counting from 0. Past the list,
 * which no galaxy's placement reaches, the word repeats after a leading word for each pass, which
 * keeps the first 2,550 ranks distinct.
 */
export function landmarkWord(rank: number, words: readonly string[] = LANDMARK_WORDS): string {
  const word = words[rank % words.length]!;
  const pass = Math.floor(rank / words.length);
  return pass === 0 ? word : `${words[(pass - 1) % words.length]!} ${word}`;
}
