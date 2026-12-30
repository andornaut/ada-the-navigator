import type { EnemyArchetype } from "./enemyCatalog.ts";
import type { IndustrialBodyKey } from "./enemyIdentity.ts";
import { ORE_FIELD_LAYOUTS } from "./oreFieldLayouts.ts";
import type { GalaxyNumber } from "./types.ts";

/**
 * Cartwheel's ore fields (gameplay/ships.md): seeded clusters of ordinary rocks, placed like
 * stations. All values are provisional tuning in world units.
 */
export const ORE_FIELDS = {
  /**
   * Ordinary asteroids stay this far beyond the field's radius: chunk generation keeps them out
   * of `diameter / 2 + asteroidMargin` (600) around its centre, so a field holds only its rocks.
   */
  asteroidMargin: 150,
  /** Placement grid; fields sit in a central band, so neighbours stay `cellSize - jitter` apart. */
  cellSize: 4500,
  /** Chance that a cell holds an ore field. */
  chance: 0.7,
  /** Clearance from the hub, stations and quantum jump arrivals. */
  clearance: 1500,
  /** Inclusive rock count per field. */
  count: [12, 14] as const,
  /** Shares of fields a flight defends with a frigate and its escorts, and with a small group. */
  defence: { frigate: 0.05, group: 0.2 },
  /** How far out from the field's edge a defence may wait, nearest first. */
  defenceSteps: [0, 200, 400, 600, 800] as const,
  /** The kinds a defending group is drawn from, by the galaxy's roster weights. */
  defenders: ["swarm", "fighter", "interceptor"] as readonly EnemyArchetype[],
  /** Field diameter across its rock centres. */
  diameter: 2 * ORE_FIELD_LAYOUTS.radius,
  galaxies: [2] as readonly GalaxyNumber[],
  /** A guard stands this far beyond the field's edge. */
  guardGap: 160,
  jitter: 1500,
  /** Ore fields in one galaxy's own layout, drawn from its seed, both ends included. */
  perGalaxy: { max: 1375, min: 825 },
  /** Mined rocks return once Ada has mined out this many other fields since. */
  refillAfter: 5,
} as const;

/**
 * A platform's escort: one worker of a body, or drones numbering a draw within the galaxy's swarm
 * range at the platform (spawnerCatalog.ts escortCount).
 */
export type PlatformEscort =
  | { readonly archetype: "retaliator"; readonly body: IndustrialBodyKey }
  | { readonly archetype: "swarm" };

/**
 * Turret platforms guarding sites (gameplay/ships.md "Platforms"): each time a guarded site
 * loads, an unseeded draw gives it a platform at its edge with `chance`, placed and despawned
 * with its escort. Cartwheel's ore fields and Needle's and Phantom's environmental wrecks are
 * guarded. A wreck's platform stands an ore-field guard's gap beyond the wreck's footprint and
 * its own, at a seeded angle.
 */
export const PLATFORM_GUARDS = {
  chance: 0.4,
  escorts: {
    2: { archetype: "retaliator", body: "retaliatorMiningFreighter" },
    4: { archetype: "retaliator", body: "retaliatorCargoHauler" },
    // Phantom has no retaliators: its platforms bring drones.
    6: { archetype: "swarm" },
  } as Readonly<Partial<Record<GalaxyNumber, PlatformEscort>>>,
  wreckGalaxies: [4, 6] as readonly GalaxyNumber[],
  wreckGap: ORE_FIELDS.guardGap,
} as const;

/**
 * Whirlpool's hunting packs (gameplay/ships.md "Whirlpool roster"): a pack of hunters waits
 * near each whale destination, placed once per flight as Ada comes within `placeRange`.
 * Values are provisional tuning in world units.
 */
export const HUNTING_PACKS = {
  archetype: "fighter",
  /** Inclusive pack size. */
  count: [3, 4] as const,
  destinations: ["whale", "family"] as readonly string[],
  /** Pack centre from the destination, outside its exclusion zone. */
  distance: 520,
  /** A pack this close to the destination's route guard moves to the far side. */
  galaxies: [3] as readonly GalaxyNumber[],
  guardGap: 400,
  placeRange: 1536,
  /** Member spacing around the pack centre. */
  spread: 70,
} as const;

/**
 * Whirlpool's space currents (gameplay/rules.md): seeded open curved paths whose flow drifts
 * ships and pickups. All values are provisional tuning in world units and seconds.
 */
export const CURRENTS = {
  /** Placement grid; one current per occupied cell, confined to its inner band. */
  cellSize: 3400,
  /** Chance that a cell holds a current. */
  chance: 0.85,
  /** Clearance from stations, story destinations, landmarks and quantum jump arrivals. */
  clearance: 800,
  /** Debris rocks per 1000 world units of river. */
  debrisPerThousand: 1.2,
  /** Share of currents that carry a debris river. */
  debrisShare: 1 / 3,
  /** Flow fades in and out over this length at each end. */
  fade: 600,
  /** Inclusive path length range. */
  galaxies: [3] as readonly GalaxyNumber[],
  length: [3000, 8000] as const,
  /** Gap between a current's path and its cell's edge. */
  margin: 400,
  /**
   * Peak flow at the centre line, world units per second, at every engine level. It stays below
   * Ada's slowest towing speed, so she can always make way upstream.
   */
  peakFlow: 100,
  /** Currents in one galaxy's own layout, drawn from its seed, both ends included. */
  perGalaxy: { max: 2400, min: 1800 },
  /** Polyline points along each path. */
  samples: 48,
  /** Inclusive path width range. */
  width: [300, 500] as const,
} as const;
