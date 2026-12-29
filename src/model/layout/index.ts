import { CURRENTS, ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { type LandmarkSite, retainedLandmarkSites } from "../retainedLandmarks.ts";
import { type LayoutContext, layoutOf } from "../world/index.ts";
import { layoutCache, layoutKey } from "./cache.ts";
import { obstacles } from "./clearance.ts";
import { type Current, placeCurrents } from "./currents.ts";
import { landmarkTotal, layoutStations, ORE_FIELD_KEEP, placeLandmarks } from "./landmarks.ts";
import { type PlacedOreField, placeOreFields } from "./oreFields.ts";
import { placeSites, type SeededSite } from "./sites.ts";

/**
 * One galaxy's places (gameplay/rules.md "Persistence and regeneration"). Each part is drawn once,
 * when first read, and keeps clear of the parts before it: the charting circle's landmarks, the
 * stations and settlements (stations/), ore fields, the other landmarks, currents and unnamed sites.
 */
interface GalaxyLayout {
  /** A whole layout's currents by cell key; each path is built when first read. */
  readonly currents: () => ReadonlyMap<string, () => Current>;
  readonly landmarks: () => readonly LandmarkSite[];
  /** A whole layout's ore fields by cell key. */
  readonly oreFields: () => ReadonlyMap<string, PlacedOreField>;
  /** A game's own unnamed sites by cell key. */
  readonly sites: () => ReadonlyMap<string, SeededSite>;
}

const layouts = layoutCache<GalaxyLayout>();

/** What `compute` returns, computed at the first call. */
function once<T>(compute: () => T): () => T {
  let kept: { readonly value: T } | undefined;
  return () => (kept ??= { value: compute() }).value;
}

const START = [{ x: 0, y: 0 }];

function drawLayout(layout: LayoutContext, galaxy: GalaxyNumber): GalaxyLayout {
  const { layoutSeed = 0, whole } = layout;
  const stations = once(() => layoutStations(layout, galaxy));
  const oreFields = once(() => {
    const keep = ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2;
    return placeOreFields(GALAXY_SIDE, galaxy, layoutSeed, [
      ...obstacles(keep, START),
      ...obstacles(keep, stations()),
      ...obstacles(ORE_FIELD_KEEP, retainedLandmarkSites(layout, galaxy)),
    ]);
  });
  const landmarks = once(() =>
    placeLandmarks(
      layout,
      landmarkTotal(layout, galaxy),
      galaxy,
      whole ? [...oreFields().values()] : [],
    ),
  );
  return {
    currents: once(() =>
      placeCurrents(
        GALAXY_SIDE,
        galaxy,
        layoutSeed,
        obstacles(CURRENTS.clearance, [...START, ...stations(), ...landmarks()]),
      ),
    ),
    landmarks,
    oreFields,
    sites: once(() => placeSites(GALAXY_SIDE, galaxy, layoutSeed, landmarks(), stations())),
  };
}

/** A galaxy's places in one layout, on the wrapped chart. */
export const galaxyLayout = (context: LayoutContext, galaxy: GalaxyNumber): GalaxyLayout =>
  layouts(layoutKey(context, galaxy), () => drawLayout(layoutOf(context), galaxy));
