import { expect, it } from "vitest";

import { enemyCatalog } from "../data/enemyCatalog.ts";
import { createEnemy, type EnemyState } from "./ai/index.ts";
import { shareCombat } from "./combatBegun.ts";
import { escortPackId } from "./geography.ts";
import type { SpaceObject } from "./types.ts";

const ship = (id: string, state: Partial<EnemyState>): SpaceObject => {
  const point = { x: 0, y: 0 };
  const identity = { archetype: "fighter", id, packId: null, phase: 0 } as const;
  const enemy = { ...createEnemy(enemyCatalog.fighter, identity, point), ...state };
  return { ...point, enemy, hp: enemy.hp, id, kind: "enemy", radius: 10 };
};

it("begins the fight for a pack, its escorts and a leader's formation, and no one else", () => {
  const waiting = { engaged: true, inCombat: false };
  const pack = "pack";
  const ships = [
    ship("a", { engaged: true, inCombat: true, packId: pack }),
    ship("mate", { ...waiting, packId: pack }),
    ship("escort", { ...waiting, packId: escortPackId(pack) }),
    ship("idle", { packId: pack }),
    ship("other", { ...waiting, packId: "other" }),
    ship("lone", waiting),
    ship("leader", waiting),
    ship("guard", { engaged: true, escortOf: "leader", inCombat: true }),
  ];
  shareCombat(ships);
  expect(Object.fromEntries(ships.map(({ enemy, id }) => [id, enemy!.inCombat]))).toEqual({
    a: true,
    escort: true,
    guard: true,
    idle: undefined,
    leader: true,
    lone: false,
    mate: true,
    other: false,
  });
});
