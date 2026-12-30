import { modulo } from "@andornaut/game-kit/runtime/numbers";

import { ENEMY_SWARM_RING } from "../../data/enemyNavigation.ts";
import { magnitude } from "../../lib/index.ts";
import { type WorldContext, worldDelta } from "../world/index.ts";
import { seeded } from "./course.ts";
import type { EnemyState } from "./enemyAi.ts";

/** A swarm ship's place on the ring around Ada, as angles increasing from the x axis to the y axis. */
export interface RingPlace {
  /** The way the ring turns: 1 increases the angle. */
  readonly side: -1 | 1;
  /** The angle from the ship's bearing to its place. */
  readonly turn: number;
}

const FULL_TURN = Math.PI * 2;

/** Whether a swarm ship sees Ada and attacks her near the ring. An escort without a leader does not. */
function rings(context: WorldContext, live: ReadonlySet<string>, ship: EnemyState): boolean {
  return (
    ship.archetype === "swarm" &&
    ship.hp > 0 &&
    ship.engaged &&
    !ship.disabled &&
    !ship.fleeing &&
    !ship.returning &&
    ship.lastSeen !== null &&
    ship.lastSeenAge === 0 &&
    (ship.escortOf === null || live.has(ship.escortOf)) &&
    magnitude(worldDelta(context, ship.lastSeen, ship.position)) <= ENEMY_SWARM_RING.joinDistance
  );
}

/**
 * The place of each swarm ship attacking Ada on the one ring they share (gameplay/ships.md "Swarm
 * ring"). The places are evenly spaced, in the order of the ships' own bearings, and turned to lie
 * nearest to them, so ships never trade places and the ring closes up when one leaves. Fewer than
 * two ships make no ring.
 */
export function swarmRing(
  context: WorldContext,
  ships: readonly EnemyState[],
): ReadonlyMap<string, RingPlace> {
  const places = new Map<string, RingPlace>();
  const swarm = ships.filter((ship) => ship.archetype === "swarm");
  if (swarm.length < 2) {
    return places;
  }
  const live = new Set(ships.flatMap((ship) => (ship.hp > 0 && !ship.disabled ? [ship.id] : [])));
  const members = swarm
    .filter((ship) => rings(context, live, ship))
    .map((ship) => {
      const out = worldDelta(context, ship.lastSeen!, ship.position);
      return { bearing: modulo(FULL_TURN, Math.atan2(out.y, out.x)), ship };
    })
    .sort((a, b) => a.bearing - b.bearing || (a.ship.id < b.ship.id ? -1 : 1));
  if (members.length < 2) {
    return places;
  }
  const step = FULL_TURN / members.length;
  const start =
    members.reduce((sum, { bearing }, index) => sum + bearing - index * step, 0) / members.length;
  // The first pack by id turns the ring, so it keeps its way until that pack is gone.
  const lead = members
    .map(({ ship }) => ship.packId ?? ship.id)
    .reduce((first, id) => (id < first ? id : first));
  const side = seeded(lead, 14) < 0.5 ? -1 : 1;
  for (const [index, { bearing, ship }] of members.entries()) {
    places.set(ship.id, { side, turn: start + index * step - bearing });
  }
  return places;
}
