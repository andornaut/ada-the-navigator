import { describe, expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { enemyCatalog, type Point } from "../../data/enemyCatalog.ts";
import { createEnemy, type EnemyState, stepEnemy } from "./enemyAi.ts";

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

describe("a swarm's spread", () => {
  // The least and most median share of a full turn that stays empty: open, but never an even ring.
  it.each([
    [3, 0.4, 0.68],
    [5, 0.25, 0.48],
    [8, 0.16, 0.32],
  ])("loosens a pack of %i round Ada without spacing it evenly", (size, even, bunched) => {
    const ships = pack(size);
    const player = { x: 0, y: 0 };
    const gaps: number[] = [];
    let closest = Infinity;
    fly(ships, 60, { x: 0, y: 0 }, player, () => {
      gaps.push(largestGap(ships, player) / FULL_TURN);
      closest = Math.min(
        closest,
        ...ships.map(({ position }) => Math.hypot(position.x - player.x, position.y - player.y)),
      );
    });
    const median = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]!;
    expect(median).toBeGreaterThan(even);
    expect(median).toBeLessThan(bunched);
    // Nobody crosses her.
    expect(closest).toBeGreaterThan(definition.preferredRange.min * 0.6);
  });

  it("parts two ships circling the same way side by side", () => {
    // Both phases circle the same way; 100 units apart they are beyond peer separation.
    const ships = [0, 1].map((index) => ({
      ...pack(2)[index]!,
      phase: 0.7,
      position: { x: 115 * Math.cos(index * 0.9), y: 115 * Math.sin(index * 0.9) },
    }));
    const player = { x: 0, y: 0 };
    const apart = () => FULL_TURN - largestGap(ships, player);
    fly(ships, 1, { x: 0, y: 0 }, player, () => {});
    const before = apart();
    fly(ships, 10, { x: 0, y: 0 }, player, () => {});
    expect(apart()).toBeGreaterThan(before + 0.3);
  });
});
