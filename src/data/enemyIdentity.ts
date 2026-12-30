import { randomPick } from "@andornaut/game-kit/runtime/random";

import type { EnemyActorKind } from "./enemyActors.ts";
import { enemyRandom } from "./enemyRandom.ts";
import { GALAXY_ID, ROUTE, type RoutePosition } from "./galaxies.ts";
import type { SHIP_PHYSICS } from "./shipPhysics.ts";

export const PHANTOM_FLAGSHIP_ID = "phantomFlagship";
/** Each boss's hull HP by route position (gameplay/ships.md "Enemy weapons"). */
const BOSS_HULL_HP = {
  1: 100,
  2: 110,
  3: 120,
  4: 130,
  5: 135,
  6: 160,
} as const satisfies Record<RoutePosition, number>;

/** The hull HP of the boss at a route position, Archie's flagship included. */
export function bossHullHp(position: RoutePosition): number {
  return BOSS_HULL_HP[position];
}

/** The flagship surrenders at this share of its hull. */
const FLAGSHIP_SURRENDER_SHARE = 0.05;
export const FLAGSHIP_SURRENDER_HP = FLAGSHIP_SURRENDER_SHARE * bossHullHp(6);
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
/** A capital hull: the class's own, Hammer, or a capital design. */
export type CapitalHull = "capital" | HullDesignKey;
/**
 * Ambient capitals always fly from this route position on, Needle's; before it, only once the
 * galaxy is cleared (gameplay/ships.md).
 */
const AMBIENT_CAPITALS_FROM: RoutePosition = 3;

/** The boss hull of the galaxy at a route position: its capitals' own hull. */
function bossHull(position: RoutePosition): CapitalHull {
  const designs = HULL_DESIGNS.capital;
  const galaxyId = GALAXY_ID[ROUTE[position - 1]!];
  return Object.hasOwn(designs, galaxyId) ? designs[galaxyId]! : "capital";
}

/** The route position whose boss hull `hull` is. */
export function capitalHullPosition(hull: CapitalHull): RoutePosition {
  const position = ROUTE.findIndex((_, index) => bossHull((index + 1) as RoutePosition) === hull);
  return (position + 1) as RoutePosition;
}

/**
 * The hulls ambient capitals fly in the galaxy `galaxyId`, each with equal weight
 * (gameplay/ships.md "Ambient admission"): every earlier galaxy's boss hull, so none looks like
 * a boss Ada has not yet met. The route's last galaxy adds its own, and so does each galaxy before
 * AMBIENT_CAPITALS_FROM, whose capitals fly only once its boss is beaten.
 */
export function ambientCapitalHulls(galaxyId: string): readonly CapitalHull[] {
  const position = ROUTE.findIndex((galaxy) => GALAXY_ID[galaxy] === galaxyId) + 1;
  if (position < 1) {
    return [];
  }
  const own = position < AMBIENT_CAPITALS_FROM || position === ROUTE.length;
  const last = own ? position : position - 1;
  return Array.from({ length: last }, (_, index) => bossHull((index + 1) as RoutePosition));
}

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
 * The hull an ambient capital flies in the galaxy `galaxyId`, by a stable draw on its own identity
 * stream from ambientCapitalHulls; undefined for any other ship or where none fly.
 */
export function ambientCapitalHull(
  identity: Pick<EnemyIdentity, "archetype" | "id">,
  galaxyId: string | undefined,
): CapitalHull | undefined {
  if (galaxyId === undefined || !ambientCapital(identity)) {
    return undefined;
  }
  const hulls = ambientCapitalHulls(galaxyId);
  if (!hulls.length) {
    return undefined;
  }
  return randomPick(enemyRandom(`ambient-capital-hull:${identity.id}`), hulls);
}

/**
 * The route position whose capital hull HP, mount tier and loadout a ship at `position` carries
 * (gameplay/ships.md "Ambient admission"): an ambient capital's hull's galaxy, else its own.
 */
export function hullPosition(
  identity: Pick<EnemyIdentity, "archetype" | "id">,
  position: RoutePosition,
): RoutePosition {
  const hull = ambientCapitalHull(identity, GALAXY_ID[ROUTE[position - 1]!]);
  return hull ? capitalHullPosition(hull) : position;
}

/**
 * The design an ordinary heavy flies in the galaxy `galaxyId`, where it is not the class's own:
 * an ambient capital's drawn hull, else the galaxy's. Admiral Archie's flagship keeps its own
 * design.
 */
export function hullDesign(
  { archetype, id }: Pick<EnemyIdentity, "archetype" | "id">,
  galaxyId: string | undefined,
): HullDesignKey | undefined {
  if (!ordinaryHeavy(archetype) || galaxyId === undefined || id === PHANTOM_FLAGSHIP_ID) {
    return undefined;
  }
  const ambient = ambientCapitalHull({ archetype, id }, galaxyId);
  if (ambient) {
    return ambient === "capital" ? undefined : ambient;
  }
  const designs = HULL_DESIGNS[archetype];
  return Object.hasOwn(designs, galaxyId) ? designs[galaxyId] : undefined;
}

/** The galaxy whose capitals fly a capital hull as their own, by stable galaxy id. */
export function hullDesignHome(hull: string): string | undefined {
  return hull === "capital"
    ? GALAXY_ID[ROUTE[0]!]
    : Object.entries(HULL_DESIGNS.capital).find(([, key]) => key === hull)?.[0];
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
  return randomPick(enemyRandom(`retaliator-body:${identity.id}`), RETALIATOR_BODIES);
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
