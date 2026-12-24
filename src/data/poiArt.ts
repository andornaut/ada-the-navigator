import type { LandmarkKind } from "./jobs.ts";
import type { GalaxyNumber } from "./types.ts";

/** A drawn art's extent in display px about its pivot, over all of its frames and layers. */
export interface DrawnRect {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/**
 * The drawn extents of the points of interest, from Art's manifests and public/art/jobs.json
 * (poiArt.test.ts derives them and fails when Art's art changes): each galaxy's station, each
 * outpost role and each landmark kind. A rock overlapping one passes beneath it (rockPassage.ts).
 */
export const POI_ART: {
  readonly landmarks: Readonly<Record<LandmarkKind, DrawnRect>>;
  readonly outposts: Readonly<Record<string, DrawnRect>>;
  readonly stations: Readonly<Record<GalaxyNumber, DrawnRect>>;
} = {
  landmarks: {
    beacon: { bottom: 35, left: -47.25, right: 47.25, top: -35 },
    crystalWeb: { bottom: 50.75, left: -50.75, right: 50.75, top: -50.75 },
    echoShell: { bottom: 38.5, left: -64.75, right: 64.75, top: -38.5 },
    eddy: { bottom: 49, left: -78.75, right: 78.75, top: -49 },
    geode: { bottom: 29.75, left: -61.25, right: 61.25, top: -29.75 },
    ghostLight: { bottom: 43.75, left: -43.75, right: 43.75, top: -43.75 },
    iceComet: { bottom: 33.25, left: -82.25, right: 82.25, top: -33.25 },
    nebula: { bottom: 112.5, left: -237.5, right: 237.5, top: -112.5 },
    oldGate: { bottom: 54.25, left: -56, right: 56, top: -54.25 },
    rogueMoon: { bottom: 52.5, left: -52.5, right: 52.5, top: -52.5 },
    seedCloud: { bottom: 31.5, left: -73.5, right: 73.5, top: -31.5 },
    spentMine: { bottom: 56, left: -61.25, right: 61.25, top: -56 },
    starNursery: { bottom: 55, left: -95, right: 95, top: -55 },
    sunstone: { bottom: 43.75, left: -43.75, right: 43.75, top: -43.75 },
    wreck: { bottom: 52.5, left: -96.25, right: 96.25, top: -52.5 },
  },
  outposts: {
    growers: { bottom: 72.581, left: -88.2, right: 88.2, top: -59.719 },
    salvagers: { bottom: 56.963, left: -80.85, right: 80.85, top: -53.287 },
    settlement: { bottom: 78.028, left: -72.319, right: 72.319, top: -51.385 },
    workshop: { bottom: 77.175, left: -91.875, right: 91.875, top: -55.125 },
  },
  stations: {
    1: { bottom: 115.5, left: -89.25, right: 89.25, top: -52.5 },
    2: { bottom: 65.626, left: -98.438, right: 98.438, top: -91.874 },
    3: { bottom: 84.656, left: -107.625, right: 107.625, top: -62.344 },
    4: { bottom: 39.375, left: -173.25, right: 173.25, top: -39.375 },
    5: { bottom: 87.938, left: -102.375, right: 102.375, top: -64.312 },
    6: { bottom: 109.594, left: -102.375, right: 102.375, top: -68.906 },
  },
};
