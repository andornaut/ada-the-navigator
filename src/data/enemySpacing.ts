import type { EnemyArchetype } from "./enemyCatalog.ts";
import {
  ambientCapitalHulls,
  type EnemyGeometryKey,
  enemyGeometryKey,
  type EnemyIdentity,
  INDUSTRIAL_BODY_KEYS,
} from "./enemyIdentity.ts";
import { GALAXY_ID, ROUTE, type RoutePosition } from "./galaxies.ts";

/**
 * Each design's spacing radius in world units (gameplay/ships.md "Hulls"): the larger of half its
 * drawn length and half its drawn width. It sets spawn footprints, group member spacing, escort
 * rings and capital spacing, never hits.
 */
export const SPACING_RADII: Readonly<Record<EnemyGeometryKey, number>> = {
  archie: 65,
  capital: 85,
  capitalBroad: 75,
  capitalCrossbow: 88,
  capitalForked: 91,
  capitalManta: 82,
  capitalOutrigger: 81,
  fighter: 13,
  frigate: 63,
  frigateTwin: 58,
  hostileStation: 70,
  hostileStationAndromeda: 70,
  hostileStationPhantom: 70,
  interceptor: 20,
  platform: 37,
  retaliator: 30,
  retaliatorCargoHauler: 45,
  retaliatorMiningFreighter: 30,
  swarm: 8,
};

/** A ship's spacing radius at a route position: its design's. */
export function spacingRadius(position: RoutePosition, identity: EnemyIdentity): number {
  return SPACING_RADII[enemyGeometryKey(identity, position)];
}

/** The retaliator hulls: the Manta gunship, which flies the class's own design, and the bodies. */
const RETALIATOR_DESIGNS = ["retaliator", ...INDUSTRIAL_BODY_KEYS] as const;

/**
 * The largest spacing radius a ship of `archetype` can have at a route position, for bounds that
 * hold before its ship id is known: its galaxy's design's, or for a retaliator, which rolls its
 * hull from its ship id, its largest hull's, or for a capital the larger of its galaxy's design
 * and the ambient capital's.
 */
export function classSpacingRadius(position: RoutePosition, archetype: EnemyArchetype): number {
  if (archetype === "retaliator") {
    return Math.max(...RETALIATOR_DESIGNS.map((design) => SPACING_RADII[design]));
  }
  const own = spacingRadius(position, { archetype });
  if (archetype !== "capital") {
    return own;
  }
  const hulls = ambientCapitalHulls(GALAXY_ID[ROUTE[position - 1]!]);
  return Math.max(own, ...hulls.map((hull) => SPACING_RADII[hull]));
}
