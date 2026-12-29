import { expect, it } from "vitest";

import { enemyDefinition } from "../data/enemyCatalog.ts";
import { muzzleArtForDefinition } from "../data/enemyMuzzles.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/index.ts";
import { fixedMuzzleOffset, interceptorMuzzleOffset } from "./muzzles.ts";

const ada = { x: 0, y: 0 };
const definition = enemyDefinition(1, "retaliator", "second:retaliator");

function engaged(): EnemyState {
  const state = createEnemy(
    definition,
    { archetype: "retaliator", id: "second:retaliator", packId: null, phase: 0 },
    { x: -200, y: 0 },
  );
  return { ...state, aim: { x: 1, y: 0 }, engaged: true, facing: { x: 1, y: 0 } };
}

const context = (state: EnemyState): EnemyContext => ({
  adaWidth: 20,
  aim: 0,
  dt: 1 / 60,
  initialPackSizes: {},
  peers: [state],
  player: ada,
  playerTrend: { x: 0, y: 0 },
  playerVelocity: { x: 0, y: 0 },
  routePosition: 1,
  targetable: true,
  view: { bottom: 180, left: 360, right: 360, top: 180 },
  visibility: "visible",
});

function fly(seconds: number, state: EnemyState) {
  const fire: ReturnType<typeof stepEnemy>["fire"] = [];
  let current = state;
  for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
    const intent = stepEnemy(definition, context(current), current);
    fire.push(...intent.fire);
    current = intent.state;
  }
  return { fire, state: current };
}

it("fires the retaliator's Multi-Laser and Rapid Missile from one port on separate clocks", () => {
  const { fire, state } = fly(6, engaged());
  const missiles = fire.filter((shot) => shot.weapon === "rapidMissile");
  const lasers = fire.filter((shot) => shot.weapon === "multiLaser");
  expect(missiles.length).toBeGreaterThan(0);
  expect(lasers.length).toBeGreaterThan(0);
  for (const shot of [...missiles, ...lasers]) {
    expect(shot.hardpointId).toBeNull();
  }
  // Each volley's Multi-Laser fan is the level's fan, and the clocks run at their own intervals.
  expect(lasers.length % definition.secondFire!.angles.length).toBe(0);
  expect(definition.secondFire!.interval).not.toBe(definition.fire.interval);
  expect(state.secondCooldown).toBeGreaterThanOrEqual(0);
});

it("fires the Multi-Laser from Art's prow port and the Rapid Missile from the launcher", () => {
  // Both weapons are due in this step.
  const state = { ...engaged(), primaryCooldown: 0.001 };
  const step = stepEnemy(definition, context(state), state);
  const lasers = step.fire.filter((shot) => shot.weapon === "multiLaser");
  expect(lasers).toHaveLength(definition.secondFire!.angles.length);
  expect(definition.secondPort).toBe("prow");
  const port = fixedMuzzleOffset(
    muzzleArtForDefinition(definition),
    definition.secondPort!,
    state.facing,
  )!;
  for (const shot of lasers) {
    expect(shot.origin.x).toBeCloseTo(state.position.x + port.x, 9);
    expect(shot.origin.y).toBeCloseTo(state.position.y + port.y, 9);
  }
  const missile = step.fire.find((shot) => shot.weapon === "rapidMissile")!;
  expect(missile.origin).not.toEqual(lasers[0]!.origin);
});

it.each(["interceptor", "retaliator"] as const)(
  "opens fire with one of the %s's two ready weapons, then the other",
  (archetype) => {
    const craft = enemyDefinition(6, archetype, `opening:${archetype}`);
    let state: EnemyState = {
      ...createEnemy(
        craft,
        { archetype, id: `opening:${archetype}`, packId: null, phase: 0 },
        { x: -150, y: 0 },
      ),
      engaged: true,
    };
    const first = new Map<string, number>();
    for (let frame = 0; frame < 120; frame++) {
      state = { ...state, facing: { x: 1, y: 0 }, position: { x: -150, y: 0 } };
      const { fire, state: next } = stepEnemy(craft, context(state), state);
      for (const { weapon } of fire) {
        first.set(weapon, first.get(weapon) ?? frame / 60);
      }
      state = next;
    }
    expect(first.get(craft.fire.weapon)).toBe(0);
    const apart = Math.min(craft.fire.interval, craft.secondFire!.interval) / 2;
    expect(Math.abs(first.get(craft.secondFire!.weapon)! - apart)).toBeLessThanOrEqual(1 / 60);
  },
);

it("pauses both of the retaliator's clocks while a gun waits or Ada is out of reach", () => {
  const { state } = fly(1.3, engaged());
  const reach = Math.max(definition.fire.reach!, definition.secondFire!.reach!);
  const beyond = { ...state, position: { x: -reach - 50, y: 0 } };
  // Its nose off her, the due Multi-Laser waits, and the Rapid Missile's clock with it.
  const due = { ...state, facing: { x: -1, y: 0 }, secondCooldown: 0 };
  for (const held of [beyond, due]) {
    const paused = stepEnemy(definition, { ...context(held), dt: 0.001 }, held);
    expect(paused.fire).toEqual([]);
    expect(paused.state.primaryCooldown).toBe(held.primaryCooldown);
    expect(paused.state.secondCooldown).toBe(held.secondCooldown);
  }
  // A save from before the shared rule holds running clocks without phases.
  const saved = { ...engaged(), primaryCooldown: 0.4, secondCooldown: 0.2 };
  const resumed = stepEnemy(definition, context(saved), saved).state;
  expect(resumed.primaryCooldown).toBeCloseTo(0.4 - 1 / 60, 9);
  expect(resumed.secondCooldown).toBeCloseTo(0.2 - 1 / 60, 9);
});

it("resumes the second clock exactly across a JSON round trip", () => {
  const middle = fly(1.3, engaged()).state;
  const resumed = fly(1, JSON.parse(JSON.stringify(middle)) as EnemyState);
  expect(resumed).toEqual(fly(1, middle));
});

/** An interceptor strafing a still Ada for 30 seconds, with each shot's time and miss distance. */
function strafe() {
  const craft = enemyDefinition(6, "interceptor", "second:interceptor");
  let state: EnemyState = {
    ...createEnemy(
      craft,
      { archetype: "interceptor", id: "second:interceptor", packId: null, phase: 0 },
      { x: -280, y: 60 },
    ),
    engaged: true,
    facing: { x: 1, y: 0 },
  };
  const shots: { miss: number; seconds: number; weapon: string }[] = [];
  const looping: number[] = [];
  for (let frame = 0; frame < 30 * 60; frame++) {
    const { fire, state: next } = stepEnemy(craft, { ...context(state), aim: 0.75 }, state);
    for (const shot of fire) {
      // A Laser bolt takes the ship's velocity; a Phaser's line does not.
      const own = shot.weapon === "laser" ? next.velocity : { x: 0, y: 0 };
      const path = { x: shot.aim.x * shot.speed + own.x, y: shot.aim.y * shot.speed + own.y };
      const line = shot.weapon === "laser" ? path : shot.aim;
      shots.push({
        miss:
          Math.abs(shot.origin.x * line.y - shot.origin.y * line.x) / Math.hypot(line.x, line.y),
        seconds: frame / 60,
        weapon: shot.weapon,
      });
    }
    if (next.tactic.phase === "loop") {
      looping.push(frame / 60);
    }
    state = {
      ...next,
      position: {
        x: state.position.x + next.velocity.x / 60,
        y: state.position.y + next.velocity.y / 60,
      },
    };
  }
  return { craft, looping, shots };
}

it("fires the interceptor's Laser through its Phaser's aim line and beam, never while it loops", () => {
  const { craft, looping, shots } = strafe();
  const lasers = shots.filter(({ weapon }) => weapon === "laser");
  const phasers = shots.filter(({ weapon }) => weapon === "phaser");
  expect(phasers.length).toBeGreaterThan(3);
  // While it fights on: a loop pauses its clocks.
  const steady = phasers.filter(
    ({ seconds }) =>
      !looping.some((at) => at > seconds && at <= seconds + craft.fire.interval + 1 / 60),
  );
  expect(steady.length).toBeGreaterThan(0);
  const during = steady.filter((phaser) =>
    lasers.some(
      ({ seconds }) =>
        seconds > phaser.seconds && seconds <= phaser.seconds + craft.fire.interval + 1 / 60,
    ),
  );
  expect(during.length).toBeGreaterThan(steady.length / 2);
  expect(looping.length).toBeGreaterThan(0);
  expect(shots.filter(({ seconds }) => looping.includes(seconds))).toEqual([]);
});

it("fires the interceptor's Laser and Phaser each from its own port", () => {
  const craft = enemyDefinition(6, "interceptor", "ports:interceptor");
  const state: EnemyState = {
    ...createEnemy(
      craft,
      { archetype: "interceptor", id: "ports:interceptor", packId: null, phase: 0 },
      { x: -200, y: 0 },
    ),
    engaged: true,
    facing: { x: 1, y: 0 },
    // Both weapons are due in this step.
    primaryCooldown: 0.001,
  };
  const { fire } = stepEnemy(craft, context(state), state);
  expect(fire.map(({ weapon }) => weapon).sort()).toEqual(["laser", "phaser"]);
  for (const { origin, weapon } of fire) {
    const port = interceptorMuzzleOffset(weapon as "laser" | "phaser", state.facing);
    expect(origin).toEqual({ x: state.position.x + port.x, y: state.position.y + port.y });
  }
  expect(fire[0]!.origin).not.toEqual(fire[1]!.origin);
});

it("lands the interceptor's shots on a still Ada as it strafes past her", () => {
  const { shots } = strafe();
  const share = (weapon: string, within: number) => {
    const fired = shots.filter((shot) => shot.weapon === weapon);
    return fired.filter(({ miss }) => miss < within).length / fired.length;
  };
  expect(share("laser", 14)).toBeGreaterThan(0.35);
  expect(share("phaser", 21)).toBe(1);
  expect(share("phaser", 14)).toBeGreaterThan(0.5);
});

it("gives no second clock to a ship without a second weapon", () => {
  const fighter = enemyDefinition(1, "fighter", "second:fighter");
  const state = createEnemy(
    fighter,
    { archetype: "fighter", id: "second:fighter", packId: null, phase: 0 },
    { x: -200, y: 0 },
  );
  const step = stepEnemy(fighter, context(state), { ...state, engaged: true });
  expect(Object.hasOwn(step.state, "secondCooldown")).toBe(false);
});
