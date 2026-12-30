import {
  ANDROMEDA_REDACT,
  BOSS_GAP_SECONDS,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import type { FlightEvent, FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const BOSSES: Readonly<Record<GalaxyNumber, string>> = {
  1: SUNFLOWER_CAPITAL_BOSS.id,
  2: CARTWHEEL_CLAIM.id,
  3: WHIRLPOOL_CAPITAL_BOSS.id,
  4: NEEDLE_CADENCE.id,
  5: ANDROMEDA_REDACT.id,
  6: PHANTOM_FLAGSHIP,
};

/**
 * What a ship of a boss's formation does about an Ada it need not see: it knows where she is, and
 * a boss also closes at its top speed while its hull is off screen. A boss whose perception she
 * has left ends its chase.
 */
export type EnemyPursuit = "closes" | "ends" | "knows";

/** Whether a living boss fights Ada: engaged, until it turns home or flees. */
export const bossFights = ({ enemy }: SpaceObject): boolean =>
  enemy!.engaged && !enemy!.returning && !enemy!.fleeing;

/** Whether the galaxy's boss fights Ada now. */
export function bossEngaged({ galaxy, objects }: Pick<FlightState, "galaxy" | "objects">): boolean {
  const boss = objects.find(({ id }) => id === BOSSES[galaxy]);
  return Boolean(
    boss?.enemy &&
    boss.hp > 0 &&
    !boss.enemy.disabled &&
    !boss.enemy.surrendered &&
    bossFights(boss),
  );
}

/** Whether Ada is in a galaxy's boss battle now, the finale's waves before its flagship included. */
export const bossBattle = (flight: FlightState): boolean =>
  bossEngaged(flight) || (flight.galaxy === 6 && flight.phantom?.phase === "waves");

/** Whether an event is the galaxy's boss beaten: destroyed, or the flagship's surrender. */
export const beatsBoss = (galaxy: GalaxyNumber, event: FlightEvent): boolean =>
  (event.type === "enemyDestroyed" || event.type === "enemySurrendered") &&
  event.id === BOSSES[galaxy];

/** Seconds each boss has fought with no enemy ship on screen or shot in flight, never saved. */
const gaps = new WeakMap<SpaceObject, number>();

/** Whether a living boss's hull meter shows: it fights, and Ada has not outrun its formation. */
export const bossMeterShows = (boss: SpaceObject): boolean =>
  bossFights(boss) && (gaps.get(boss) ?? 0) < BOSS_GAP_SECONDS;

/** Whether the hull meter of the galaxy's boss shows now. */
export function bossMeterVisible({
  galaxy,
  objects,
}: Pick<FlightState, "galaxy" | "objects">): boolean {
  const boss = objects.find(({ id }) => id === BOSSES[galaxy]);
  return Boolean(
    boss?.enemy &&
    boss.hp > 0 &&
    !boss.enemy.disabled &&
    !boss.enemy.surrendered &&
    bossMeterShows(boss),
  );
}

/**
 * Times how long the galaxy's boss has fought out of Ada's sight. At `BOSS_GAP_SECONDS` its meter
 * hides, and only an enemy ship on screen brings it back.
 */
export function timeBossGap(
  { dt, shipOnScreen }: Readonly<{ dt: number; shipOnScreen: () => boolean }>,
  flight: FlightState,
): void {
  const boss = flight.objects.find((object) => object.id === BOSSES[flight.galaxy]);
  if (!boss?.enemy) {
    return;
  }
  const gap = gaps.get(boss) ?? 0;
  const shotInFlight =
    flight.shots.some((shot) => shot.enemy) || Boolean(flight.enemyBeams?.length);
  if (!bossFights(boss) || (shotInFlight && gap < BOSS_GAP_SECONDS) || shipOnScreen()) {
    gaps.delete(boss);
  } else {
    gaps.set(boss, gap + dt);
  }
}

/** Whether a ship is a boss or one of its escorts. */
export const inFormation = (boss: string, { enemy, id }: SpaceObject): boolean =>
  id === boss || enemy?.escortOf === boss;

/** Whether Ada has neither hit one of a boss's ships nor met it in a fight. */
export const formationUntouched = (boss: string, flight: FlightState): boolean =>
  !flight.objects.some(
    (object) =>
      inFormation(boss, object) &&
      (object.enemy!.engaged ||
        object.enemy!.hitAt !== undefined ||
        object.enemy!.foughtAt !== undefined),
  ) &&
  // A ship destroyed in one hit leaves only its casualty record.
  !Object.entries(flight.world.notables).some(
    ([key, object]) => object === null && key.startsWith(`${boss}:`),
  );

/** Whether a ship is a galaxy's boss or one of its escorts, for each ship asked. */
export const bossFormation =
  (galaxy: GalaxyNumber): ((object: SpaceObject) => boolean) =>
  (object) =>
    inFormation(BOSSES[galaxy], object);

/**
 * How the galaxy's boss and its formation pursue Ada this step (gameplay/ships.md "Boss
 * approach"): while the boss fights her, and once she reaches Manta Dreadnought's site. Undefined
 * without such a boss.
 */
export function bossPursuit(
  flight: FlightState,
  progress: Pick<GalaxyProgress, "requiredSites" | "sounder">,
): ((object: SpaceObject) => EnemyPursuit | undefined) | undefined {
  const id = BOSSES[flight.galaxy];
  const boss = flight.objects.find((object) => object.id === id);
  if (!boss?.enemy || boss.hp <= 0 || boss.enemy.disabled || boss.enemy.surrendered) {
    return undefined;
  }
  const { player } = flight;
  const world = flightWorldContext(flight);
  const site = progress.requiredSites?.holodisk ?? boss;
  const reached =
    flight.galaxy === 3 &&
    progress.sounder?.phase === "active" &&
    !boss.enemy.returning &&
    worldDistance(world, site, player) <= WHIRLPOOL_CAPITAL_BOSS.approach;
  if (!reached && !bossFights(boss)) {
    return undefined;
  }
  const { perception } = enemyEquipmentDefinition(flight.galaxy, boss.enemy);
  if (!reached && worldDistance(world, boss, player) > perception) {
    return (object) => (object === boss ? "ends" : undefined);
  }
  return (object) => {
    const { enemy } = object;
    if (!enemy || !inFormation(id, object) || enemy.disabled || enemy.fleeing) {
      return undefined;
    }
    // The flagship keeps its fight speed; its escorts come for her.
    return object === boss && id !== PHANTOM_FLAGSHIP ? "closes" : "knows";
  };
}
