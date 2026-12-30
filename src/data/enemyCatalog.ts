import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import type { EnemyActorKind } from "./enemyActors.ts";
import { ENEMY_SIZE_RATIOS, hullSizeRatio } from "./enemyDimensions.ts";
import { enemyEnginePhysics } from "./enemyEngineLevels.ts";
import {
  bossHullHp,
  type EnemyGeometryKey,
  enemyGeometryKey,
  type HeavyHullProfile,
  hullPosition,
  ordinaryHeavy,
  PHANTOM_FLAGSHIP_ID,
} from "./enemyIdentity.ts";
import { ART_FRONT_GUN_MOUNTS } from "./enemyMuzzles.ts";
import { ENEMY_FORWARD_GUNS, type ForwardGuns } from "./enemyNavigation.ts";
import {
  enemySharedMountRate,
  frontGunWeapon,
  HEAVY_SIGNATURES,
  HOSTILE_STATION_SIGNATURE,
  hostileStationWeapon,
  namedCapitalBoss,
  PLATFORM_SIGNATURE,
  platformMountWeapon,
  platformSignatureTiers,
  type PlatformWeapon,
  signatureLoadout,
  SMALL_CRAFT_SECOND_WEAPONS,
  SMALL_CRAFT_SIGNATURES,
} from "./enemySignatures.ts";
import { enemyWeaponLevel } from "./enemyWeaponLevels.ts";
import { byPosition, ROUTE_POSITION, type RoutePosition } from "./galaxies.ts";
import { hostileStationDefinition } from "./hostileStations.ts";
import {
  ENEMY_HOME_RADIUS,
  enemyPerception,
  PREFERRED_RANGES,
  type PreferredRange,
} from "./ranges.ts";
import { SHIP_PHYSICS, type ShipPhysics } from "./shipPhysics.ts";
import type { EnemyOnlyWeapon, EnemyWeapon, GalaxyNumber, Weapon, WeaponLevel } from "./types.ts";
import {
  definitionSpeed,
  ENEMY_OPENING_SHARE,
  npcWeaponAt,
  WEAPON_REACH,
  weaponAt,
} from "./weaponCatalog.ts";

export interface Point {
  x: number;
  y: number;
}
export interface FireProfile {
  /** The weapon's fan at its level, in degrees in the projected aim plane, as Ada fires it. */
  angles: readonly number[];
  pelletDelays?: readonly number[];
  /** Bolts per volley fired `gap` seconds apart; a volley starts every `interval`. */
  burst?: { count: number; gap: number };
  interval: number;
  /** The weapon's level; an enemy-only weapon has only level 1. */
  level: WeaponLevel;
  /** A beam is hitscan and a mine is laid in place: neither flies. */
  projectile: "beam" | "bolt" | "dot" | "mine" | "missile";
  /** World units per second its projectiles fly; 0 for a weapon without projectile flight. */
  projectileSpeed: number;
  /**
   * How far it hits, in world units from the muzzle (WEAPON_REACH.enemy); null for the charged
   * lance and the mine layer, which have no fixed reach.
   */
  reach: number | null;
  /** The weapon this profile fires (gameplay/ships.md "Enemy weapons"). */
  weapon: EnemyWeapon;
}
/** The weapon a mount carries at one position tier. */
export interface MountedWeapon {
  level: WeaponLevel;
  weapon: EnemyWeapon;
}
/** One route-position tier's weapon per mount; a mount the tier leaves null is capped. */
export interface MountTier {
  mounts: Readonly<Record<string, MountedWeapon | null>>;
  positions: readonly [RoutePosition, RoutePosition];
}
/** The half of its hull a capital's turret covers (gameplay/ships.md "Turret arcs"). */
export type TurretArc = "left" | "rear" | "right";
/**
 * A heavy's weapon mounts (art/heavies.md "Mounts"): weapons fill them pairs first in `fill`
 * order, so the loadout stays symmetric, and an odd count adds a centreline mount.
 */
export interface WeaponMounts {
  /** The arc each turret fires over; a ship's turrets fire all round without them. */
  arcs?: Readonly<Record<string, TurretArc>>;
  fill: readonly string[];
  /** Art's offsets, in the hardpoint offset frame. */
  offsets: Readonly<Record<string, Point>>;
  tiers: readonly MountTier[];
}
interface HardpointBase {
  hp: number;
  id: string;
  /** Fraction of hull width in the hull's local frame: `-y` forward, `+x` starboard. */
  offset: Point;
}
/**
 * A weapon hardpoint is a turret that tracks Ada unless `fixed`: a fixed front weapon fires only
 * along the hull facing, while its aim point is within the forward guns' nose arc. A turret with an
 * `arc` fires only while Ada is inside it.
 */
export type HardpointDefinition = HardpointBase &
  (
    | { kind: "engine" | "command" }
    | { arc?: TurretArc; fire: FireProfile; fixed?: true; kind: "weapon" }
  );
/**
 * Movement behaviours an engaged enemy uses. An engaged mobile enemy closes on Ada until she is
 * within its `preferredRange`, then holds there. Small craft fight with their weapons, not their
 * hulls, and never press in to ram (gameplay/ships.md "Behaviours"). `retaliate` is the
 * `aggression` trigger and `flee` is the `morale` rule; capital battles assign `escort` to their
 * fighters.
 */
export type Behaviour =
  /** Closes to its preferred range, then holds there, strafing sideways and firing. */
  | { kind: "chase" }
  /** Holds its range with erratic wobble, a pack drifting loosely apart around Ada. */
  | { kind: "swarm" }
  /**
   * Rushes to the near edge of its range and fires; after `burstVolleys` volleys or a hit it pulls
   * out under the bounded hitAndRun retreat policy, then comes back.
   */
  | { burstVolleys: number; kind: "hitAndRun" }
  /**
   * Makes firing passes beside Ada, crossing at its preferred minimum, and loops back to its
   * preferred maximum.
   */
  | { kind: "strafe" }
  /**
   * Fights at `speedFraction` of maximum speed: advances to its preferred range, then flies
   * changing manoeuvres inside it while its turrets fire.
   */
  | { kind: "siege"; speedFraction: number }
  /** Never moves; its turrets track Ada and fire within each weapon's reach. */
  | { kind: "stationary" };
/** Escort stations sit `stationGap` beyond the capital's hull; escorts intercept within reach. */
export interface EscortTuning {
  interceptRadius: number;
  stationGap: number;
}
/** Retreat bounds are steering transitions; existing momentum and turning remain physical. */
export interface RetreatPolicy {
  cooldownSeconds: number;
  curveRadians: number;
  distance: number;
  seconds: number;
}

/** Shared initial retreat policy; archetypes can override either behavior independently. */
export const ENEMY_RETREAT: RetreatPolicy = {
  cooldownSeconds: 6,
  curveRadians: 0.5,
  distance: 200,
  seconds: 1.6,
};

/** Noncombat movement shares use each archetype's combat speed. */
export interface EnemyNavigation {
  approachRadius: number;
  ellipseRatio: readonly [number, number];
  patrolRadius: readonly [number, number];
  patrolShare: number;
  searchShare: number;
  turnSeconds: number;
}

/** Canonical provisional patrol and investigation tuning for mobile enemies. */
export const ENEMY_NAVIGATION: EnemyNavigation = {
  approachRadius: 180,
  ellipseRatio: [0.7, 1],
  patrolRadius: [80, 150],
  patrolShare: 0.5,
  searchShare: 0.7,
  turnSeconds: 0.8,
};

/**
 * How a ship's hull weapon is mounted, which also sets how its hull faces. `turrets`: every
 * turret tracks Ada and the hull faces its travel. `forward`: fixed forward guns (ForwardGuns);
 * the hull keeps its nose on Ada and strafes while fighting her. Hardpoint weapons are turrets,
 * except a heavy's `fixed` front guns.
 */
export type EnemyGuns = { kind: "turrets" } | ({ kind: "forward" } & ForwardGuns);
const FORWARD_GUNS: EnemyGuns = { kind: "forward", ...ENEMY_FORWARD_GUNS };
const TURRETS: EnemyGuns = { kind: "turrets" };

export interface EnemyDefinition {
  readonly assetKey?: EnemyGeometryKey;
  aggression: "sight" | "retaliate";
  behaviour: Behaviour;
  /** Aims by ENEMY_AIM.boss: the named capital bosses, the flagship and turret platforms. */
  bossAim?: true;
  /** Its nose and shots allow for its own movement: the interceptor, which fires as it strafes. */
  ownMotionAim?: true;
  /** An escort's behaviour once its capital is gone or disabled (gameplay/ships.md "Behaviours"). */
  escortFallback: Extract<Behaviour, { kind: "hitAndRun" }>;
  fire: FireProfile;
  guns: EnemyGuns;
  hardpoints: HardpointDefinition[];
  hp: number;
  /** A disable-only ship retains this hull HP after any hit. */
  hullFloor?: number;
  morale: { individualHpRatio: number; packLossRatio: number };
  /** A heavy's weapon mounts and their loadout by position tier. */
  mounts?: WeaponMounts;
  /** Null permits a stationary idle variant; combat and finite return rules still apply. */
  navigation: EnemyNavigation | null;
  perception: number;
  physics: ShipPhysics;
  /**
   * Finite pursuit (gameplay/enemies.md "Finite pursuit"): the home radius, the pursuit clock's
   * limit, the unseen limit, and the seconds a returning ship waits before it can re-engage.
   */
  pursuit: { homeRadius: number; maxSeconds: number; rearmSeconds: number; unseenSeconds: number };
  retreats: { hitAndRun: RetreatPolicy; morale: RetreatPolicy };
  /**
   * A forward-gun ship's second forward weapon, fired along the facing on its own clock beside
   * `fire`: the retaliator's Multi-Laser and the interceptor's Phaser.
   */
  secondFire?: FireProfile;
  /** The Art `facing` hardpoint `secondFire` leaves from; an interceptor has none. */
  secondPort?: string;
  sizeRatio: number;
  /** A mobile ship's preferred range from Ada; a stationary ship has none. */
  preferredRange?: PreferredRange;
  steering: { separation: number; wobble: number };
}

const engine = (id: string, x: number, y: number): HardpointDefinition => ({
  hp: 4,
  id,
  kind: "engine",
  offset: { x, y },
});
type Cadence = Pick<FireProfile, "burst" | "interval">;
/** The enemy-only weapons fire at one interval in every galaxy. */
export const ENEMY_FIRE: Readonly<Record<EnemyOnlyWeapon, Cadence>> = {
  chargedLance: { interval: 3 },
  mineLayer: { interval: 2 },
  ringBurst: { interval: 3 },
};
/** Frigates, capitals and platforms: hull HP and hardpoints, disabled and salvaged. */
export const HEAVIES: readonly EnemyArchetype[] = ["frigate", "capital", "platform"];
/** World units per second the enemy-only weapons' projectiles fly: the ring burst's bolts. */
const ENEMY_ONLY_SPEED: Readonly<Record<EnemyOnlyWeapon, number>> = {
  chargedLance: 0,
  mineLayer: 0,
  ringBurst: 250,
};
/** Seconds an enemy Phaser's fixed aim line shows before its beam fires along it. */
export const PHASER_AIM_SECONDS = 0.7;
/** The charged lance's tell: it tracks Ada, then holds still before its beam fires. */
export const LANCE_TELL = { lockSeconds: 0.3, trackSeconds: 0.7 } as const;
/** A ring burst's bolts, evenly around the hull. */
export const RING_BOLTS = 8;
/** Mines one ship keeps out at once, and the seconds each lasts. */
export const MINE_LAYER = { count: 4, lifeSeconds: 20 } as const;
const ENEMY_ONLY_PROJECTILE: Readonly<Record<EnemyOnlyWeapon, FireProfile["projectile"]>> = {
  chargedLance: "beam",
  mineLayer: "mine",
  ringBurst: "bolt",
};

/** Whether a weapon is one only enemies carry. */
export function enemyOnly(weapon: EnemyWeapon): weapon is EnemyOnlyWeapon {
  return weapon === "chargedLance" || weapon === "mineLayer" || weapon === "ringBurst";
}

/**
 * A ship's fighting range: the reach of its longest-reaching weapon with a fixed reach, its
 * hardpoints' or, without them, its hull weapons' (gameplay/ships.md "Behaviours"). Ada is in its
 * fight within it.
 */
export function fightingRange(
  definition: Pick<EnemyDefinition, "fire" | "hardpoints" | "secondFire">,
): number {
  let range = 0;
  const consider = (profile: FireProfile): void => {
    range = Math.max(range, profile.reach ?? 0);
  };
  if (definition.hardpoints.length) {
    for (const part of definition.hardpoints) {
      if (part.kind === "weapon") {
        consider(part.fire);
      }
    }
  } else {
    consider(definition.fire);
    if (definition.secondFire) {
      consider(definition.secondFire);
    }
  }
  return range;
}

/**
 * The fire profile for a weapon at a level, the same on every enemy: the weapon's fan and
 * projectile at that level, its projectiles at NPC_SHOT_SPEED_MULTIPLIER of Ada's speed.
 * enemyFireInterval sets a shared weapon's cadence in a galaxy.
 */
export function enemyFire(mounted: MountedWeapon): FireProfile {
  const { level, weapon } = mounted;
  const shared = enemyOnly(weapon) ? null : npcWeaponAt(weapon, level);
  const cadence = shared
    ? { interval: shared.intervalSeconds }
    : ENEMY_FIRE[weapon as EnemyOnlyWeapon];
  return {
    ...cadence,
    angles: shared?.anglesDegrees ?? [0],
    ...(shared?.pelletDelays ? { pelletDelays: shared.pelletDelays } : {}),
    level,
    projectile: shared?.projectileKind ?? ENEMY_ONLY_PROJECTILE[weapon as EnemyOnlyWeapon],
    projectileSpeed: shared ? definitionSpeed(shared) : ENEMY_ONLY_SPEED[weapon as EnemyOnlyWeapon],
    reach: weapon === "chargedLance" || weapon === "mineLayer" ? null : WEAPON_REACH.enemy[weapon],
    weapon,
  };
}
const command: HardpointDefinition = {
  hp: 5,
  id: "command",
  kind: "command",
  offset: { x: 0, y: 0 },
};
const armed = (weapon: EnemyWeapon, level: WeaponLevel = 1): MountedWeapon => ({ level, weapon });
/**
 * Frigate mounts: the sponson pair, the dorsal spine and the bow between the tine roots, with
 * each tier's weapons from gameplay/ships.md "Enemy weapons".
 */
const frigateMounts = {
  fill: ["port", "starboard", "spine", "bow"],
  offsets: {
    bow: { x: 0, y: -0.2695314285714286 },
    port: { x: -0.3675428571428571, y: 0 },
    spine: { x: 0, y: 0.03062857142857143 },
    starboard: { x: 0.3675428571428571, y: 0 },
  },
  tiers: [
    {
      mounts: {
        bow: null,
        port: armed(HEAVY_SIGNATURES.frigate.weapon),
        spine: null,
        starboard: armed(HEAVY_SIGNATURES.frigate.remaining),
      },
      positions: [1, 2],
    },
    {
      mounts: {
        bow: null,
        port: armed(HEAVY_SIGNATURES.frigate.weapon),
        spine: armed(HEAVY_SIGNATURES.frigate.remaining),
        starboard: armed(HEAVY_SIGNATURES.frigate.remaining),
      },
      positions: [3, 4],
    },
    {
      mounts: {
        bow: armed(HEAVY_SIGNATURES.frigate.remaining),
        port: armed(HEAVY_SIGNATURES.frigate.weapon),
        spine: armed(HEAVY_SIGNATURES.frigate.remaining),
        starboard: armed(HEAVY_SIGNATURES.frigate.remaining),
      },
      positions: [5, 6],
    },
  ],
} as const satisfies WeaponMounts;
const sixTurrets = {
  "claw-left": armed(HEAVY_SIGNATURES.capital.pointDefense),
  "claw-right": armed(HEAVY_SIGNATURES.capital.pointDefense),
  "weapon-left": armed(HEAVY_SIGNATURES.capital.lance.weapon),
  "weapon-rear-left": armed(HEAVY_SIGNATURES.capital.remaining),
  "weapon-rear-right": armed(HEAVY_SIGNATURES.capital.remaining),
  "weapon-right": armed(HEAVY_SIGNATURES.capital.remaining),
} as const;
/**
 * Capital mounts in three pairs: shoulders, wings and claw arms. The mine layer sits on a wing
 * because its mines drop behind the ship.
 */
const capitalMounts = {
  arcs: {
    "claw-left": "left",
    "claw-right": "right",
    "weapon-left": "left",
    "weapon-rear-left": "rear",
    "weapon-rear-right": "rear",
    "weapon-right": "right",
  },
  fill: [
    "weapon-left",
    "weapon-right",
    "weapon-rear-left",
    "weapon-rear-right",
    "claw-left",
    "claw-right",
  ],
  offsets: {
    "claw-left": { x: -0.1488888888888889, y: -0.4466666666666667 },
    "claw-right": { x: 0.1488888888888889, y: -0.4466666666666667 },
    "weapon-left": { x: -0.34740740740740744, y: -0.2977777777777778 },
    "weapon-rear-left": { x: -0.4168888888888889, y: 0.07940740740740741 },
    "weapon-rear-right": { x: 0.4168888888888889, y: 0.07940740740740741 },
    "weapon-right": { x: 0.34740740740740744, y: -0.2977777777777778 },
  },
  tiers: [
    {
      mounts: {
        "claw-left": null,
        "claw-right": null,
        "weapon-left": armed(HEAVY_SIGNATURES.capital.lance.weapon),
        "weapon-rear-left": armed(HEAVY_SIGNATURES.capital.pointDefense),
        "weapon-rear-right": armed(HEAVY_SIGNATURES.capital.remaining),
        "weapon-right": armed(HEAVY_SIGNATURES.capital.pointDefense),
      },
      positions: [1, 2],
    },
    { mounts: sixTurrets, positions: [3, 4] },
    { mounts: sixTurrets, positions: [5, 6] },
  ],
} as const satisfies WeaponMounts;
/**
 * The variant an unplaced platform definition carries, such as the catalog entry and Art's
 * hardpoint export; a placed platform records its drawn variant.
 */
const CATALOG_PLATFORM_WEAPON: PlatformWeapon = PLATFORM_SIGNATURE.variants[0];
/**
 * Cartwheel's fixed ore-field guard: turrets 120 degrees apart at Art's offsets
 * (art/heavies.md "Turret platform"), as in tools/enemy-hardpoints.json, each firing its
 * platformMountWeapon.
 */
const PLATFORM_MOUNT_RADIUS = 0.29;
const PLATFORM_MOUNT_SIDE = (PLATFORM_MOUNT_RADIUS * Math.sqrt(3)) / 2;
const platformMounts = {
  fill: PLATFORM_SIGNATURE.fill,
  offsets: {
    aft: { x: 0, y: PLATFORM_MOUNT_RADIUS },
    port: { x: -PLATFORM_MOUNT_SIDE, y: -PLATFORM_MOUNT_RADIUS / 2 },
    starboard: { x: PLATFORM_MOUNT_SIDE, y: -PLATFORM_MOUNT_RADIUS / 2 },
  },
  tiers: platformSignatureTiers().map((tier) => ({
    mounts: Object.fromEntries(
      Object.entries(tier.mounts).map(([id, state]) => [
        id,
        state ? armed(platformMountWeapon(CATALOG_PLATFORM_WEAPON, id)) : null,
      ]),
    ),
    positions: tier.positions,
  })),
} as const satisfies WeaponMounts;

/** The weapons that fire all round from any mount. */
const ALL_ROUND: ReadonlySet<EnemyWeapon> = new Set(["mineLayer", "ringBurst"]);

/** The mount tier for a route position. */
function mountTier(mounts: WeaponMounts, position: RoutePosition): MountTier {
  const first = mounts.tiers[0]!;
  // Definitions before a family's authored region, such as Needle's platforms, retain its first
  // armed layout.
  return position < first.positions[0]
    ? first
    : mounts.tiers.find(({ positions: [from, to] }) => from <= position && position <= to)!;
}

/**
 * A heavy's weapon hardpoints in fill order at Art's offsets: the mounts its loadout arms
 * (heavyLoadout), or without a loadout the tier's.
 */
function mountedHardpoints(
  mounts: WeaponMounts,
  tier: MountTier,
  hp: number,
  loadout: ReadonlyMap<string, EnemyWeapon> | null = null,
  weaponLevel: WeaponLevel = 1,
): HardpointDefinition[] {
  return mounts.fill.flatMap((id): HardpointDefinition[] => {
    const weapon = loadout?.get(id);
    const mounted = loadout ? weapon && armed(weapon) : tier.mounts[id];
    const arc = mounted && !ALL_ROUND.has(mounted.weapon) ? mounts.arcs?.[id] : undefined;
    return mounted
      ? [
          {
            ...(arc ? { arc } : {}),
            fire: enemyFire({ ...mounted, level: weaponLevel }),
            hp,
            id,
            kind: "weapon",
            offset: { ...mounts.offsets[id]! },
          },
        ]
      : [];
  });
}

/**
 * A heavy's stable signature on its active mounts. A platform arms its mounts by its
 * variant (platformMountWeapon), CATALOG_PLATFORM_WEAPON when none is given. An ambient capital at route
 * `galaxyPosition` arms the mounts of its hull's galaxy (hullPosition), and a named boss the
 * mounts its own loadout lists, whatever its galaxy's tier.
 */
export function heavyLoadout(
  archetype: EnemyActorKind,
  galaxyPosition: RoutePosition,
  shipId: string,
  platformWeapon: PlatformWeapon = CATALOG_PLATFORM_WEAPON,
): ReadonlyMap<string, EnemyWeapon> | null {
  const position = hullPosition({ archetype, id: shipId }, galaxyPosition);
  if (archetype === "hostileStation") {
    const signature = HOSTILE_STATION_SIGNATURE;
    return signature.tiers.some((tier) => tier.position === position)
      ? new Map(signature.fill.map((id) => [id, hostileStationWeapon(id)]))
      : null;
  }
  const mounts = enemyCatalog[archetype].mounts;
  if (archetype === "platform" && mounts) {
    const tier = mountTier(mounts, position);
    return new Map(
      mounts.fill
        .filter((id) => tier.mounts[id])
        .map((id) => [id, platformMountWeapon(platformWeapon, id)]),
    );
  }
  if (!(archetype === "capital" || archetype === "frigate") || !mounts) {
    return null;
  }
  const tier = mountTier(mounts, position);
  const boss = archetype === "capital" && namedCapitalBoss(position, shipId);
  return signatureLoadout(
    archetype,
    position,
    shipId,
    mounts.fill.filter((id) => boss || tier.mounts[id]),
  );
}

/**
 * Each small craft carries its signature weapon; the galaxy sets its level.
 */
const SMALL_CRAFT_WEAPONS = {
  fighter: armed(SMALL_CRAFT_SIGNATURES.fighter),
  interceptor: armed(SMALL_CRAFT_SIGNATURES.interceptor),
  retaliator: armed(SMALL_CRAFT_SIGNATURES.retaliator),
  swarm: armed(SMALL_CRAFT_SIGNATURES.swarm),
};

/**
 * Fixed front guns each moving heavy carries in addition to its mounts (gameplay/ships.md
 * "Difficulty"): a frigate one and a capital two, but for a boss without them (frontGunWeapon).
 * Platforms and hostile stations carry none. Each fires the ship's frontGunWeapon.
 */
export const FRONT_GUN_COUNT = { capital: 2, frigate: 1 } as const;
/** One fixed front gun's mount on a hull design: Art's prow position. */
export interface FrontGunMount {
  id: string;
  /** Fraction of hull width in the hull's local frame: `-y` forward, `+x` starboard. */
  offset: Point;
}
/** Front gun mounts by hull design; each design lists exactly its class's FRONT_GUN_COUNT. */
export type FrontGunMounts = Readonly<Partial<Record<EnemyGeometryKey, readonly FrontGunMount[]>>>;
/**
 * Art's prow mounts for the Shoulder and Twin hull frigates, the six capital designs and the
 * flagship, read from their hardpoints files.
 */
export const FRONT_GUN_MOUNTS: FrontGunMounts = ART_FRONT_GUN_MOUNTS;

/**
 * A moving heavy's fixed front gun hardpoints on its hull design's mounts, each firing `weapon` at
 * `weaponLevel` with `hp`, before the galaxy's fire rate and part HP apply; none for a design
 * without mounts or a ship that carries none.
 */
export function frontGunHardpoints(
  frontMounts: FrontGunMounts,
  weaponLevel: WeaponLevel,
  hp: number,
  archetype: string,
  assetKey: EnemyGeometryKey,
  weapon: null | Weapon = HEAVY_SIGNATURES.frontGun,
): HardpointDefinition[] {
  if (weapon === null) {
    return [];
  }
  const count = Object.hasOwn(FRONT_GUN_COUNT, archetype)
    ? FRONT_GUN_COUNT[archetype as keyof typeof FRONT_GUN_COUNT]
    : 0;
  const mounts = count ? (frontMounts[assetKey] ?? []) : [];
  if (mounts.length && mounts.length !== count) {
    throw new RangeError(`${assetKey} needs ${count} front gun mounts, not ${mounts.length}`);
  }
  return mounts.map(({ id, offset }) => ({
    fire: enemyFire({ level: weaponLevel, weapon }),
    fixed: true,
    hp,
    id,
    kind: "weapon",
    offset: { ...offset },
  }));
}

/** Shared ship-sized defaults; each archetype states its own physics. */
const base: Omit<EnemyDefinition, "guns" | "physics"> = {
  aggression: "sight",
  behaviour: { kind: "chase" },
  escortFallback: { burstVolleys: 3, kind: "hitAndRun" },
  fire: enemyFire(SMALL_CRAFT_WEAPONS.fighter),
  hardpoints: [],
  hp: 4,
  morale: { individualHpRatio: 0.3, packLossRatio: 0.5 },
  navigation: ENEMY_NAVIGATION,
  perception: enemyPerception(1),
  pursuit: {
    homeRadius: ENEMY_HOME_RADIUS,
    maxSeconds: 30,
    rearmSeconds: 2,
    unseenSeconds: 8,
  },
  retreats: { hitAndRun: ENEMY_RETREAT, morale: ENEMY_RETREAT },
  sizeRatio: ENEMY_SIZE_RATIOS.fighter,
  steering: { separation: 70, wobble: 0 },
};
/** Each heavy's speed in a fight at engine level 1, world units per second. */
export const HEAVY_FIGHT_SPEEDS = { boss: 75, capital: 65, flagship: 50, frigate: 90 } as const;
const siege = (ship: keyof typeof HEAVY_FIGHT_SPEEDS): Behaviour => ({
  kind: "siege",
  // An engine level scales the fight speed with the top speed, so their ratio holds.
  speedFraction:
    HEAVY_FIGHT_SPEEDS[ship] / SHIP_PHYSICS[ship === "frigate" ? "frigate" : "capital"].maxSpeed,
});

/** Provisional tuning in world units and seconds, not user-selected values. */
export const enemyCatalog = {
  capital: {
    ...base,
    behaviour: siege("capital"),
    guns: TURRETS,
    // Five Ada widths across: hit areas stay apart and the whole hull reads on screen.
    hardpoints: [
      command,
      engine("engine-left", -0.24814814814814815, 0.3970370370370371),
      engine("engine-right", 0.24814814814814815, 0.3970370370370371),
      ...mountedHardpoints(capitalMounts, capitalMounts.tiers[0], 3),
      ...frontGunHardpoints(FRONT_GUN_MOUNTS, 1, 3, "capital", "capital"),
    ],
    hp: 18,
    morale: { individualHpRatio: 0, packLossRatio: 1 },
    mounts: capitalMounts,
    physics: SHIP_PHYSICS.capital,
    preferredRange: PREFERRED_RANGES.capital,
    sizeRatio: ENEMY_SIZE_RATIOS.capital,
  },
  fighter: {
    ...base,
    behaviour: { burstVolleys: 3, kind: "hitAndRun" },
    guns: FORWARD_GUNS,
    physics: SHIP_PHYSICS.fighter,
    preferredRange: PREFERRED_RANGES.fighter,
  },
  frigate: {
    ...base,
    behaviour: siege("frigate"),
    guns: TURRETS,
    hardpoints: [
      engine("engine", 0, 0.3675428571428571),
      ...mountedHardpoints(frigateMounts, frigateMounts.tiers[0], 3),
      ...frontGunHardpoints(FRONT_GUN_MOUNTS, 1, 3, "frigate", "frigate"),
    ],
    hp: 10,
    // A heavy never flees on hull damage.
    morale: { individualHpRatio: 0, packLossRatio: 1 },
    mounts: frigateMounts,
    physics: SHIP_PHYSICS.frigate,
    preferredRange: PREFERRED_RANGES.frigate,
    sizeRatio: ENEMY_SIZE_RATIOS.frigate,
  },
  interceptor: {
    ...base,
    behaviour: { kind: "strafe" },
    fire: enemyFire(SMALL_CRAFT_WEAPONS.interceptor),
    guns: FORWARD_GUNS,
    hp: 3,
    ownMotionAim: true,
    physics: SHIP_PHYSICS.interceptor,
    preferredRange: PREFERRED_RANGES.interceptor,
    sizeRatio: ENEMY_SIZE_RATIOS.interceptor,
  },
  platform: {
    ...base,
    behaviour: { kind: "stationary" },
    guns: TURRETS,
    hardpoints: mountedHardpoints(platformMounts, platformMounts.tiers[0]!, 6),
    hp: 12,
    morale: { individualHpRatio: 0, packLossRatio: 1 },
    mounts: platformMounts,
    navigation: null,
    physics: SHIP_PHYSICS.platform,
    sizeRatio: ENEMY_SIZE_RATIOS.platform,
  },
  retaliator: {
    ...base,
    aggression: "retaliate",
    fire: enemyFire(SMALL_CRAFT_WEAPONS.retaliator),
    guns: FORWARD_GUNS,
    hp: 8,
    physics: SHIP_PHYSICS.retaliator,
    preferredRange: PREFERRED_RANGES.retaliator,
    sizeRatio: ENEMY_SIZE_RATIOS.retaliator,
  },
  swarm: {
    ...base,
    behaviour: { kind: "swarm" },
    fire: enemyFire(SMALL_CRAFT_WEAPONS.swarm),
    guns: FORWARD_GUNS,
    hp: 2,
    morale: { individualHpRatio: 0.5, packLossRatio: 0.4 },
    physics: SHIP_PHYSICS.swarm,
    preferredRange: PREFERRED_RANGES.swarm,
    sizeRatio: ENEMY_SIZE_RATIOS.swarm,
    steering: { separation: 85, wobble: 0.65 },
  },
} satisfies Record<string, EnemyDefinition>;

export type EnemyArchetype = keyof typeof enemyCatalog;

const openings = new WeakMap<EnemyDefinition, EnemyDefinition>();
/**
 * A ship as it flies and fires until its fight with Ada begins (gameplay/ships.md "Opening fire"):
 * every weapon at its opening reach, and its preferred maximum within its opening fighting range,
 * so that it comes close enough to open.
 */
export function openingDefinition(definition: EnemyDefinition): EnemyDefinition {
  return getOrInsertComputed(definition, computeOpening, openings);
}

function computeOpening(definition: EnemyDefinition): EnemyDefinition {
  const opening = <T extends FireProfile>(fire: T): T => ({
    ...fire,
    reach: fire.reach === null ? null : fire.reach * ENEMY_OPENING_SHARE,
  });
  const range = fightingRange(definition) * ENEMY_OPENING_SHARE;
  const preferred = definition.preferredRange;
  return {
    ...definition,
    fire: opening(definition.fire),
    hardpoints: definition.hardpoints.map((part) =>
      part.kind === "weapon" ? { ...part, fire: opening(part.fire) } : part,
    ),
    ...(definition.secondFire ? { secondFire: opening(definition.secondFire) } : {}),
    // A ship without a weapon of fixed reach has no opening range to come within.
    ...(preferred && range > preferred.min
      ? { preferredRange: { ...preferred, max: Math.min(preferred.max, range) } }
      : {}),
  };
}

/**
 * Whether a heavy's fixed front guns reach less than its preferred maximum, so that it has to close
 * on Ada to use them (gameplay/ships.md "Heavy manoeuvres").
 */
export function closesForFrontGuns(
  definition: Pick<EnemyDefinition, "hardpoints" | "preferredRange">,
): boolean {
  const far = definition.preferredRange?.max ?? 0;
  return definition.hardpoints.some(
    (part) => part.kind === "weapon" && part.fixed && (part.fire.reach ?? far) < far,
  );
}

/**
 * One weighted encounter choice; groupSize is an inclusive member range. A battle adds
 * `escorts` that guard its first member.
 */
export interface EncounterEntry {
  archetype: EnemyArchetype;
  escorts?: { archetype: EnemyArchetype; count: number };
  groupSize: readonly [number, number];
  weight: number;
}

/** An ambient capital, which flies alone but for its escorts. */
const ambientCapital = (weight: number): EncounterEntry => ({
  archetype: "capital",
  groupSize: [1, 1],
  weight,
});

/**
 * Open-space encounter tables by route position (galaxies.ts), each weight the one every roll
 * uses (gameplay/ships.md rosters). A galaxy without a row reads the one before it.
 */
export const galaxyEncounters: Readonly<Partial<Record<RoutePosition, readonly EncounterEntry[]>>> =
  {
    // Sunflower's ambient roster is staged by region (spawnerCatalog.ts); this one is not ambient.
    1: [
      { archetype: "swarm", groupSize: [4, 6], weight: 0.35 },
      { archetype: "fighter", groupSize: [1, 3], weight: 0.3 },
      { archetype: "retaliator", groupSize: [1, 1], weight: 0.1 },
      { archetype: "frigate", groupSize: [1, 1], weight: 0.07 },
      {
        archetype: "capital",
        escorts: { archetype: "fighter", count: 4 },
        groupSize: [1, 1],
        weight: 0.03,
      },
    ],
    // Whirlpool
    2: [
      { archetype: "swarm", groupSize: [4, 6], weight: 0.25 },
      { archetype: "fighter", groupSize: [1, 3], weight: 0.3 },
      { archetype: "retaliator", groupSize: [1, 1], weight: 0.1 },
      { archetype: "frigate", groupSize: [1, 1], weight: 0.109 },
    ],
    // Needle
    3: [
      { archetype: "swarm", groupSize: [5, 7], weight: 0.2 },
      { archetype: "fighter", groupSize: [2, 3], weight: 0.25 },
      { archetype: "retaliator", groupSize: [1, 2], weight: 0.08 },
      { archetype: "frigate", groupSize: [1, 1], weight: 0.127 },
      ambientCapital(0.028),
    ],
    // Andromeda
    4: [
      { archetype: "swarm", groupSize: [5, 8], weight: 0.2 },
      { archetype: "fighter", groupSize: [2, 4], weight: 0.3 },
      { archetype: "interceptor", groupSize: [1, 2], weight: 0.15 },
      { archetype: "retaliator", groupSize: [2, 2], weight: 0.1 },
      { archetype: "frigate", groupSize: [1, 1], weight: 0.143 },
      ambientCapital(0.028),
    ],
    // Cartwheel
    5: [
      { archetype: "swarm", groupSize: [6, 8], weight: 0.25 },
      { archetype: "fighter", groupSize: [3, 4], weight: 0.4 },
      { archetype: "interceptor", groupSize: [2, 2], weight: 0.12 },
      { archetype: "retaliator", groupSize: [2, 2], weight: 0.1 },
      { archetype: "frigate", groupSize: [1, 2], weight: 0.191 },
      ambientCapital(0.044),
    ],
    // Phantom: Archie's home guard flies no retaliators.
    6: [
      { archetype: "swarm", groupSize: [8, 8], weight: 0.18 },
      { archetype: "fighter", groupSize: [4, 4], weight: 0.25 },
      { archetype: "interceptor", groupSize: [2, 2], weight: 0.15 },
      { archetype: "frigate", groupSize: [1, 2], weight: 0.145 },
      ambientCapital(0.038),
    ],
  };

/**
 * Roster behaviour changes by route position (gameplay/ships.md rosters). A galaxy without a row
 * reads the one before it.
 */
const galaxyArchetypes: Readonly<
  Partial<
    Record<RoutePosition, Partial<Record<EnemyArchetype, Pick<EnemyDefinition, "behaviour">>>>
  >
> = {
  1: {},
  2: { fighter: { behaviour: { kind: "chase" } } },
  // Needle's patrols chase.
  3: { fighter: { behaviour: { kind: "chase" } } },
  4: {},
  5: {},
  6: { fighter: { behaviour: { kind: "chase" } } },
};

/** The small craft, whose hull HP and weapon each position sets. */
export type SmallCraft = keyof typeof SMALL_CRAFT_WEAPONS;
/** One route position's difficulty (gameplay/ships.md "Difficulty"). */
export interface PositionDifficulty {
  /** HP of every heavy hardpoint: weapon, engine, command and platform turret. */
  hardpointHp: number;
  /** Independent hull HP for the three heavy ship archetypes. */
  hulls: { capital: number; frigate: number; platform: number };
  /** Hull HP of each small craft. */
  hp: Readonly<Record<SmallCraft, number>>;
  /** Multiplier on the base catalog's encounter rate. */
  rates: { encounters: number };
}

/**
 * One tuning value multiplying every enemy's HP and the encounter rate at every
 * position, so the whole curve tunes at once. Stardust has its own payout table.
 */
export const DIFFICULTY_SCALE = 1;

const position = (
  hp: [swarm: number, fighter: number, retaliator: number],
  encounters: number,
  hardpointHp: number,
  hulls: [frigate: number, capital: number, platform: number],
): PositionDifficulty => ({
  hardpointHp,
  // The interceptor's hull equals the fighter's.
  hp: { fighter: hp[1], interceptor: hp[1], retaliator: hp[2], swarm: hp[0] },
  hulls: { capital: hulls[1], frigate: hulls[0], platform: hulls[2] },
  rates: { encounters },
});

/** Difficulty by route position (gameplay/ships.md "Difficulty"). */
const POSITION_DIFFICULTY: Readonly<Record<RoutePosition, PositionDifficulty>> = {
  1: position([2, 4, 20], 1.725, 10, [60, 90, 75]),
  2: position([2, 4, 20], 1.8975, 10, [65, 95, 80]),
  3: position([3, 6, 25], 2.07, 12, [70, 100, 85]),
  4: position([3, 6, 25], 2.2425, 12, [75, 105, 90]),
  5: position([4, 8, 30], 2.415, 14, [80, 110, 95]),
  6: position([4, 8, 30], 2.5875, 14, [85, 115, 100]),
};

/** A galaxy's difficulty, by its route position. */
function difficultyOf(galaxy: GalaxyNumber): PositionDifficulty {
  return POSITION_DIFFICULTY[ROUTE_POSITION[galaxy]];
}

/** An archetype's hull HP at a galaxy's position before difficultyScale. */
function unscaledHullHp(galaxy: GalaxyNumber, archetype: EnemyArchetype): number {
  const difficulty = difficultyOf(galaxy);
  switch (archetype) {
    case "capital":
    case "frigate":
    case "platform":
      return difficulty.hulls[archetype];
    default:
      return difficulty.hp[archetype];
  }
}

/** What a payout range covers: an enemy class, or a named boss other than the flagship. */
type EnemyPayoutKind = EnemyActorKind | "namedBoss";

/**
 * Each inclusive destruction payout in the first route position that has the enemy
 * (gameplay/economy.md "Earning Stardust").
 */
const STARTING_ENEMY_STARDUST = {
  capital: { from: 1, range: [30, 50] },
  fighter: { from: 1, range: [4, 6] },
  frigate: { from: 1, range: [10, 20] },
  hostileStation: { from: 4, range: [40, 50] },
  interceptor: { from: 4, range: [7, 11] },
  namedBoss: { from: 1, range: [40, 60] },
  platform: { from: 1, range: [15, 25] },
  retaliator: { from: 2, range: [7, 10] },
  swarm: { from: 1, range: [1, 4] },
} as const satisfies Record<
  EnemyPayoutKind,
  { readonly from: RoutePosition; readonly range: readonly [number, number] }
>;

/** Each later route position adds this percentage of the starting range. */
const ENEMY_PAY_STEP_PERCENT = 10;

/** A galaxy's inclusive payout range, both ends rounded to a whole number, halves up. */
export function enemyStardustRange(
  galaxy: GalaxyNumber,
  kind: EnemyPayoutKind,
): readonly [number, number] {
  const {
    from,
    range: [low, high],
  } = STARTING_ENEMY_STARDUST[kind];
  // Whole percentages keep a half exact, which a fractional multiplier can miss.
  const percent = 100 + ENEMY_PAY_STEP_PERCENT * Math.max(0, ROUTE_POSITION[galaxy] - from);
  const scaled = (amount: number) => Math.round((amount * percent) / 100);
  return [scaled(low), scaled(high)];
}

/** A galaxy's encounter rate: its position's, times difficultyScale. */
export function encounterRate(galaxy: GalaxyNumber): number {
  return difficultyOf(galaxy).rates.encounters * DIFFICULTY_SCALE;
}

/**
 * A galaxy's encounter table: its roster's exact group ranges. A frigate's escorts number a draw
 * within its region's fighter range (spawnerCatalog.ts escortCount).
 */
export function encounterTable(galaxy: GalaxyNumber): readonly EncounterEntry[] {
  return byPosition(galaxyEncounters, galaxy);
}

/** Group sizes of the story's own fights, apart from the roster's (gameplay/ships.md "Story groups"). */
const STORY_GROUP_SIZES: Readonly<Partial<Record<EnemyArchetype, EncounterEntry["groupSize"]>>> = {
  fighter: [2, 4],
  interceptor: [2, 2],
  swarm: [3, 4],
};

/** Phantom's roster with its story group sizes. */
export function storyEncounterTable(): readonly EncounterEntry[] {
  return encounterTable(6).map((entry) => ({
    ...entry,
    groupSize: STORY_GROUP_SIZES[entry.archetype] ?? entry.groupSize,
  }));
}

/** The small craft that may escort an ambient capital; a retaliator never does. */
const CAPITAL_ESCORT_KINDS: ReadonlySet<string> = new Set(["fighter", "interceptor", "swarm"]);

/** The escort kinds on an ambient roster, with their roster weights. */
export function capitalEscortKinds(roster: readonly EncounterEntry[]): readonly EncounterEntry[] {
  return roster.filter((entry) => CAPITAL_ESCORT_KINDS.has(entry.archetype) && entry.weight > 0);
}

/**
 * A Ring burst bolt's and a mine's damage at equipped levels 1 to 3, as multiples of base shot
 * damage (gameplay/ships.md "Enemy-only damage"). A Charged Lance deals the Phaser's.
 */
const ENEMY_ONLY_DAMAGE = {
  mineLayer: { 1: 3, 2: 4, 3: 5 },
  ringBurst: { 1: 1.5, 2: 2, 3: 2.5 },
} as const satisfies Record<
  Exclude<EnemyOnlyWeapon, "chargedLance">,
  Readonly<Record<WeaponLevel, number>>
>;

/**
 * A profile's damage per hit as a multiple of base shot damage at its level: a shared weapon's is
 * the same whoever fires it.
 */
export function fireDamageRatio({ level, weapon }: Pick<FireProfile, "level" | "weapon">): number {
  if (weapon === "mineLayer" || weapon === "ringBurst") {
    return ENEMY_ONLY_DAMAGE[weapon][level];
  }
  return weaponAt(weapon === "chargedLance" ? "phaser" : weapon, level).damageRatio;
}

/**
 * How a volley leads Ada: not at all, by her short-window velocity, by her long-window one, or, for
 * a boss or a platform, past where the short window puts her.
 */
export type AimMode = "direct" | "lead" | "overshoot" | "trend";
type AimWindow = Extract<AimMode, "lead" | "trend">;

/** Natural enemy aim for every aimed enemy weapon (gameplay/ships.md "Enemy aim"). */
export const ENEMY_AIM = {
  /** Aim by route position: the share of Ada's predicted movement Lead and Trend shots allow for. */
  aim: { 1: 0.5, 2: 0.55, 3: 0.6, 4: 0.65, 5: 0.7, 6: 0.75 },
  /** Each ship's Aim is the position's Aim times 1 plus up to this much either way. */
  aimSpread: 0.1,
  /**
   * The six bosses' and turret platforms' aim: the share of Ada's predicted movement they allow
   * for, without the spread; the bosses' turrets' aimTurnSeconds at every engine level; the
   * multiple of her predicted movement an Overshoot volley aims at; and their volley modes, Lead
   * 40% and Trend, Overshoot and Direct 20% each.
   */
  boss: {
    aim: 1,
    aimTurnSeconds: 0.2,
    modeWheel: ["lead", "trend", "lead", "overshoot", "direct"],
    overshoot: 1.3,
  },
  /** Seconds for the drift to swing through one cycle. */
  driftPeriod: 1.5,
  /** Peak sideways drift either side of the line of fire, in radians (4 degrees). */
  driftRadians: (4 * Math.PI) / 180,
  /** A shot leads Ada by at most this many seconds of her movement. */
  maxLeadSeconds: 1,
  /**
   * Heavy and Rapid Missile volleys never aim direct: Lead and Trend in their 2:1 proportion. An
   * enemy's weapons take consecutive entries within a volley, so neighbours always differ.
   */
  missileWheel: ["lead", "trend", "lead"],
  /** Volley modes Direct 40%, Lead 40%, Trend 20%; consecutive entries always differ. */
  modeWheel: ["direct", "lead", "direct", "lead", "trend"],
  /** Seconds of Ada's velocity history each leading mode averages. */
  modeWindowSeconds: { lead: 0.3, trend: 1 },
  /** Volley error either side, in radians: the floor plus the scale times (1 - Aim). */
  volleyError: { floorRadians: Math.PI / 180, scaleRadians: (5 * Math.PI) / 180 },
} as const satisfies {
  aim: Readonly<Record<RoutePosition, number>>;
  aimSpread: number;
  boss: {
    aim: number;
    aimTurnSeconds: number;
    modeWheel: readonly AimMode[];
    overshoot: number;
  };
  driftPeriod: number;
  driftRadians: number;
  maxLeadSeconds: number;
  missileWheel: readonly AimWindow[];
  modeWheel: readonly AimMode[];
  modeWindowSeconds: Readonly<Record<AimWindow, number>>;
  volleyError: { floorRadians: number; scaleRadians: number };
};

/** The largest random error either side of a volley's line at `aim`, in radians. */
export function volleyErrorRadians(aim: number): number {
  return ENEMY_AIM.volleyError.floorRadians + ENEMY_AIM.volleyError.scaleRadians * (1 - aim);
}

/** Every heavy keeps at least this many escorts while they fit; a guard reserves them first. */
export const LEAST_HEAVY_ESCORTS = 1;
/** A story frigate's authored fighter escorts: chapter blockades and finale waves. */
export const STORY_FRIGATE_ESCORT_COUNT = 2;
/** Capital battle escorts, in world units. */
export const escortTuning: EscortTuning = { interceptRadius: 600, stationGap: 60 };

/** Small encounters separated by quiet travel; the adapter owns seeded placement. */
export const enemyEncounterTuning = {
  quietDistance: 1800,
  quietSeconds: 12,
} as const;

/** Quiet travel and time between encounters shorten with the galaxy's encounter rate. */
export function encounterQuiet(galaxy: GalaxyNumber): { distance: number; seconds: number } {
  const rate = encounterRate(galaxy);
  return {
    distance: enemyEncounterTuning.quietDistance / rate,
    seconds: enemyEncounterTuning.quietSeconds / rate,
  };
}

export { PHANTOM_FLAGSHIP_ID };
/** The HP of every part of Archie's flagship, its front guns included. */
export const FLAGSHIP_PART_HP = 18;

/**
 * Seconds between attack starts, including any warning already inside the weapon cycle. A
 * shared weapon fires at the galaxy's share of Ada's rate at its level, an enemy-only one at the
 * same interval in every galaxy.
 */
export function enemyFireInterval(
  galaxy: GalaxyNumber,
  fire: Pick<FireProfile, "weapon" | "level">,
): number {
  const { level, weapon } = fire;
  if (enemyOnly(weapon)) {
    return ENEMY_FIRE[weapon].interval;
  }
  return weaponAt(weapon, level).intervalSeconds / enemySharedMountRate(ROUTE_POSITION[galaxy]);
}

const scaled = new WeakMap<FrontGunMounts, Map<string, EnemyDefinition>>();
/**
 * The catalog definition at a galaxy's route position: its roster behaviour, its position's
 * weapons, engine level, hull and hardpoint HP, perception and fire rate, with
 * difficultyScale on HP. A heavy's weapon hardpoints are its tier's armed mounts,
 * armed with the loadout ship `shipId` draws (heavyLoadout), then its front guns on Art's prow
 * mounts (FRONT_GUN_MOUNTS). A platform arms its mounts with `platformWeapon`.
 */
export function enemyDefinition(
  galaxy: GalaxyNumber,
  archetype: EnemyActorKind,
  shipId = "",
  weaponLevel: WeaponLevel = enemyWeaponLevel(galaxy),
  hullProfile?: HeavyHullProfile,
  platformWeapon?: PlatformWeapon,
): EnemyDefinition {
  return mountedEnemyDefinition(
    FRONT_GUN_MOUNTS,
    galaxy,
    archetype,
    shipId,
    weaponLevel,
    hullProfile,
    platformWeapon,
  );
}

/** enemyDefinition with its front guns on `frontMounts` in place of FRONT_GUN_MOUNTS. */
export function mountedEnemyDefinition(
  frontMounts: FrontGunMounts,
  galaxy: GalaxyNumber,
  archetype: EnemyActorKind,
  shipId = "",
  weaponLevel: WeaponLevel = enemyWeaponLevel(galaxy),
  hullProfile?: HeavyHullProfile,
  platformWeapon?: PlatformWeapon,
): EnemyDefinition {
  if (archetype === "hostileStation") {
    return hostileStationDefinition(
      {
        base: enemyCatalog.platform,
        fire: (weapon) => {
          const profile = enemyFire({ level: weaponLevel, weapon });
          return { ...profile, interval: enemyFireInterval(galaxy, profile) };
        },
        hullScale: DIFFICULTY_SCALE,
        partHp: difficultyOf(galaxy).hardpointHp * DIFFICULTY_SCALE,
      },
      { galaxy, weaponLevel },
    );
  }
  const route = ROUTE_POSITION[galaxy];
  // The galaxy's hull design, such as the Twin hull frigate, supplies muzzles and collision.
  const assetKey = enemyGeometryKey(
    { archetype, ...(hullProfile === undefined ? {} : { hullProfile }), id: shipId },
    route,
  );
  const loadout = heavyLoadout(archetype, route, shipId, platformWeapon);
  // An ambient capital carries its hull's galaxy's capital hull HP and mounts.
  const hullRoute = hullPosition({ archetype, id: shipId }, route);
  const flagship = galaxy === 6 && archetype === "capital" && shipId === PHANTOM_FLAGSHIP_ID;
  const boss = archetype === "capital" && namedCapitalBoss(route, shipId);
  const weapons = loadout ? [...loadout.values()].join(",") : "";
  const role = flagship ? "flagship:" : boss ? "boss:" : hullRoute === route ? "" : "ambient:";
  const key = `${assetKey}:${role}${galaxy}:${archetype}:${weaponLevel}:${weapons}`;
  const cache = getOrInsertComputed(frontMounts, () => new Map<string, EnemyDefinition>(), scaled);
  let definition = cache.get(key);
  if (!definition) {
    const difficulty = difficultyOf(galaxy);
    const entry: EnemyDefinition = enemyCatalog[archetype];
    const small = Object.hasOwn(SMALL_CRAFT_WEAPONS, archetype)
      ? SMALL_CRAFT_WEAPONS[archetype as SmallCraft]
      : null;
    const second = Object.hasOwn(SMALL_CRAFT_SECOND_WEAPONS, archetype)
      ? SMALL_CRAFT_SECOND_WEAPONS[archetype as keyof typeof SMALL_CRAFT_SECOND_WEAPONS]
      : null;
    const catalog: EnemyDefinition = {
      ...entry,
      ...byPosition(galaxyArchetypes, galaxy)[archetype],
      fire: enemyFire({ level: weaponLevel, weapon: small?.weapon ?? entry.fire.weapon }),
      hardpoints: entry.mounts
        ? [
            ...entry.hardpoints.filter((part) => part.kind !== "weapon"),
            ...mountedHardpoints(
              entry.mounts,
              mountTier(entry.mounts, hullRoute),
              0,
              loadout,
              weaponLevel,
            ),
            ...frontGunHardpoints(
              frontMounts,
              weaponLevel,
              0,
              archetype,
              assetKey,
              frontGunWeapon(archetype, route, shipId),
            ),
          ]
        : entry.hardpoints,
    };
    const withCadence = (fire: FireProfile): FireProfile => ({
      ...fire,
      interval: enemyFireInterval(galaxy, fire),
    });
    const hardpointHp = difficulty.hardpointHp * DIFFICULTY_SCALE;
    definition = {
      ...catalog,
      assetKey,
      behaviour: boss ? siege("boss") : catalog.behaviour,
      ...(boss || flagship || archetype === "platform" ? { bossAim: true } : {}),
      escortFallback: catalog.escortFallback,
      fire: withCadence(catalog.fire),
      hardpoints: catalog.hardpoints.map((part) =>
        part.kind === "weapon"
          ? { ...part, fire: withCadence(part.fire), hp: hardpointHp }
          : { ...part, hp: hardpointHp },
      ),
      hp:
        (boss || flagship
          ? bossHullHp(route)
          : hullRoute === route
            ? unscaledHullHp(galaxy, archetype)
            : POSITION_DIFFICULTY[hullRoute].hulls.capital) * DIFFICULTY_SCALE,
      perception: enemyPerception(galaxy),
      // Every mobile ship flies at the galaxy's engine level; a stationary one keeps its own.
      physics:
        boss || flagship
          ? {
              ...enemyEnginePhysics(route, archetype),
              aimTurnSeconds: ENEMY_AIM.boss.aimTurnSeconds,
            }
          : enemyEnginePhysics(route, archetype),
      // A heavy design such as the Twin hull frigate keeps its own approved span.
      sizeRatio: ordinaryHeavy(archetype) ? hullSizeRatio(archetype, assetKey) : catalog.sizeRatio,
      ...(second
        ? {
            secondFire: withCadence(enemyFire({ level: weaponLevel, weapon: second.weapon })),
            ...("port" in second ? { secondPort: second.port } : {}),
          }
        : {}),
    };
    if (flagship) {
      definition = {
        ...definition,
        behaviour: siege("flagship"),
        hardpoints: definition.hardpoints.map((part) => ({ ...part, hp: FLAGSHIP_PART_HP })),
        sizeRatio: ENEMY_SIZE_RATIOS.flagship,
      };
    }
    cache.set(key, definition);
  }
  return definition;
}
