import { FLAGSHIP_SURRENDER_HP } from "../../data/enemyIdentity.ts";
import { ENEMY_RECOVERY_DELAY } from "../../data/enemyNavigation.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../../data/phantom.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import {
  cloaked,
  damageEnemy,
  enemyDefeated,
  type EnemyState,
  provokeEnemy,
  unprovoked,
} from "../ai/index.ts";
import { shareCombat } from "../combatBegun.ts";
import { storedHullDamage } from "../difficulty.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { escortPackId, liveEnemy } from "../geography.ts";
import { coveredContact } from "../rockPassage.ts";
import { MOVING_ROCK_PREFIX } from "../rockRicochet.ts";
import type { FlightEvent, FlightState, Shot, SpaceObject } from "../types.ts";
import { destroyEnemy, dropFromRock, isExplorationWreck, markBlasted } from "./destruction.ts";
import { blastCover, enemyTouched, hitPart, partReach, screenGap } from "./enemyHitGeometry.ts";
import { explosionCue, minePopCue, rockBreakCue } from "./flightAudio.ts";
import { creditHostileStation } from "./hostileStationReward.ts";
import {
  recordBlastFlash,
  recordProjectileImpact,
  recordProvocationPulse,
} from "./impactFeedback.ts";
import { armed } from "./mines.ts";
import { missileDefeats } from "./missileDefeats.ts";
import { projectileContact, projectileSceneryContact, shotRadius } from "./projectileContact.ts";
import { blastCoversRock } from "./rockBlastCoverage.ts";

type Retaliator = SpaceObject & { enemy: EnemyState };

/**
 * The live retaliators an attack on `struck` provokes, loaded or retained: its spawn group peers, or
 * a platform's worker.
 */
function retaliatorPeers(
  flight: FlightState,
  struck: SpaceObject,
  before: EnemyState,
): Retaliator[] {
  const packId =
    before.packId !== null && before.archetype === "platform"
      ? escortPackId(before.packId)
      : before.archetype === "retaliator"
        ? before.packId
        : null;
  return packId === null
    ? []
    : [...flight.objects, ...Object.values(flight.world.notables)].filter(
        (member): member is Retaliator =>
          member !== null &&
          member.id !== struck.id &&
          member.enemy?.archetype === "retaliator" &&
          member.enemy.packId === packId &&
          liveEnemy(member),
      );
}

/** Shows one pulse for the first attack on a neutral retaliator group or its platform. */
function cueRetaliatorGroup(
  flight: FlightState,
  struck: SpaceObject,
  before: EnemyState,
  peers: readonly Retaliator[],
): void {
  const retaliator = before.archetype === "retaliator";
  if (retaliator && !unprovoked(before)) {
    return;
  }
  if (
    peers.some(({ enemy }) => enemy.provocationCued || enemy.hitAt !== undefined || enemy.engaged)
  ) {
    return;
  }

  const anchor = retaliator && struck.hp > 0 ? struck : peers[0];
  if (!anchor) {
    return;
  }
  if (anchor === struck) {
    struck.enemy!.provocationCued = true;
  }
  for (const { enemy } of peers) {
    enemy.provocationCued = true;
  }
  recordProvocationPulse(flight, anchor);
}

/**
 * Follows a frigate from Ada's first damage to it (gameplay/quests.md "Achievements", Not a
 * Scratch). Ramming one is a hit on her too, so it leaves no clean attempt.
 */
function trackFrigate(
  flight: FlightState,
  frigate: SpaceObject,
  events: FlightEvent[],
  source: "ally" | "attack" | "collision",
): void {
  if (source !== "ally") {
    const duels = (flight.frigateDuels ??= {});
    duels[frigate.id] ??= source === "attack";
    if (frigate.hp <= 0 && duels[frigate.id]) {
      events.push({ feat: "notAScratch", type: "featEarned" });
    }
  }
  if (frigate.hp <= 0) {
    delete flight.frigateDuels?.[frigate.id];
  }
}

/**
 * Damages a hull or scenery, then resolves the shared combat outcome. An ally's hit never provokes a
 * retaliator or its group (gameplay/ships.md "Finale allies").
 */
export function hit(
  content: GameContent,
  amount: number,
  part: string | null,
  object: SpaceObject,
  flight: FlightState,
  events: FlightEvent[],
  source: "ally" | "attack" | "collision" = "attack",
): void {
  if (object.hp <= 0) {
    return;
  }
  if (object.kind === "enemy" && object.enemy) {
    if (isExplorationWreck(flight, object)) {
      return;
    }
    const before = object.enemy;
    const definition = enemyEquipmentDefinition(flight.galaxy, before);
    // A hit tells the ship where Ada is, but an ally's tells a retaliator nothing.
    const after = damageEnemy(
      definition,
      {
        amount: storedHullDamage(content, definition.hp, before.hp, amount),
        begins: source === "attack",
        from: flight.player,
        hardpointId: part,
        provokes: source !== "ally" || before.archetype !== "retaliator",
      },
      before,
    );
    if (after === before) {
      return;
    }
    const phantom = flight.phantom;
    if (
      object.id === PHANTOM_FLAGSHIP &&
      before.archetype === "capital" &&
      flight.galaxy === 6 &&
      phantom?.phase === "flagship" &&
      phantom.wave === PHANTOM_TUNING.waves &&
      phantom.enemyIds.includes(object.id) &&
      after.hp <= FLAGSHIP_SURRENDER_HP
    ) {
      object.enemy = {
        ...after,
        disabled: true,
        engaged: false,
        hp: FLAGSHIP_SURRENDER_HP,
        surrendered: true,
      };
      object.hp = FLAGSHIP_SURRENDER_HP;
      if (flight.enemyBeams) {
        flight.enemyBeams = flight.enemyBeams.filter((beam) => beam.ownerId !== object.id);
      }
      events.push({ id: object.id, type: "enemySurrendered" });
      return;
    }
    object.enemy = after;
    // A hit that destroys the ship begins the fight for its group too.
    shareCombat(flight.objects);
    object.hp = enemyDefeated(after) ? 0 : Math.max(1, after.hp);
    after.hullRecoversAt = flight.time + ENEMY_RECOVERY_DELAY;
    if (after.archetype === "frigate") {
      trackFrigate(flight, object, events, source);
    }
    if (source === "attack") {
      const peers = retaliatorPeers(flight, object, before);
      cueRetaliatorGroup(flight, object, before, peers);
      // An attack on any retaliator, lethal or not, turns its whole loaded spawn group hostile, and
      // one on a platform turns its worker.
      // A retained member out of range stays settled at home, as any ship streaming out is stored.
      for (const peer of peers) {
        if (flight.objects.includes(peer)) {
          peer.enemy = provokeEnemy(flight.player, peer.enemy);
        }
      }
    }
  } else {
    object.hp -= amount;
  }
  if (object.hp > 0) {
    return;
  }
  if (object.kind === "enemy") {
    destroyEnemy(object, flight, creditHostileStation(flight, events, object));
    events.push({ id: object.id, type: "enemyDestroyed" });
  }
  if (object.asteroid) {
    events.push({
      asteroid: object.asteroid,
      ...(object.crystals ? { crystals: object.crystals } : {}),
      id: object.id,
      type: "asteroidDestroyed",
      x: object.x,
      y: object.y,
    });
    rockBreakCue(flight, object);
  }
  if (object.river && flight.galaxy === 3) {
    flight.world.notables[object.id] = null;
    events.push({
      id: object.id,
      type: "riverDebrisRetired",
      velocity: object.velocity ?? { x: 0, y: 0 },
      x: object.x,
      y: object.y,
    });
  }
  if (object.kind === "debris") {
    events.push({ id: object.id, type: "debrisCleared" });
  }
  // A planned moving rock drops loot like the static rock it was chosen from.
  if (object.kind === "rock" || object.id.startsWith(MOVING_ROCK_PREFIX)) {
    dropFromRock(content, object, flight);
  }
}

export function createHitResolution(
  projectileScenery: Parameters<typeof projectileContact>[0] & {
    readonly kinds: readonly string[];
  },
) {
  const { frameOf, kinds: SCENERY } = projectileScenery;
  const STRUCK = ["enemy", ...SCENERY];

  /**
   * Ada's shot strikes every enemy and obstacle it touches at its position that it has not struck,
   * until it is spent.
   */
  function strike(
    content: GameContent,
    shot: Shot,
    flight: FlightState,
    events: FlightEvent[],
    from?: Vec,
  ): void {
    if (shot.damage === undefined) {
      return;
    }
    const before = events.length;
    for (const object of flight.objects) {
      if (
        !STRUCK.includes(object.kind) ||
        object.hp <= 0 ||
        object.enemy?.salvaged ||
        cloaked(object.enemy) ||
        isExplorationWreck(flight, object) ||
        shot.hitIds.includes(object.id) ||
        (object.kind === "enemy"
          ? !enemyTouched(flight, ROUTE_POSITION[flight.galaxy], object, shot, shotRadius(shot))
          : !projectileSceneryContact(projectileScenery, flight, object, shot, shotRadius(shot)))
      ) {
        continue;
      }
      const part = hitPart(content, flight, partReach(content), shotRadius(shot), shot, object);
      const at = projectileContact(
        projectileScenery,
        flight,
        object,
        shot,
        shotRadius(shot),
        from,
        part,
      );
      // A hit inside a footprint the rock passes beneath counts for nothing; the shot flies on.
      if (coveredContact(at, object)) {
        continue;
      }
      shot.hitIds.push(object.id);
      recordProjectileImpact(flight, {
        ...at,
        age: 0,
        id: `${shot.id}:${object.id}`,
        targetId: object.id,
        ...(shot.effectFamily
          ? { direction: { ...shot.velocity }, family: shot.effectFamily }
          : {}),
      });
      hit(content, shot.damage, part, object, flight, events, shot.ally ? "ally" : "attack");
      if (shot.blast !== undefined) {
        blast(content, shot.damage, shot.blast, at, object, flight, events);
      }
      if (!shot.piercing) {
        shot.life = 0;
      }
      if (shot.life <= 0) {
        break;
      }
    }
    missileDefeats(shot, before, events);
  }

  /**
   * A missile's blast is a circle on screen of radius `radius` about the impact (gameplay/rules.md
   * "Flight and combat"): it deals full damage to every other live enemy or rock whose drawn
   * shape overlaps it, except a rock whose point of interest's footprint holds the impact. Armed
   * mines whose centre it covers pop. The blast shows one flash, which stands in for
   * the destruction flash of every enemy the impact destroys, the struck one included. `struck`,
   * damaged directly by its hit, is "mine" for a mine the caller has popped and null for a missile
   * that exploded at the end of its reach. Only a blast that hits nothing sounds as an explosion.
   */
  function blast(
    content: GameContent,
    amount: number,
    radius: number,
    at: Vec,
    struck: SpaceObject | "mine" | null,
    flight: FlightState,
    events: FlightEvent[],
  ): void {
    let landed = struck !== null;
    for (const mine of flight.mines) {
      if (armed(mine) && screenGap(flight, at, mine) <= radius) {
        mine.end = { age: 0, kind: "pop" };
        minePopCue(flight, mine);
        landed = true;
      }
    }
    for (const object of [...flight.objects]) {
      if (
        object === struck ||
        object.hp <= 0 ||
        object.enemy?.salvaged ||
        cloaked(object.enemy) ||
        isExplorationWreck(flight, object)
      ) {
        continue;
      }
      if (object.kind !== "enemy") {
        if (
          (object.kind === "rock" ||
            (object.kind === "debris" &&
              (object.asteroid || (flight.galaxy === 3 && object.river)))) &&
          !coveredContact(at, object) &&
          blastCoversRock(frameOf, flight, radius, at, object)
        ) {
          hit(content, amount, null, object, flight, events);
          landed = true;
        }
        continue;
      }
      const covered = blastCover(content, flight, radius, at, object);
      if (covered === null) {
        continue;
      }
      landed = true;
      hit(content, amount, covered.part, object, flight, events);
      markBlasted(object, flight);
    }
    if (struck && struck !== "mine") {
      markBlasted(struck, flight);
    }
    recordBlastFlash(flight, { age: 0, radius, x: at.x, y: at.y });
    if (!landed) {
      explosionCue(flight, "player", radius, at);
    }
  }

  return { blast, strike };
}
