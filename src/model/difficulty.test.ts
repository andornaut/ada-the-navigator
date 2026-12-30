import { describe, expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { DIFFICULTIES, type Difficulty, DIFFICULTY_TUNING } from "../data/difficulty.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { atDifficulty, fullHull } from "./difficulty.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import { hit } from "./flight/hitResolution.ts";
import { createUnpopulatedFlight } from "./flight/index.ts";
import { bumpAda } from "./flight/shipContact.ts";
import { GameModel } from "./game/gameModel.ts";
import type { FlightEvent, SpaceObject } from "./types.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const HINT = "hint:difficulty";

/** An engaged ship at a place of its own, by id. */
function ship(id: string, archetype: "capital" | "fighter" | "swarm", at = { x: 300, y: 0 }) {
  const enemy = createEnemy(
    enemyCatalog[archetype],
    { archetype, id, packId: null, phase: 0 },
    { ...at },
  );
  enemy.engaged = true;
  return { ...at, enemy, hp: enemy.hp, id, kind: "enemy", radius: 40 } as SpaceObject;
}

/** Hits of `amount` a ship takes before it falls. */
function hitsToFall(difficulty: Difficulty, archetype: "capital" | "swarm", amount: number) {
  const flight = createUnpopulatedFlight(CONTENT, 1, 976);
  const { hp } = enemyEquipmentDefinition(1, ship("target", archetype).enemy!);
  const object = ship("target", archetype);
  object.hp = object.enemy!.hp = hp;
  flight.objects = [object];
  let hits = 0;
  while (object.enemy!.hp > 0 && hits < 5000) {
    hit(atDifficulty(difficulty, CONTENT), amount, null, object, flight, []);
    hits++;
  }
  return { hits, hull: fullHull(atDifficulty(difficulty, CONTENT), hp) };
}

/** Ada flying in `galaxy` at a difficulty, with nothing near her. */
function flying(galaxy: GalaxyNumber = 1, difficulty: Difficulty = "normal", from?: GameModel) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, from?.save());
  model.setDifficulty(difficulty);
  model.state.prologueSeen = true;
  model.state.unlocked = [1, galaxy];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  flight.objects = [];
  flight.shots = [];
  endArrivalGrace(flight);
  return model;
}

/** A shot that hits Ada for `damage` this step. */
function shoot(model: GameModel, damage: number): void {
  const flight = model.state.flight!;
  flight.shots.push({
    damage,
    enemy: true,
    hitIds: [],
    id: `shot:${damage}`,
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
    ...flight.player,
  });
  model.step(0.01, idle);
}

/** Ada's shield fails with the galaxy's boss in the fight. */
function loseTo(model: GameModel): void {
  const flight = model.state.flight!;
  if (flight.galaxy === 6) {
    flight.phantom!.phase = "waves";
  } else {
    const { x, y } = flight.player;
    flight.objects = [ship(SUNFLOWER_CAPITAL_BOSS.id, "capital", { x: x + 300, y })];
  }
  shoot(model, 1000);
  expect(model.state.flight).toBeNull();
}

describe("the shares", () => {
  it("rounds a full hull to the nearest whole number, at least 1", () => {
    const at = (difficulty: Difficulty) => atDifficulty(difficulty, CONTENT);
    expect([1, 2, 6, 7, 160].map((hp) => fullHull(at("normal"), hp))).toEqual([1, 2, 5, 5, 120]);
    expect([1, 2, 6, 7, 160].map((hp) => fullHull(at("easy"), hp))).toEqual([1, 1, 3, 4, 80]);
    expect([1, 7, 160].map((hp) => fullHull(at("hard"), hp))).toEqual([1, 7, 160]);
  });

  it.each(["capital", "swarm"] as const)("fells a %s in its full hull's worth of hits", (type) => {
    for (const difficulty of DIFFICULTIES) {
      const whole = hitsToFall(difficulty, type, 1);
      expect(whole.hits, difficulty).toBe(whole.hull);
      expect(hitsToFall(difficulty, type, 0.1).hits, difficulty).toBe(whole.hull * 10);
    }
  });

  it.each(DIFFICULTIES)(
    "takes %s's share of a shot and of a scenery bump off the shield",
    (difficulty) => {
      const share = DIFFICULTY_TUNING[difficulty].adaDamageShare;
      const model = flying(1, difficulty);
      const full = model.shieldMax;
      shoot(model, 3);
      expect(model.state.flight!.shield).toBeCloseTo(full - 3 * share, 9);
      const flight = createUnpopulatedFlight(CONTENT, 1, 976);
      endArrivalGrace(flight);
      flight.time = 10;
      const before = flight.shield;
      const events: FlightEvent[] = [];
      bumpAda(atDifficulty(difficulty, CONTENT), flight, events, {
        hp: Infinity,
        id: "rock",
        kind: "rock",
        radius: 40,
        ...flight.player,
      });
      expect(flight.shield).toBeCloseTo(before - CONTENT.tuning.hazardDamage * share, 9);
    },
  );
});

describe("a change during a fight", () => {
  it("keeps a damaged hull's share, which a save holds at any difficulty", () => {
    const model = flying(1, "hard");
    const flight = model.state.flight!;
    const target = ship("target", "capital", { x: flight.player.x + 300, y: flight.player.y });
    flight.objects = [target];
    const full = target.enemy!.hp;
    hit(CONTENT, full - 1, null, target, flight, []);
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      model.setDifficulty(difficulty);
      expect(target.enemy!.hp).toBe(1);
    }
    // An old save's hulls read the same, and the last share falls to one hit on Easy.
    const loaded = relaunch(CONTENT, model.save());
    loaded.setDifficulty("easy");
    const kept = loaded.state.flight!.objects.find(({ id }) => id === "target")!;
    expect(kept.enemy!.hp).toBe(1);
    hit(atDifficulty("easy", CONTENT), 1, null, kept, loaded.state.flight!, []);
    expect(kept.enemy!.hp).toBe(0);
  });

  it("counts a running recharge delay from the last damage by the new value", () => {
    const model = flying(1, "hard");
    const flight = model.state.flight!;
    flight.shield = 1;
    flight.sinceDamage = 7;
    model.step(0.1, idle);
    expect(flight.shield).toBe(1);
    model.setDifficulty("normal");
    model.step(0.1, idle);
    expect(flight.shield).toBe(1);
    model.setDifficulty("easy");
    model.step(0.1, idle);
    expect(flight.shield).toBeGreaterThan(1);
  });
});

describe("Astra's hint", () => {
  /** Whether Astra's hint plays within two quiet minutes. */
  function hears(model: GameModel): boolean {
    for (let second = 0; second < 120; second++) {
      const flight = model.state.flight!;
      flight.objects = [];
      flight.shots = [];
      flight.dangerFor = 0;
      model.step(1, idle);
      model.dismissNotice();
      if (model.conversation?.key.startsWith(HINT)) {
        return true;
      }
      if (model.conversation) {
        closeConversation(model);
      }
    }
    return false;
  }

  it("plays once, on the flight after a second loss to the same boss", () => {
    const first = flying();
    loseTo(first);
    const second = flying(1, "normal", first);
    expect(hears(second)).toBe(false);
    loseTo(second);
    const third = flying(1, "normal", second);
    expect(hears(third)).toBe(true);
    closeConversation(third);
    expect(hears(flying(1, "normal", third))).toBe(false);
  });

  it("stays quiet on Easy, after a loss without the boss and once the boss is beaten", () => {
    const lost = flying();
    lost.state.progress[1].bossLosses = 2;
    expect(hears(flying(1, "easy", lost))).toBe(false);

    const unfought = flying();
    shoot(unfought, 1000);
    expect(unfought.state.progress[1].bossLosses).toBeUndefined();

    const beaten = flying(1, "normal", lost);
    const flight = beaten.state.flight!;
    const { x, y } = flight.player;
    const boss = ship(SUNFLOWER_CAPITAL_BOSS.id, "capital", { x: x + 40, y });
    boss.enemy!.hp = boss.hp = 1;
    flight.objects = [boss];
    flight.shots.push({
      damage: 50,
      enemy: false,
      hitIds: [],
      id: "winner",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
      x: x + 40,
      y,
    });
    beaten.step(0.01, idle);
    expect(beaten.state.progress[1].bossLosses).toBeUndefined();
  });

  it("counts Phantom's waves and flagship as one boss, and keeps the count in the save", () => {
    const model = flying(6);
    loseTo(model);
    const again = flying(6, "normal", model);
    loseTo(again);
    const save = again.save();
    expect(restoreSave(save)!.progress[6].bossLosses).toBe(2);
  });
});
