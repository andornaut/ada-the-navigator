import { isNonnegative, isPositive } from "@andornaut/game-kit/runtime/json";
import { clamp01 } from "@andornaut/game-kit/runtime/numbers";
import { randomStream } from "@andornaut/game-kit/runtime/random";

import type { Vec } from "../data/types.ts";
import { PELLET_VARIATION, type WeaponDefinition } from "../data/weaponCatalog.ts";
import { fromScreen, rotate, toScreen } from "../lib/index.ts";

export interface VolleyContext {
  readonly aim: Vec;
  readonly baseDamage: number;
  readonly baseLifetime: number;
  readonly baseSpeed: number;
  /** Shooter velocity captured once at launch; omitted for existing stationary/allied fire. */
  readonly inheritedVelocity?: Vec;
  readonly origin: Vec;
  /** The random change to the pellet at `index` in the volley; omitted, pellets fly true. */
  readonly pelletVariation?: (index: number) => PelletVariation;
  readonly viewportWidth: number;
}
/** A Scattershot pellet's change of angle, and the ratio its speed is multiplied by. */
export interface PelletVariation {
  readonly degrees: number;
  readonly speedRatio: number;
}
export interface ProjectileFade {
  readonly fadeStartFraction: number;
  readonly initialLife: number;
  /** Weapon-relative range used for lifetime, excluding inherited launch velocity. */
  readonly projectedRange: number;
}
/** A bolt fired in a fan of several: the volley's bolt count and its world fire point. */
export interface BoltFan {
  readonly count: number;
  readonly origin: Vec;
}
interface PlayerProjectile extends Vec {
  readonly blast?: number;
  readonly damage: number;
  readonly delay?: number;
  readonly fade?: ProjectileFade;
  /** Presentation only: the fan a bolt belongs to, which draws as one wedge while it is close. */
  readonly fan?: BoltFan;
  readonly life: number;
  readonly projectile: Exclude<WeaponDefinition["projectileKind"], "beam">;
  readonly velocity: Vec;
}
export interface PlayerVolley {
  readonly interval: number;
  readonly projectiles: readonly PlayerProjectile[];
}

/**
 * The unit world heading `degrees` off `aim` in the projected aim plane, so a fan spreads the
 * same on screen at every heading and whoever fires it; a zero aim gives a zero heading.
 */
export function fanHeading(aim: Vec, degrees: number): Vec {
  const length = Math.hypot(aim.x, aim.y);
  if (!Number.isFinite(length) || length === 0) {
    return { x: 0, y: 0 };
  }
  const unit = { x: aim.x / length, y: aim.y / length };
  const world = fromScreen(rotate((degrees * Math.PI) / 180, toScreen(unit)));
  const worldLength = Math.hypot(world.x, world.y);
  return { x: world.x / worldLength, y: world.y / worldLength };
}

/**
 * The random change to the pellet with shot id `id`, Ada's or an enemy's. Each pellet has its own
 * stream, so it shifts no other roll.
 */
export function pelletVariation(seed: number, id: string): PelletVariation {
  const random = randomStream(seed, `pellet:${id}`);
  const eitherWay = () => random() * 2 - 1;
  return {
    degrees: eitherWay() * PELLET_VARIATION.degrees,
    speedRatio: 1 + eitherWay() * PELLET_VARIATION.speedShare,
  };
}

/**
 * Flight owns collision, aging and identity; this helper only describes one automatic volley
 * of projectiles. A hitscan beam has no projectile and is refused.
 */
export function planPlayerVolley(
  definition: WeaponDefinition,
  context: VolleyContext,
): PlayerVolley {
  if (
    ![
      context.baseDamage,
      context.baseLifetime,
      context.baseSpeed,
      context.viewportWidth,
      definition.damageRatio,
      definition.intervalSeconds,
      definition.speedRatio,
    ].every(isPositive) ||
    ![context.origin.x, context.origin.y].every(Number.isFinite) ||
    definition.projectileKind === "beam" ||
    (context.inheritedVelocity !== undefined &&
      ![context.inheritedVelocity.x, context.inheritedVelocity.y].every(Number.isFinite)) ||
    (definition.blastRadius !== null && !isPositive(definition.blastRadius)) ||
    !definition.anglesDegrees.length ||
    !definition.anglesDegrees.every(Number.isFinite) ||
    (definition.pelletDelays !== undefined &&
      (definition.projectileKind !== "dot" ||
        definition.pelletDelays.length !== definition.anglesDegrees.length ||
        !definition.pelletDelays.every(isNonnegative))) ||
    (definition.rangeWorld !== null && !isPositive(definition.rangeWorld)) ||
    (definition.fadeStartFraction !== null &&
      (!Number.isFinite(definition.fadeStartFraction) ||
        definition.fadeStartFraction < 0 ||
        definition.fadeStartFraction >= 1 ||
        definition.rangeWorld === null))
  ) {
    throw new RangeError("Invalid player projectile definition or context");
  }
  const interval = definition.intervalSeconds;
  const length = Math.hypot(context.aim.x, context.aim.y);
  if (!Number.isFinite(length) || length === 0) {
    return { interval, projectiles: [] };
  }
  const damage = context.baseDamage * definition.damageRatio;
  const count = definition.anglesDegrees.length;
  const fan =
    definition.projectileKind === "bolt" && count > 1
      ? { fan: { count, origin: { x: context.origin.x, y: context.origin.y } } }
      : {};
  const projectiles = definition.anglesDegrees.map((degrees, index): PlayerProjectile => {
    const variation =
      definition.projectileKind === "dot" ? context.pelletVariation?.(index) : undefined;
    const heading = fanHeading(context.aim, degrees + (variation?.degrees ?? 0));
    const speed = context.baseSpeed * definition.speedRatio * (variation?.speedRatio ?? 1);
    const delay = definition.pelletDelays?.[index];
    return {
      ...(definition.blastRadius === null ? {} : { blast: definition.blastRadius }),
      damage,
      ...(delay ? { delay } : {}),
      ...projectileReach(definition, speed, context.baseLifetime),
      ...fan,
      projectile: definition.projectileKind as PlayerProjectile["projectile"],
      velocity: {
        x: heading.x * speed + (context.inheritedVelocity?.x ?? 0),
        y: heading.y * speed + (context.inheritedVelocity?.y ?? 0),
      },
      x: context.origin.x,
      y: context.origin.y,
    };
  });
  return { interval, projectiles };
}

/**
 * A projectile's life, and its fade when the weapon fades, at `speed`: a ranged weapon flies its
 * reach, excluding inherited velocity; others fly `baseLifetime`.
 */
export function projectileReach(
  definition: Pick<WeaponDefinition, "fadeStartFraction" | "rangeWorld">,
  speed: number,
  baseLifetime: number,
): { fade?: ProjectileFade; life: number } {
  const range = definition.rangeWorld;
  if (range === null) {
    return { life: baseLifetime };
  }
  const life = range / speed;
  return definition.fadeStartFraction === null
    ? { life }
    : {
        fade: {
          fadeStartFraction: definition.fadeStartFraction,
          initialLife: life,
          projectedRange: range,
        },
        life,
      };
}

/** Remaining lifetime tracks weapon-relative range independently of inherited launch velocity. */
export function projectileOpacity(fade: ProjectileFade, remainingLife: number): number {
  if (!isPositive(fade.initialLife) || !Number.isFinite(remainingLife)) {
    return 0;
  }
  const traveled = 1 - clamp01(remainingLife / fade.initialLife);
  return traveled <= fade.fadeStartFraction
    ? 1
    : Math.max(0, (1 - traveled) / (1 - fade.fadeStartFraction));
}
