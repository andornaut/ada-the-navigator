import type { Vec } from "../data/types.ts";
import type { WeaponDefinition } from "../data/weaponCatalog.ts";
import type { FireIntent } from "./ai/index.ts";
import { fanHeading, type PelletVariation, projectileReach } from "./playerProjectiles.ts";

interface EnemyProjectileContext {
  readonly baseLifetime: number;
  /** The shared weapon's definition at its level, or null for a Ring burst bolt. */
  readonly definition: WeaponDefinition | null;
  readonly inheritedVelocity: Readonly<Vec>;
}

type EnemyRay = Readonly<Pick<FireIntent, "aim" | "origin">>;

/** An enemy pellet's fire with its random change of angle and speed; its reach stays. */
export function variedPellet<Fire extends Pick<FireIntent, "aim" | "speed">>(
  { degrees, speedRatio }: PelletVariation,
  fire: Fire,
): Fire {
  return { ...fire, aim: fanHeading(fire.aim, degrees), speed: fire.speed * speedRatio };
}

/**
 * Captures a traveling shot's world velocity and reach once per launch: a shared weapon's shot
 * flies the reach it was fired with and its weapon's fade; the only enemy-only shot that flies,
 * the Ring burst bolt, has no fade.
 */
export function planEnemyProjectile(
  context: EnemyProjectileContext,
  fire: EnemyRay & Readonly<Pick<FireIntent, "reach" | "speed">>,
) {
  const { baseLifetime, definition, inheritedVelocity } = context;
  const reach = definition
    ? projectileReach({ ...definition, rangeWorld: fire.reach }, fire.speed, baseLifetime)
    : { life: (fire.reach ?? 0) / fire.speed };
  return {
    ...(definition?.blastRadius === null || definition === null
      ? {}
      : { blast: definition.blastRadius }),
    ...reach,
    velocity: {
      x: fire.aim.x * fire.speed + (definition ? inheritedVelocity.x : 0),
      y: fire.aim.y * fire.speed + (definition ? inheritedVelocity.y : 0),
    },
  };
}
