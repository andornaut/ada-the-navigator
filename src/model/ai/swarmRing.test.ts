import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { enemyCatalog, type Point } from "../../data/enemyCatalog.ts";
import { createEnemy, type EnemyState, stepEnemy } from "./enemyAi.ts";
import { swarmRing } from "./swarmRing.ts";

const dt = 1 / 60;
const definition = enemyCatalog.swarm;
const FULL_TURN = Math.PI * 2;
const HULL = CONTENT.tuning.flight.shipRadius * 2;

/** An engaged pack arriving bunched on one side of Ada at the origin. */
const pack = (size: number): EnemyState[] =>
  Array.from({ length: size }, (_, index) => ({
    ...createEnemy(
      definition,
      { archetype: "swarm", id: `swarm:${index}`, packId: "pack", phase: index * 1.7 },
      { x: 260 + (index % 2) * 40, y: (index - size / 2) * 25 },
    ),
    engaged: true,
  }));

const largestGap = (ships: readonly EnemyState[], player: Point): number => {
  const bearings = ships
    .map(({ position }) => Math.atan2(position.y - player.y, position.x - player.x))
    .sort((a, b) => a - b);
  return Math.max(
    ...bearings.map((bearing, index) =>
      index ? bearing - bearings[index - 1]! : bearing + FULL_TURN - bearings.at(-1)!,
    ),
  );
};

/** Flies `ships` round Ada, who moves at `velocity`, calling `each` after every step. */
function fly(
  ships: EnemyState[],
  seconds: number,
  velocity: Point,
  player: Point,
  each: (shots: readonly Point[]) => void,
): void {
  for (let frame = 0; frame < seconds / dt; frame++) {
    const peers = ships.map((ship) => ({ ...ship }));
    const shots: Point[] = [];
    player.x += velocity.x * dt;
    player.y += velocity.y * dt;
    for (const [index, ship] of peers.entries()) {
      const intent = stepEnemy(
        definition,
        {
          adaWidth: HULL,
          aim: 1,
          dt,
          initialPackSizes: {},
          peers,
          player: { ...player },
          playerTrend: velocity,
          playerVelocity: velocity,
          routePosition: 1,
          targetable: true,
          view: { bottom: 180, left: 360, right: 360, top: 180 },
          visibility: "visible",
        },
        ship,
      );
      ships[index] = {
        ...intent.state,
        position: {
          x: ship.position.x + intent.velocity.x * dt,
          y: ship.position.y + intent.velocity.y * dt,
        },
      };
      shots.push(...intent.fire.map(({ origin }) => origin));
    }
    each(shots);
  }
}

describe("a swarm's ring", () => {
  it.each([3, 5, 8])("puts a pack of %i all round Ada, firing from every side", (size) => {
    const ships = pack(size);
    const player = { x: 0, y: 0 };
    const quarters = new Set<string>();
    let closest = Infinity;
    let covered = 0;
    let steps = 0;
    fly(ships, 20, { x: 40, y: 0 }, player, (shots) => {
      closest = Math.min(
        closest,
        ...ships.map(({ position }) => Math.hypot(position.x - player.x, position.y - player.y)),
      );
      for (const { x, y } of shots) {
        quarters.add(`${x > player.x} ${y > player.y}`);
      }
      steps++;
      covered += largestGap(ships, player) < (1.5 * FULL_TURN) / size ? 1 : 0;
    });
    expect(covered / steps).toBeGreaterThan(0.7);
    expect(quarters.size).toBe(4);
    // Nobody crosses her to reach the far side.
    expect(closest).toBeGreaterThan(definition.preferredRange.min * 0.6);
  });

  it("closes the gap a lost ship leaves", () => {
    const ships = pack(5);
    const player = { x: 0, y: 0 };
    const still = { x: 0, y: 0 };
    fly(ships, 8, still, player, () => {});
    ships.splice(2, 1);
    expect(largestGap(ships, player)).toBeGreaterThan((1.5 * FULL_TURN) / 4);
    fly(ships, 3, still, player, () => {});
    expect(largestGap(ships, player)).toBeLessThan((1.25 * FULL_TURN) / 4);
  });

  it("leaves out ships that flee, have lost sight of Ada or are far from her", () => {
    const player = { x: 0, y: 0 };
    const seeing = pack(6).map((ship) => ({ ...ship, lastSeen: player }));
    seeing[0]!.fleeing = true;
    seeing[1]!.lastSeenAge = 0.1;
    seeing[2]!.position = { x: 900, y: 0 };
    for (const ship of seeing.slice(3)) {
      ship.position = { x: 200, y: 0 };
    }
    expect([...swarmRing({}, seeing).keys()].sort()).toEqual(["swarm:3", "swarm:4", "swarm:5"]);
  });
});
