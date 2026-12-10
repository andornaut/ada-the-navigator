import { expect, it } from "vitest";

import { enemyDefinition } from "../data/enemyCatalog.ts";
import { muzzleArtForDefinition } from "../data/enemyMuzzles.ts";
import { createEnemy, type EnemyContext, type EnemyState, stepEnemy } from "./ai/index.ts";
import { fixedMuzzleOffset } from "./muzzles.ts";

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
  const state = engaged();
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

it("resumes the second clock exactly across a JSON round trip", () => {
  const middle = fly(1.3, engaged()).state;
  const resumed = fly(1, JSON.parse(JSON.stringify(middle)) as EnemyState);
  expect(resumed).toEqual(fly(1, middle));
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
