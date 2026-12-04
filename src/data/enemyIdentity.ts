import type { EnemyActorKind } from "./enemyActors.ts";
import { enemyRandom } from "./enemyRandom.ts";
import { GALAXY_ID, ROUTE, type RoutePosition } from "./galaxies.ts";
import type { SHIP_PHYSICS } from "./shipPhysics.ts";

export const PHANTOM_FLAGSHIP_ID = "phantomFlagship";
export const FLAGSHIP_SURRENDER_HP = 16;
export const WRECK_ID_PREFIX = "wreck:";
export const INDUSTRIAL_BODY_KEYS = ["retaliatorCargoHauler", "retaliatorMiningFreighter"] as const;
export type IndustrialBodyKey = (typeof INDUSTRIAL_BODY_KEYS)[number];
export type OrdinaryHeavy = "capital" | "frigate";
/** A retired narrow or compact hull profile, which older saves may record and no hull draws. */
export type HeavyHullProfile = "compact" | "narrow";
export const HULL_DESIGN_KEYS = [
  "capitalBroad",
  "capitalCrossbow",
  "capitalForked",
  "capitalManta",
  "capitalOutrigger",
  "frigateTwin",
] as const;
export type HullDesignKey = (typeof HULL_DESIGN_KEYS)[number];
/**
 * The galaxies whose frigates and capitals fly a design other than the class's own, by stable
 * galaxy id (art/enemy-redesign.md "Frigates" and "Capitals"). The others fly the class's own:
 * the Shoulder frigate and the Hammer capital.
 */
export const HULL_DESIGNS: Readonly<
  Record<OrdinaryHeavy, Readonly<Record<string, HullDesignKey>>>
> = {
  capital: {
    andromeda: "capitalBroad",
    cartwheel: "capitalOutrigger",
    needle: "capitalCrossbow",
    phantom: "capitalForked",
    whirlpool: "capitalManta",
  },
  frigate: { andromeda: "frigateTwin", needle: "frigateTwin", whirlpool: "frigateTwin" },
};
/** Every ambient pack's id, and so every ambient ship's, starts with this prefix. */
export const AMBIENT_PACK_PREFIX = "pack:";
/**
 * The design an ambient capital flies, by stable galaxy id (gameplay/ships.md "Ambient
 * admission"): the previous galaxy's boss hull, so it never looks like a boss Ada has not yet
 * met, and Phantom's own Forked fortress.
 */
export const AMBIENT_CAPITAL_HULLS: Readonly<Record<string, HullDesignKey>> = {
  andromeda: "capitalCrossbow",
  cartwheel: "capitalBroad",
  needle: "capitalManta",
  phantom: "capitalForked",
};
/**
 * A platform worker's body by its id prefix (gameplay/ships.md "Platforms"): a Cargo Hauler
 * patrols a wreck and a Mining Freighter traces an ore field's rocks.
 */
export const WORKER_ID_PREFIXES: Readonly<Record<IndustrialBodyKey, string>> = {
  retaliatorCargoHauler: "hauler:",
  retaliatorMiningFreighter: "miner:",
};
export type EnemyAssetKey =
  Exclude<keyof typeof SHIP_PHYSICS, "ada"> | "archie" | "hostileStation" | IndustrialBodyKey;
export type EnemyGeometryKey =
  EnemyAssetKey | HullDesignKey | "hostileStationAndromeda" | "hostileStationPhantom";

export interface EnemyIdentity {
  readonly archetype: EnemyActorKind;
  readonly id?: string | undefined;
  /** A retired profile; absent on every new hull. */
  readonly hullProfile?: HeavyHullProfile | undefined;
}

export function ordinaryHeavy(kind: EnemyActorKind): kind is OrdinaryHeavy {
  return kind === "capital" || kind === "frigate";
}

/** Whether a ship is an ambient capital: a capital in an ambient pack, never a named boss. */
export function ambientCapital({
  archetype,
  id,
}: Pick<EnemyIdentity, "archetype" | "id">): boolean {
  return archetype === "capital" && id !== undefined && id.startsWith(AMBIENT_PACK_PREFIX);
}

/**
 * The design an ordinary heavy flies in the galaxy `galaxyId`, where it is not the class's own:
 * an ambient capital's from AMBIENT_CAPITAL_HULLS, else the galaxy's. Admiral Archie's flagship
 * keeps its own design.
 */
export function hullDesign(
  { archetype, id }: Pick<EnemyIdentity, "archetype" | "id">,
  galaxyId: string | undefined,
): HullDesignKey | undefined {
  if (!ordinaryHeavy(archetype) || galaxyId === undefined || id === PHANTOM_FLAGSHIP_ID) {
    return undefined;
  }
  if (ambientCapital({ archetype, id }) && Object.hasOwn(AMBIENT_CAPITAL_HULLS, galaxyId)) {
    return AMBIENT_CAPITAL_HULLS[galaxyId];
  }
  const designs = HULL_DESIGNS[archetype];
  return Object.hasOwn(designs, galaxyId) ? designs[galaxyId] : undefined;
}

/** The galaxy whose capitals fly a capital design as their own, by stable galaxy id. */
export function hullDesignHome(design: string): string | undefined {
  return Object.entries(HULL_DESIGNS.capital).find(([, key]) => key === design)?.[0];
}

/** The class whose frames and hardpoints schema a hull design shares, or undefined for a class. */
export function hullDesignClass(key: string): "capital" | "frigate" | "retaliator" | undefined {
  if (INDUSTRIAL_BODY_KEYS.some((body) => body === key)) {
    return "retaliator";
  }
  if (!HULL_DESIGN_KEYS.some((design) => design === key)) {
    return undefined;
  }
  return key.startsWith("capital") ? "capital" : "frigate";
}

/** A saved hull profile, kept only where an ordinary ship could have carried one. */
export function isHeavyHullProfile(
  { archetype, id }: EnemyIdentity,
  value: unknown,
): value is HeavyHullProfile {
  return (
    ordinaryHeavy(archetype) &&
    Boolean(id && id !== PHANTOM_FLAGSHIP_ID && !id.startsWith("route:")) &&
    (value === "compact" || value === "narrow")
  );
}

/** Visual identity uses its own stream and never changes the gameplay archetype or world rolls. */
export function enemyAssetKey(identity: EnemyIdentity): EnemyAssetKey {
  if (identity.archetype === "capital" && identity.id === PHANTOM_FLAGSHIP_ID) {
    return "archie";
  }
  return retaliatorVariant(identity) ?? identity.archetype;
}

/** The retaliator hulls, rolled with equal weight in every galaxy: the Manta gunship first. */
const RETALIATOR_BODIES = [undefined, ...INDUSTRIAL_BODY_KEYS] as const;

/**
 * A retaliator's industrial body, or undefined for the Manta gunship, which flies the class's
 * own hull. Shares the rendering identity stream with idle navigation.
 */
export function retaliatorVariant(identity: EnemyIdentity): IndustrialBodyKey | undefined {
  if (identity.archetype !== "retaliator" || !identity.id) {
    return undefined;
  }
  const id = identity.id;
  const worker = INDUSTRIAL_BODY_KEYS.find((body) => id.startsWith(WORKER_ID_PREFIXES[body]));
  if (worker) {
    return worker;
  }
  return RETALIATOR_BODIES[
    Math.floor(enemyRandom(`retaliator-body:${identity.id}`)() * RETALIATOR_BODIES.length)
  ];
}

/**
 * The art family supplies station geometry while the actor and texture identities stay stable;
 * a frigate or capital takes its galaxy's design.
 */
export function enemyGeometryKey(
  identity: EnemyIdentity,
  position?: RoutePosition,
): EnemyGeometryKey {
  const galaxyId = position === undefined ? undefined : GALAXY_ID[ROUTE[position - 1]!];
  const design = hullDesign(identity, galaxyId);
  if (design) {
    return design;
  }
  if (identity.archetype === "hostileStation") {
    if (position === 4) {
      return "hostileStationAndromeda";
    }
    if (position === 6) {
      return "hostileStationPhantom";
    }
  }
  return enemyAssetKey(identity);
}

export function wreckEnemyId(id: string): string {
  return id.startsWith(WRECK_ID_PREFIX) ? id.slice(WRECK_ID_PREFIX.length) : id;
}
