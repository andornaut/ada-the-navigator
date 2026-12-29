import { expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ENEMY_RECOVERY_DELAY } from "../data/enemyNavigation.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { createEnemy } from "./ai/index.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import { capHull, rebaseHullRecovery, recoverHull } from "./enemyHullRecovery.ts";
import { hit } from "./flight/hitResolution.ts";
import { createUnpopulatedFlight, stepFlight, syncFlightRegion } from "./flight/index.ts";
import type { SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function fixture(
  archetype: "capital" | "fighter" | "frigate",
  id = "fixture",
  galaxy: GalaxyNumber = 1,
) {
  const flight = createUnpopulatedFlight(CONTENT, galaxy, 12);
  const identity = { archetype, id, packId: null, phase: 0 };
  const definition = enemyEquipmentDefinition(galaxy, identity);
  const object: SpaceObject = {
    ...flight.player,
    enemy: createEnemy(definition, identity, flight.player),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: 20,
  };
  const damage = (share: number, source: "attack" | "collision" = "attack") =>
    hit(CONTENT, definition.hp * share, null, object, flight, [], source);
  const recoverAt = (time: number) => {
    flight.time = time;
    recoverHull(CONTENT, flight, object);
    expect(object.enemy!.hp).toBe(object.hp);
    return object.hp / definition.hp;
  };
  return { damage, definition, flight, object, recoverAt };
}

it.each([
  ["a small ship", "fighter", "fixture", 1],
  ["the finale flagship", "capital", PHANTOM_FLAGSHIP, 6],
] as const)("heals %s beside Ada 30 seconds after its last damage", (_, archetype, id, galaxy) => {
  const { damage, object, recoverAt } = fixture(archetype, id, galaxy);
  damage(0.25);
  expect(recoverAt(20)).toBeCloseTo(0.75);
  damage(0.25, "collision");
  expect(recoverAt(20 + ENEMY_RECOVERY_DELAY)).toBeCloseTo(0.5);
  expect(recoverAt(21 + ENEMY_RECOVERY_DELAY)).toBeCloseTo(0.55);
  expect(recoverAt(23 + ENEMY_RECOVERY_DELAY)).toBeCloseTo(0.65);

  object.enemy!.surrendered = true;
  expect(recoverAt(24 + ENEMY_RECOVERY_DELAY)).toBeCloseTo(0.65);
  delete object.enemy!.surrendered;
  expect(recoverAt(100)).toBe(1);
});

it("heals a stored ship for the time it was away", () => {
  const { damage, definition, flight, object } = fixture("frigate");
  damage(0.5);
  // Clear of Ada's ship, whose contact would damage it.
  object.x = object.enemy!.home.x += 300;
  object.enemy!.position.x += 300;
  flight.objects.push(object);
  const home = { ...flight.player };
  flight.player = { x: home.x + 12000, y: home.y };
  syncFlightRegion(CONTENT, flight);
  expect(flight.world.notables[object.id]).toBe(object);
  flight.time = ENEMY_RECOVERY_DELAY + 2;
  flight.player = home;
  stepFlight(CONTENT, 0.001, idle, flight);
  expect(flight.objects).toContain(object);
  expect(object.hp / definition.hp).toBeCloseTo(0.6, 3);
});

it("keeps the elapsed time of a carried boss on the next flight's clock", () => {
  const { damage, flight, object, recoverAt } = fixture("capital", SUNFLOWER_CAPITAL_BOSS.id);
  flight.time = 50;
  damage(0.5);
  flight.time = 60;
  rebaseHullRecovery(CONTENT, flight, object);
  expect(recoverAt(ENEMY_RECOVERY_DELAY - 10)).toBeCloseTo(0.5);
  expect(recoverAt(ENEMY_RECOVERY_DELAY - 9)).toBeCloseTo(0.55);
});

it("counts a damaged ship without a time as hit when it is loaded", () => {
  const { damage, object, recoverAt } = fixture("frigate");
  damage(0.5);
  delete object.enemy!.hullRecoversAt;
  expect(recoverAt(100)).toBeCloseTo(0.5);
  expect(recoverAt(101 + ENEMY_RECOVERY_DELAY)).toBeCloseTo(0.55);
});

it.each(["defeated", "disabled", "surrendered", "salvaged"] as const)(
  "leaves the %s hull as it is",
  (state) => {
    const { damage, object, recoverAt } = fixture("frigate");
    damage(state === "defeated" ? 1 : 0.5);
    if (state !== "defeated") {
      object.enemy![state] = true;
    }
    const share = recoverAt(0);
    expect(recoverAt(100)).toBe(share);
  },
);

it("lowers a saved hull that holds more than the ship's hull has now", () => {
  const { object } = fixture("capital", PHANTOM_FLAGSHIP, 6);
  object.hp = object.enemy!.hp = 280;
  capHull(6, object);
  expect([object.hp, object.enemy!.hp]).toEqual([250, 250]);
});
