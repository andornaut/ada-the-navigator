import { expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { fightingRange } from "../data/enemyCatalog.ts";
import { ENEMY_SIGHT_LOSS } from "../data/enemyNavigation.ts";
import { createEnemy } from "./ai/index.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import {
  disengageHull,
  rebaseHullRecovery,
  recoverHull,
  stepHullRecovery,
} from "./enemyHullRecovery.ts";
import { createUnpopulatedFlight, ensureDestination, teleport } from "./flight/index.ts";
import type { SpaceObject } from "./types.ts";

function fixture(archetype: "capital" | "fighter" | "frigate", id = "fixture") {
  const flight = createUnpopulatedFlight(CONTENT, 1, 12);
  const identity = { archetype, id, packId: null, phase: 0 };
  const definition = enemyEquipmentDefinition(1, identity);
  const enemy = createEnemy(definition, identity, flight.player);
  enemy.hp = definition.hp / 2;
  const object: SpaceObject = {
    ...flight.player,
    enemy,
    hp: enemy.hp,
    id,
    kind: "enemy",
    radius: 20,
  };
  const range = fightingRange(definition);
  const near = { x: object.x + range - 1, y: object.y };
  const far = { x: object.x + range + 1, y: object.y };
  const step = (time: number, outside: boolean, hidden = false) => {
    flight.time = time;
    flight.player = outside ? far : near;
    stepHullRecovery(CONTENT, flight, !hidden, object);
  };
  return { definition, enemy, flight, object, step };
}

it("requires both grace expiry and range, then heals at Ada's rate and restarts on re-entry", () => {
  const { definition, enemy, object, step } = fixture("frigate");
  const { graceSeconds } = ENEMY_SIGHT_LOSS;
  const { shieldRechargeDelay: delay } = CONTENT.tuning;
  step(1, false);
  step(1.1, true);
  step(1 + graceSeconds + delay, true);
  expect(object.hp).toBe(definition.hp / 2);
  step(2 + graceSeconds + delay, true);
  expect(object.hp).toBeCloseTo(definition.hp * 0.55);
  expect(enemy.hp).toBe(object.hp);

  step(20, false);
  step(40, false, true);
  const damaged = object.hp;
  step(41, true);
  step(41 + delay, true);
  expect(object.hp).toBe(damaged);
  step(61 + delay, true);
  expect(object.hp).toBe(definition.hp);
  expect(enemy.hullRecovery).toBeUndefined();
});

it("starts the delay at once when Ada travels away, without waiting out the sight-loss grace", () => {
  const { enemy, flight, object, step } = fixture("frigate");
  step(1, false);
  expect(enemy.hullGraceUntil).toBe(1 + ENEMY_SIGHT_LOSS.graceSeconds);
  flight.objects.push(object);
  const growers = ensureDestination(CONTENT, "growers", flight);
  expect(teleport(CONTENT, growers.id, flight)).toBe(true);
  expect(enemy.hullGraceUntil).toBeUndefined();
  expect(enemy.hullRecovery?.readyAt).toBe(flight.time + CONTENT.tuning.shieldRechargeDelay);
});

it("credits paged time and rebases a named boss's remaining delay on a fresh flight", () => {
  const { definition, flight, object, step } = fixture("capital", SUNFLOWER_CAPITAL_BOSS.id);
  step(10, false);
  disengageHull(CONTENT, flight, object, true);
  flight.time = 15;
  rebaseHullRecovery(CONTENT, flight, object);
  const resumed = structuredClone(object);
  flight.time = 10;
  recoverHull(CONTENT, flight, resumed);
  expect(resumed.hp).toBe(definition.hp / 2);
  flight.time = 11;
  recoverHull(CONTENT, flight, resumed);
  expect(resumed.hp).toBeCloseTo(definition.hp * 0.55);
  expect(resumed.enemy!.hp).toBe(resumed.hp);
});

it.each(["fighter", "defeated", "surrendered", "salvaged"] as const)(
  "leaves the %s hull ineligible",
  (kind) => {
    const { enemy, object, step } = fixture(kind === "fighter" ? "fighter" : "frigate");
    if (kind === "defeated") {
      object.hp = enemy.hp = 0;
    } else if (kind !== "fighter") {
      enemy[kind] = true;
    }
    const hp = object.hp;
    step(10, true);
    step(50, true);
    expect(enemy.hullRecovery).toBeUndefined();
    expect(object.hp).toBe(hp);
  },
);
