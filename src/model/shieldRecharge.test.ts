import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { stepFlight } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { canRechargeShield, rechargeShield, shieldRechargeNeedsOre } from "./shieldRecharge.ts";
import type { FlightState } from "./types.ts";
import { noLevels, shipTuning } from "./upgrades.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function fixture(level = 1, cargo = 100, fraction = 0.5) {
  const ship = shipTuning(ECONOMY, CONTENT, { ...noLevels(), shield: level });
  const state: Parameters<typeof rechargeShield>[2] = {
    cargo,
    shield: ship.shieldMax * fraction,
    sinceDamage: 15,
  };
  const advance = (seconds: number) => {
    state.sinceDamage += seconds;
    return rechargeShield(ship, seconds, state);
  };
  return { advance, ship, state };
}
function calm(flight: FlightState): void {
  flight.objects = [];
  flight.shots = [];
  flight.dangerFor = 0;
}
function launched() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  calm(model.state.flight!);
  endArrivalGrace(model.state.flight!);
  return model;
}

describe("ore-funded shield recharge", () => {
  it.each([1, 3])("funds a 20-second recharge with 50 whole ore at shield level %i", (level) => {
    const { advance, ship, state } = fixture(level, 50, Number.EPSILON);
    expect(advance(1)).toBe(3);
    expect(state.shield).toBeCloseTo(ship.shieldMax * 0.05, 12);
    expect(advance(19)).toBe(47);
    expect(state.shield).toBe(ship.shieldMax);
    expect(state.cargo).toBe(0);
    expect(state.shieldOreSpent).toBe(50);
    expect(state.shieldRechargeCredit).toBeCloseTo(0, 10);
    expect(advance(100)).toBe(0);
  });

  it.each([1, 3])(
    "uses partial ore loads proportionally at level %i without an instant heal",
    (level) => {
      const { advance, ship, state } = fixture(level, 3);
      const before = state.shield;
      expect(advance(0.001)).toBe(1);
      expect(state.shield - before).toBeCloseTo(ship.shieldRechargeRate * 0.001, 12);
      expect(state.shieldRechargeCredit).toBeGreaterThan(0);
      advance(20);
      expect(state.shield).toBeCloseTo(before + ship.shieldMax * 0.06, 10);
      expect(state.cargo).toBe(0);
      expect(state.shieldOreSpent).toBe(3);
      expect(canRechargeShield(ship, state)).toBe(false);
    },
  );

  it.each([1, 3])(
    "preserves funding and fractional HP across frame partitions at level %i",
    (level) => {
      const single = fixture(level);
      const partitioned = fixture(level);
      single.state.sinceDamage = partitioned.state.sinceDamage = 19.75;
      single.advance(7.75);
      for (let frame = 0; frame < 775; frame++) {
        partitioned.advance(0.01);
      }
      expect(partitioned.state.shield).toBeCloseTo(single.state.shield, 9);
      expect(partitioned.state.cargo).toBe(single.state.cargo);
      expect(partitioned.state.shieldOreSpent).toBe(single.state.shieldOreSpent);
      expect(partitioned.state.shieldRechargeCredit).toBeCloseTo(
        single.state.shieldRechargeCredit!,
        9,
      );
    },
  );

  it("waits the full 15 seconds after a hit before using ore or paid credit", () => {
    const { advance, state } = fixture();
    state.sinceDamage = 0;
    advance(14);
    advance(1);
    expect(state.shield).toBe(5);
    expect(state.cargo).toBe(100);
    expect(state.shieldRechargeCredit).toBeUndefined();
    advance(0.03);
    const credit = state.shieldRechargeCredit;
    state.shield--;
    state.sinceDamage = 0;
    const hp = state.shield;
    advance(15);
    expect(state.shield).toBe(hp);
    expect(state.shieldRechargeCredit).toBe(credit);
    expect(state.cargo).toBe(99);
    advance(0.03);
    expect(state.cargo).toBe(99);
    expect(state.shieldRechargeCredit).toBeLessThan(credit!);
  });

  it.each([1, 3])("recharges freely only to 20 percent with no ore at level %i", (level) => {
    const { advance, ship, state } = fixture(level, 0, 0.025);
    advance(100);
    expect(state.shield).toBeCloseTo(ship.shieldMax * 0.2, 12);
    expect(state.shieldOreSpent).toBeUndefined();
    expect(state.shieldRechargeCredit).toBeUndefined();
    state.shield = ship.shieldMax * 0.35;
    advance(100);
    expect(state.shield).toBe(ship.shieldMax * 0.35);
    expect(canRechargeShield(ship, state)).toBe(false);
  });

  it("spends available ore below the free floor, then recharges to the floor for free", () => {
    const { advance, ship, state } = fixture(1, 2, 0.01);
    advance(100);
    expect(state.cargo).toBe(0);
    expect(state.shieldOreSpent).toBe(2);
    expect(state.shield).toBe(ship.shieldMax * 0.2);
  });

  it("keeps partly used credit across an actual hit, save and resume without rebilling", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 5;
    flight.cargo = 3;
    flight.sinceDamage = 15;
    expect(stepFlight(CONTENT, 0.03, idle, flight)).toContainEqual({
      amount: 1,
      total: 1,
      type: "shieldOreSpent",
    });
    const credit = flight.shieldRechargeCredit!;
    const hp = flight.shield;
    flight.shots = [
      {
        ...flight.player,
        damage: 1,
        enemy: true,
        hitIds: [],
        id: "hit",
        life: 1,
        piercing: false,
        velocity: { x: 0, y: 0 },
      },
    ];
    stepFlight(CONTENT, 0.01, idle, flight);
    expect(flight.shield).toBe(hp - 1);
    expect(flight.sinceDamage).toBe(0);
    expect(flight.shieldRechargeCredit).toBe(credit);
    const saved = model.save();
    expect(restoreSave(saved)!.flight!.shieldRechargeCredit).toBe(credit);
    const resumed = relaunch(CONTENT, saved);
    const restored = resumed.state.flight!;
    expect(restored.shieldOreSpent).toBe(1);
    stepFlight(CONTENT, 15, idle, restored);
    expect(restored.shield).toBe(hp - 1);
    expect(restored.shieldRechargeCredit).toBe(credit);
    expect(
      stepFlight(CONTENT, 0.03, idle, restored).some(({ type }) => type === "shieldOreSpent"),
    ).toBe(false);
    expect(restored.cargo).toBe(2);
    expect(restored.shieldRechargeCredit).toBeLessThan(credit);
  });

  it("reports actual ore paid cumulatively across steps and saves for ten-ore HUD ticks", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 5;
    flight.cargo = 100;
    flight.sinceDamage = 15;
    const first = stepFlight(CONTENT, 3.59, idle, flight).filter(
      (event) => event.type === "shieldOreSpent",
    );
    expect(first).toEqual([{ amount: 9, total: 9, type: "shieldOreSpent" }]);
    const resumed = relaunch(CONTENT, model.save());
    calm(resumed.state.flight!);
    expect(stepFlight(CONTENT, 0.03, idle, resumed.state.flight!)).toContainEqual({
      amount: 1,
      total: 10,
      type: "shieldOreSpent",
    });
    expect(resumed.state.flight!.shieldOreSpent).toBe(10);
    expect(resumed.state.economy.stardust).toBe(model.state.economy.stardust);
  });

  it("retains credit and paid total between flights and reports recharge availability", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 5;
    flight.cargo = 1;
    flight.sinceDamage = 15;
    stepFlight(CONTENT, 0.03, idle, flight);
    expect(model.shieldRecharging).toBe(true);
    const credit = flight.shieldRechargeCredit;
    model.returnHome();
    model.startGalaxy(1);
    expect(model.state.flight!.shieldRechargeCredit).toBe(credit);
    expect(model.state.flight!.shieldOreSpent).toBe(1);
    expect(model.shieldRecharging).toBe(false);
    model.state.flight!.shield = 5;
    model.state.flight!.shieldRechargeCredit = 0;
    model.state.flight!.cargo = 0;
    expect(model.shieldRecharging).toBe(false);
    model.state.flight!.shield = 0.5;
    expect(model.shieldRecharging).toBe(true);
  });

  it.each([0.01, 0.02])("restores existing paid credit of %s without rescaling", (credit) => {
    const model = launched();
    model.state.flight!.shieldRechargeCredit = credit;
    model.state.flight!.shield = 5;
    model.state.flight!.cargo = 1;
    model.state.flight!.sinceDamage = 15;
    const restored = relaunch(CONTENT, model.save()).state.flight!;
    expect(restored.shieldRechargeCredit).toBe(credit);
    stepFlight(CONTENT, 0.03, idle, restored);
    expect(restored.cargo).toBe(1);
    expect(restored.shieldRechargeCredit).toBeCloseTo(credit - 0.0015, 12);
  });

  it("accepts saves without optional accounting, lowers excess credit and rejects invalid accounting", () => {
    const model = launched();
    const saved = JSON.parse(model.save());
    expect(restoreSave(saved)).not.toBeNull();
    for (const scope of ["flight", "economy"]) {
      for (const [key, value] of [
        ["shieldRechargeCredit", -0.001],
        ["shieldRechargeCredit", "0.001"],
        ["shieldOreSpent", -1],
        ["shieldOreSpent", 0.5],
        ["shieldOreSpent", Number.MAX_SAFE_INTEGER + 1],
        ["cargo", 0.5],
      ]) {
        const broken = structuredClone(saved);
        broken[scope][key as string] = value;
        expect(restoreSave(broken), `${scope}.${key}=${value}`).toBeNull();
      }
      const above = structuredClone(saved);
      above[scope].shieldRechargeCredit = ECONOMY.shieldRecharge.capacityPerOre + 0.001;
      expect(restoreSave(above)?.[scope as "flight" | "economy"]?.shieldRechargeCredit).toBe(
        ECONOMY.shieldRecharge.capacityPerOre,
      );
    }
  });
});

function hit(model: GameModel, damage: number): void {
  const flight = model.state.flight!;
  flight.shots = [
    {
      ...flight.player,
      damage,
      enemy: true,
      hitIds: [],
      id: "shield-recharge-hit",
      life: 1,
      piercing: false,
      velocity: { x: 0, y: 0 },
    },
  ];
  model.step(0.01, idle);
}

describe("shield recharge ore guidance", () => {
  const guidance = "We need ore to recharge the shield. Try breaking an asteroid.";

  function guidanceFlight(): GameModel {
    const model = launched();
    model.state.seenConversations.push("lesson:move", "lesson:aim");
    return model;
  }

  it("detects a blocker after paid credit, the free floor and the active delay", () => {
    const { advance, ship, state } = fixture(3, 0, 0.05);
    expect(shieldRechargeNeedsOre(ship, state)).toBe(false);
    advance(0.2);
    expect(shieldRechargeNeedsOre(ship, state)).toBe(false);
    advance(4);
    expect(state.shield).toBe(ship.shieldMax * ECONOMY.shieldRecharge.freeCapacity);
    expect(shieldRechargeNeedsOre(ship, state)).toBe(true);
    expect(shieldRechargeNeedsOre(ship, { ...state, shieldRechargeCredit: 0.005 })).toBe(false);
    expect(shieldRechargeNeedsOre(ship, { ...state, cargo: 1 })).toBe(false);
    expect(shieldRechargeNeedsOre(ship, { ...state, shield: ship.shieldMax })).toBe(false);
    expect(shieldRechargeNeedsOre(ship, { ...state, shield: 0 })).toBe(false);
    expect(shieldRechargeNeedsOre(ship, { ...state, sinceDamage: ship.shieldRechargeDelay })).toBe(
      false,
    );
    expect(shieldRechargeNeedsOre({ ...ship, shieldRechargeRate: 0 }, state)).toBe(false);
  });

  it("tells Ada once when credit runs out, and re-arms after ore is spent in the same step", () => {
    // The opening lessons, arrival line and Penny's barks at the places round the start already
    // heard, so the guidance meets an empty box.
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.seenConversations.push("lesson:move", "lesson:aim", "arrival:1");
    model.startGalaxy(1);
    const flight = model.state.flight!;
    model.state.seenConversations.push(...flight.objects.map(({ id }) => `penny:1:${id}`));
    calm(flight);
    endArrivalGrace(flight);
    flight.shield = model.shieldMax * 0.5;
    flight.cargo = 0;
    flight.shieldRechargeCredit = 0.01;
    flight.sinceDamage = CONTENT.tuning.difficulty.shieldRechargeDelay;
    model.step(0.05, idle);
    expect(model.conversation?.text).not.toBe(guidance);
    model.step(0.2, idle);
    expect(flight.shieldRechargeCredit).toBe(0);
    expect(model.conversation?.text).toBe(guidance);
    model.dismissConversation();
    model.step(0.1, idle);
    expect(model.conversation?.text).not.toBe(guidance);

    // The guidance plays again once Ada is the repeat distance away and the repeat time has
    // passed, the shield full meanwhile.
    flight.player = { ...flight.player, x: flight.player.x + CONVERSATION_TUNING.repeatDistance };
    // Idle, shielded and with nothing in reach, the wait needs no fine steps.
    for (let waited = 0; waited < CONVERSATION_TUNING.repeatSeconds; waited += 5) {
      calm(flight);
      flight.shield = model.shieldMax;
      model.step(5, idle);
      model.dismissConversation();
    }
    flight.shield = model.shieldMax * 0.5;
    flight.cargo = 1;
    model.step(0.5, idle);
    expect(model.flightEvents).toContainEqual({ amount: 1, total: 1, type: "shieldOreSpent" });
    expect(flight.cargo).toBe(0);
    expect(flight.shieldRechargeCredit).toBe(0);
    expect(model.conversation?.text).toBe(guidance);
    expect(model.state.seenConversations).not.toContain("guidance:shieldOre");
  });

  it.each(["no change", "ore", "hit", "flight ends"] as const)(
    "rechecks a shortage queued behind a refused return when %s",
    (change) => {
      const model = guidanceFlight();
      const flight = model.state.flight!;
      flight.cargo = 0;
      flight.shield = model.shieldMax * 0.5;
      flight.sinceDamage = CONTENT.tuning.difficulty.shieldRechargeDelay;
      flight.dangerFor = 1;
      model.returnHome();
      expect(REFUSAL_LINES.danger).toContain(model.state.notice);
      model.step(0.01, idle);
      expect(model.conversation?.text).not.toBe(guidance);
      if (change === "ore") {
        flight.cargo = 2;
      } else if (change === "hit") {
        hit(model, 1);
        expect(flight.sinceDamage).toBe(0);
      } else if (change === "flight ends") {
        flight.dangerFor = 0;
        model.returnHome();
        expect(model.state.flight).toBeNull();
      }
      model.dismissNotice();
      model.step(0.01, idle);
      if (change === "no change") {
        expect(model.conversation?.text).toBe(guidance);
      } else {
        expect(model.conversation?.text).not.toBe(guidance);
      }
    },
  );
});

describe("Second Wind", () => {
  function finishRecharge(model: GameModel): void {
    const flight = model.state.flight!;
    calm(flight);
    flight.cargo = 60;
    flight.sinceDamage = CONTENT.tuning.difficulty.shieldRechargeDelay;
    model.step(CONTENT.tuning.shieldFillSeconds, idle);
    expect(flight.shield).toBe(model.shieldMax);
  }

  it("survives at exactly 10%, then reaches full by recharge after Continue", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 2;
    hit(model, 1);
    expect(flight.shield).toBe(1);
    expect(flight.secondWindPending).toBe(true);
    expect(model.state.achievements.unlocked).not.toContain("secondWind");
    const saved = model.saveDocument();
    const continued = relaunch(CONTENT, saved);
    expect(continued.state.flight!.secondWindPending).toBe(true);
    finishRecharge(continued);
    expect(
      continued.flightEvents.filter(({ type }) => type === "shieldRecoveredFromCritical"),
    ).toEqual([{ type: "shieldRecoveredFromCritical" }]);
    expect(continued.state.flight!.secondWindPending).toBeUndefined();
    continued.step(0.01, idle);
    expect(continued.flightEvents.some(({ type }) => type === "shieldRecoveredFromCritical")).toBe(
      false,
    );
    expect(continued.state.achievements.unlocked.filter((id) => id === "secondWind")).toHaveLength(
      1,
    );
    expect(relaunch(CONTENT, continued.save()).state.achievements.unlocked).toContain("secondWind");
  });

  it.each([false, true])("requires qualifying damage before recharge, hit=%s", (takesDamage) => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = takesDamage ? 2.01 : 1;
    if (takesDamage) {
      hit(model, 1);
    }
    expect(flight.secondWindPending).toBeUndefined();
    finishRecharge(model);
    expect(model.state.achievements.unlocked).not.toContain("secondWind");
  });

  it.each([false, true])("ends the attempt on leaving the flight, depleted=%s", (depleted) => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 2;
    hit(model, 1);
    expect(flight.secondWindPending).toBe(true);
    if (depleted) {
      hit(model, 1);
      expect(flight.secondWindPending).toBeUndefined();
    } else {
      model.returnHome();
    }
    expect(model.state.flight).toBeNull();
    model.startGalaxy(1);
    expect(model.state.flight?.secondWindPending).toBeUndefined();
    expect(model.state.flight?.shield).toBe(model.shieldMax);
    expect(model.state.achievements.unlocked).not.toContain("secondWind");
  });

  it("does not consume the attempt as a success on a shield equipment change", () => {
    const model = launched();
    const flight = model.state.flight!;
    flight.shield = 2;
    hit(model, 1);
    expect(flight.secondWindPending).toBe(true);
    expect(model.cheat("unlockAllEquipment")).toBe(true);
    expect(model.shieldMax).toBeGreaterThan(10);
    expect(flight.shield).toBeLessThan(model.shieldMax);
    expect(model.state.achievements.unlocked).not.toContain("secondWind");
    expect(flight.secondWindPending).toBe(true);
  });
});
