import { expect, it } from "vitest";

import { enemyCatalog } from "../data/enemyCatalog.ts";
import { createEnemy, type EnemyContext, stepEnemy } from "./ai/index.ts";

const definition = enemyCatalog.swarm;
function fixture() {
  const state = createEnemy(
    definition,
    { archetype: "swarm", id: "active", packId: "pack", phase: 0 },
    { x: 0, y: 0 },
  );
  const context: EnemyContext = {
    adaWidth: 20,
    aim: 1,
    dt: 1 / 60,
    initialPackSizes: { pack: 4 },
    peers: [state],
    player: { x: 300, y: 0 },
    playerTrend: { x: 0, y: 0 },
    playerVelocity: { x: 0, y: 0 },
    routePosition: 1,
    targetable: true,
    view: { bottom: 180, left: 360, right: 360, top: 180 },
    visibility: "visible",
  };
  return { context, state };
}

it("counts loaded disabled survivors without adding them to active steering peers", () => {
  const { context, state } = fixture();
  const full = stepEnemy(definition, { ...context, loadedPackMembers: { pack: 4 } }, state);
  const retained = stepEnemy(
    definition,
    { ...context, dormantPackMembers: { pack: 3 }, loadedPackMembers: { pack: 1 } },
    state,
  );
  expect(full).toEqual(retained);
  expect(full.state.fleeing).toBe(false);
  // ada-0394 D1: a forward gun fires only within 20 degrees of the facing, so the craft, spawned
  // nose up with Ada abeam, turns toward her before it fires.
  expect(full.fire).toEqual([]);
  expect(full.state.facing.x).toBeGreaterThan(state.facing.x);
  const aimed = { ...state, facing: { x: 1, y: 0 } };
  expect(
    stepEnemy(definition, { ...context, loadedPackMembers: { pack: 4 } }, aimed).fire,
  ).toHaveLength(1);
  const losses = stepEnemy(definition, { ...context, loadedPackMembers: { pack: 2 } }, aimed);
  expect(losses.state.fleeing).toBe(true);
  expect(losses.fire).toEqual([]);
});

it("uses peers only when loaded survivor counts are absent", () => {
  const { context, state } = fixture();
  const peers = [state, ...[1, 2, 3].map((i) => ({ ...state, id: `survivor-${i}` }))];
  const legacy = stepEnemy(definition, { ...context, peers }, state);
  expect(legacy.state.fleeing).toBe(false);
  const explicit = stepEnemy(
    definition,
    { ...context, loadedPackMembers: { pack: 4 }, peers },
    state,
  );
  expect(explicit).toEqual(legacy);
  const missing = stepEnemy(definition, { ...context, loadedPackMembers: {}, peers }, state);
  expect(missing.state.fleeing).toBe(true);
  const zero = stepEnemy(definition, { ...context, loadedPackMembers: { pack: 0 }, peers }, state);
  expect(zero).toEqual(missing);
});
