import { type EnemyDefinition, enemyOnly } from "../../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import type { GameContent } from "../../data/types.ts";
import { BEAM, LANCE_HIT_RADIUS, WEAPON_REACH, weaponAt } from "../../data/weaponCatalog.ts";
import { toScreen } from "../../lib/index.ts";
import type { EnemyAttackAdmission, EnemyAttackOpportunity } from "../ai/index.ts";
import { partsExit } from "../convex.ts";
import {
  CROSSBOW_MOUNT_GAP,
  crossbowAllowedPaths,
  type CrossbowAttackPath,
  crossbowSector,
} from "../earlyEncounterPatterns.ts";
import { EARLY_LANCE_SECONDS } from "../earlyEncounterRuntime.ts";
import { BEAM_TIMING } from "../enemyBeamState.ts";
import { enemyPhysicalBody } from "../enemyBody.ts";
import { planEnemyProjectile } from "../enemyProjectiles.ts";
import { needleCourses } from "../needle/index.ts";
import { fanHeading } from "../playerProjectiles.ts";
import { direction } from "../shipPhysics.ts";
import type { FlightState, SpaceObject } from "../types.ts";
import { flightWorldContext, worldDelta } from "../world/index.ts";
import { projectedLength } from "./beams/enemyBeams.ts";
import { shotRadius } from "./projectileContact.ts";

export function crossbowFrame(flight: FlightState, actor: SpaceObject, elapsed: number) {
  const exit = needleCourses(flight)?.eye.path.at(-1);
  return exit && actor.enemy
    ? crossbowSector(
        flightWorldContext(flight),
        { elapsed },
        { exit, home: actor.enemy.home, vertex: { x: actor.x, y: actor.y } },
      )
    : undefined;
}

/** An attack's path from where its whole width clears Crossbow's drawn hull. */
export function crossbowPath(
  flight: FlightState,
  actor: SpaceObject,
  path: CrossbowAttackPath,
): CrossbowAttackPath {
  const body = actor.enemy && enemyPhysicalBody(ROUTE_POSITION[flight.galaxy], actor.enemy);
  if (!body) {
    return path;
  }
  const { from, screenRadius, travel } = path;
  const muzzle = worldDelta(flightWorldContext(flight), actor, from);
  const end = { x: muzzle.x + travel.x, y: muzzle.y + travel.y };
  const share = partsExit(body, toScreen(muzzle), toScreen(end), screenRadius);
  return {
    ...path,
    from: { x: from.x + travel.x * share, y: from.y + travel.y * share },
    travel: { x: travel.x * (1 - share), y: travel.y * (1 - share) },
  };
}

/**
 * One step's attack admission for Crossbow: an attack waits until it fits the active sector and
 * CROSSBOW_MOUNT_GAP has passed since another mount fired the same weapon.
 */
export function crossbowAdmission(
  context: Parameters<typeof crossbowAttack>[0],
  definition: EnemyDefinition,
  actor: SpaceObject,
): (opportunity: EnemyAttackOpportunity) => EnemyAttackAdmission {
  const firedNow = new Set<string>();
  return (opportunity) => {
    const { delay, hardpointId, profile } = opportunity;
    const gap = CROSSBOW_MOUNT_GAP[profile.weapon === "heavyMissile" ? "heavyMissile" : "other"];
    const recent = definition.hardpoints.some((part) => {
      const mount = actor.enemy?.hardpoints.find(({ id }) => id === part.id);
      return (
        part.kind === "weapon" &&
        part.id !== hardpointId &&
        part.fire.weapon === profile.weapon &&
        mount !== undefined &&
        mount.hp > 0 &&
        // A mount's cooldown starts at its interval when it fires.
        part.fire.interval - mount.cooldown + delay < gap
      );
    });
    if (recent || firedNow.has(profile.weapon)) {
      return "hold";
    }
    const allowed = crossbowAttack(context, actor, opportunity);
    if (allowed !== "hold") {
      firedNow.add(profile.weapon);
    }
    return allowed;
  };
}

/** The shots of a due attack that fit the active sector, or a hold until one does. */
function crossbowAttack(
  context: {
    readonly content: GameContent;
    readonly flight: FlightState;
    /** The game area's width, which the charged lance reaches. */
    readonly viewportWidth: number;
  },
  actor: SpaceObject,
  opportunity: EnemyAttackOpportunity,
): EnemyAttackAdmission {
  const { content, flight, viewportWidth } = context;
  const state = actor.enemy?.earlyEncounter;
  if (state?.kind !== "crossbow") {
    return "hold";
  }
  const { aim, delay, launchVelocity, origin, profile } = opportunity;
  const sector = crossbowFrame(flight, actor, state.elapsed + delay);
  if (sector?.phase !== "active") {
    return "hold";
  }
  const admit = (fireBy: number, paths: readonly CrossbowAttackPath[]): EnemyAttackAdmission => {
    const allowed = crossbowAllowedPaths(flightWorldContext(flight), sector, {
      fireBy,
      paths: paths.map((path) => crossbowPath(flight, actor, path)),
    });
    return allowed.length ? allowed : "hold";
  };
  if (profile.weapon === "chargedLance") {
    const heading = direction(aim);
    const projection = projectedLength(heading);
    if (state.pendingLance || !projection) {
      return "hold";
    }
    const range = viewportWidth / projection;
    return admit(EARLY_LANCE_SECONDS, [
      {
        from: origin,
        screenRadius: LANCE_HIT_RADIUS,
        travel: { x: heading.x * range, y: heading.y * range },
      },
    ]);
  }
  if (profile.weapon === "phaser") {
    const heading = direction(aim);
    const range = WEAPON_REACH.enemy.phaser;
    return admit(BEAM_TIMING.phaser.fires, [
      {
        from: origin,
        screenRadius: BEAM.halfWidth,
        travel: { x: heading.x * range, y: heading.y * range },
      },
    ]);
  }
  const { projectile } = profile;
  if (projectile === "mine" || projectile === "beam" || enemyOnly(profile.weapon)) {
    return "hold";
  }
  const definition = weaponAt(profile.weapon, profile.level);
  const launchContext = {
    baseLifetime: content.tuning.flight.enemyProjectileLifetime,
    definition,
    inheritedVelocity: launchVelocity,
  };
  const paths = profile.angles.map((degrees) => {
    const launch = planEnemyProjectile(launchContext, {
      aim: fanHeading(aim, degrees),
      origin,
      speed: profile.projectileSpeed,
      weapon: profile.weapon,
    });
    return {
      from: origin,
      screenRadius: Math.max(shotRadius({ projectile }), launch.blast ?? 0),
      travel: { x: launch.velocity.x * launch.life, y: launch.velocity.y * launch.life },
    };
  });
  return admit(Math.max(0, ...(profile.pelletDelays ?? [])), paths);
}
