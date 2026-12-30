import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import {
  ENEMY_AIM,
  type EnemyArchetype,
  enemyCatalog,
  type EnemyDefinition,
  enemyDefinition,
  enemyFire,
  enemyFireInterval,
  fightingRange,
  fireDamageRatio,
  type FireProfile,
  PHANTOM_FLAGSHIP_ID,
  volleyErrorRadians,
} from "../../data/enemyCatalog.ts";
import { ENEMY_SIZE_RATIOS } from "../../data/enemyDimensions.ts";
import { ENEMY_RETALIATION_SECONDS } from "../../data/enemyNavigation.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { SHARED_SHIP_PHYSICS, SHIP_PHYSICS } from "../../data/shipPhysics.ts";
import { WEAPON_CATALOG, WEAPON_REACH } from "../../data/weaponCatalog.ts";
import { fromScreen } from "../../lib/index.ts";
import { allRound } from "../../testing/allRound.ts";
import { fanHeading } from "../playerProjectiles.ts";
import { stepShipMotion } from "../shipPhysics.ts";
import {
  aimDrift,
  aimSkill,
  createEnemy,
  damageEnemy,
  type EnemyContext,
  enemyEffects,
  enemySpeedFraction,
  type EnemyState,
  fireOrder,
  hardpointOffset,
  leadPoint,
  nextVolleyAim,
  provokeEnemy,
  recordVelocity,
  stepDebris,
  stepEnemy,
  strafeLimited,
  type VelocitySample,
  volleyAim,
  windowVelocity,
} from "./enemyAi.ts";
import { RETALIATOR_MANOEUVRES } from "./manoeuvres.ts";

/** `vector` turned by `angle` radians, as a ship's aim drift turns its line of fire. */
const rotate = (vector: { x: number; y: number }, angle: number) => ({
  x: vector.x * Math.cos(angle) - vector.y * Math.sin(angle),
  y: vector.x * Math.sin(angle) + vector.y * Math.cos(angle),
});

/** Controlled mixed-profile unit fixture, not an ambient capital roster or spawn claim. */
function mixedMechanismDefinition(): EnemyDefinition {
  const base = allRound(enemyDefinition(5, "capital", "mechanism:mixed-capital"));
  const weapons = ["laser", "multiLaser", "heavyMissile"] as const;
  let index = 0;
  // Its turrets only: the front Lasers' fixed fire has its own tests.
  return {
    ...base,
    hardpoints: base.hardpoints
      .flatMap((part) => (part.kind === "weapon" && part.fixed ? [] : [part]))
      .map((part) => {
        if (part.kind !== "weapon") {
          return part;
        }
        const weapon = weapons[index++ % weapons.length]!;
        const fire = enemyFire({ level: 1, weapon });
        return {
          ...part,
          fire: { ...fire, interval: enemyFireInterval(5, fire) },
        };
      }),
  };
}
const spawn = (
  archetype: EnemyArchetype,
  definition: EnemyDefinition = enemyCatalog[archetype],
): EnemyState =>
  createEnemy(definition, { archetype, id: "enemy", packId: null, phase: 0.4 }, { x: 0, y: 0 });
const observation = (state: EnemyState): EnemyContext => ({
  adaWidth: 20,
  aim: 1,
  dt: 1 / 60,
  initialPackSizes: {},
  peers: [state],
  player: { x: 300, y: 0 },
  playerTrend: { x: 0, y: 0 },
  playerVelocity: { x: 0, y: 0 },
  routePosition: 1,
  targetable: true,
  view: { bottom: 180, left: 360, right: 360, top: 180 },
  visibility: "visible",
});

it("uses the approved speed and free-roaming leash for each archetype", () => {
  const physics = Object.fromEntries(
    Object.entries(enemyCatalog).map(([kind, ship]) => [
      kind,
      [ship.physics.maxSpeed, ship.pursuit.homeRadius, ship.pursuit.unseenSeconds],
    ]),
  );
  expect(physics).toEqual({
    capital: [80, 2500, 8],
    fighter: [150, 2500, 8],
    frigate: [100, 2500, 8],
    interceptor: [200, 2500, 8],
    platform: [0, 2500, 8],
    retaliator: [120, 2500, 8],
    swarm: [175, 2500, 8],
  });
});

it("chases an opening target across the seam using actual motion instead of aim lead", () => {
  const definition = enemyCatalog.interceptor;
  const state: EnemyState = {
    ...spawn("interceptor"),
    engaged: true,
    facing: { x: 1, y: 0 },
    home: { x: 119900, y: 0 },
    // Ada is just beyond its opening fighting range.
    inCombat: false,
    position: { x: 119900, y: 0 },
  };
  const context: EnemyContext = {
    ...observation(state),
    player: { x: -119690, y: 0 },
    playerDisplacement: { x: 2, y: 0 },
    playerTrend: { x: -200, y: 0 },
    playerVelocity: { x: -200, y: 0 },
    worldSide: 240000,
  };
  const direct = stepEnemy(definition, context, state);
  expect(direct.velocity.x).toBeGreaterThan(0);
  expect(direct.velocity.y).toBeCloseTo(0, 10);
  expect(direct.state.lastSeen).toEqual(context.player);

  const verifyNormal = (patch: Partial<EnemyContext>, actor = state) => {
    const overridden = { ...context, ...patch };
    expect(stepEnemy(definition, overridden, actor)).toEqual(
      stepEnemy(definition, { ...overridden, playerDisplacement: { x: 0, y: 0 } }, actor),
    );
  };
  verifyNormal({ player: { x: -119950, y: 0 } });
  verifyNormal({ playerDisplacement: { x: -2, y: 0 }, playerVelocity: { x: 200, y: 0 } });
  verifyNormal({ enemyDrift: { x: 160, y: 0 } });
  verifyNormal({}, { ...state, velocity: { x: 180, y: 0 } });
  verifyNormal({}, { ...state, escortOf: "leader" });
  verifyNormal({ visibility: "occluded" });
  verifyNormal({ targetable: false });
  verifyNormal({}, { ...state, returning: true });
});

describe("enemy rules", () => {
  it("uses a summon detour only for steering while retaining Ada's actual observation", () => {
    const state = { ...spawn("frigate"), facing: { x: 0, y: 1 } };
    const context: EnemyContext = {
      ...observation(state),
      player: { x: 1000, y: 0 },
      summonTarget: { x: 0, y: 1000 },
      summoned: true,
    };
    const detour = stepEnemy(enemyCatalog.frigate, context, state);
    expect(detour.velocity.y).toBeGreaterThan(0);
    expect(detour.velocity.x).toBeCloseTo(0, 10);
    expect(detour.state.lastSeen).toEqual(context.player);
    expect(detour.fire).toEqual([]);
    const ordinary = { ...observation(state), player: context.player, summoned: false };
    expect(stepEnemy(enemyCatalog.frigate, { ...context, summoned: false }, state)).toEqual(
      stepEnemy(enemyCatalog.frigate, ordinary, state),
    );
  });

  it("fires on or off screen once its weapon's reach covers Ada, and holds fire beyond it", () => {
    const definition = enemyCatalog.swarm;
    const reach = WEAPON_REACH.enemy[definition.fire.weapon as "laser"];
    // Along the screen's horizontal, past the view's edge 255 from Ada, and then out of reach.
    const screen = fromScreen({ x: 1, y: 0 });
    const across = { x: screen.x * Math.SQRT2, y: screen.y * Math.SQRT2 };
    const at = (distance: number) => {
      const position = { x: -across.x * distance, y: -across.y * distance };
      const state = { ...spawn("swarm"), engaged: true, facing: { ...across }, position };
      return stepEnemy(definition, { ...observation(state), player: { x: 0, y: 0 } }, state);
    };
    expect(at(200).fire.length).toBeGreaterThan(0);
    expect(at(reach - 5).fire.length).toBeGreaterThan(0);
    const beyond = at(reach + 5);
    expect(beyond.fire).toEqual([]);
    expect(beyond.state.engaged).toBe(true);
    expect(beyond.state.lastSeen).toEqual({ x: 0, y: 0 });
  });

  it("opens within Ada's own reach and then fires at its longer reach until it returns home", () => {
    const definition = enemyCatalog.swarm;
    const opening = WEAPON_REACH.ada[definition.fire.weapon as "laser"];
    const at = (distance: number, inCombat?: boolean) => {
      const state: EnemyState = {
        ...spawn("swarm"),
        engaged: true,
        facing: { x: 1, y: 0 },
        ...(inCombat === undefined ? {} : { inCombat }),
      };
      return stepEnemy(definition, { ...observation(state), player: { x: distance, y: 0 } }, state);
    };
    const held = at(opening + 5, false);
    expect(held.fire).toEqual([]);
    expect(held.state.inCombat).toBe(false);
    const opened = at(opening - 5, false);
    expect(opened.fire[0]!.reach).toBeCloseTo(opening, 9);
    expect(opened.state.inCombat).toBe(true);
    // An engaged ship saved without the state is in a fight that has begun.
    for (const begun of [true, undefined]) {
      expect(at(1.5 * opening - 5, begun).fire[0]!.reach).toBe(1.5 * opening);
      expect(at(1.5 * opening + 5, begun).fire).toEqual([]);
    }
    const state = { ...spawn("swarm"), engaged: true, inCombat: true, pursuitSeconds: 1e6 };
    const home = stepEnemy(definition, { ...observation(state), player: { x: 900, y: 0 } }, state);
    expect(home.state.returning).toBe(true);
    expect(home.state.inCombat).toBeUndefined();
  });

  it("begins the fight on Ada's hit but not on an ally's", () => {
    const hit = { amount: 0.1, from: { x: 400, y: 0 }, hardpointId: null };
    const state = spawn("swarm");
    expect(damageEnemy(enemyCatalog.swarm, hit, state).inCombat).toBe(true);
    const ally = damageEnemy(enemyCatalog.swarm, { ...hit, begins: false }, state);
    expect(ally).toMatchObject({ engaged: true, inCombat: false });
    const begun = { ...state, engaged: true, inCombat: true };
    expect(damageEnemy(enemyCatalog.swarm, { ...hit, begins: false }, begun).inCombat).toBe(true);
  });

  it("brings every armed ship close enough to open on an Ada at rest, even toward a corner", () => {
    const corner = { x: 0.8, y: 0.6 };
    for (const galaxy of GALAXY_NUMBERS) {
      for (const archetype of ["capital", "fighter", "frigate", "interceptor", "swarm"] as const) {
        for (const id of ["ship:0", "ship:1", "ship:2", "ship:3"]) {
          const definition = enemyDefinition(galaxy, archetype, id);
          let state: EnemyState = {
            ...createEnemy(definition, { archetype, id, packId: null, phase: 0.4 }, { x: 0, y: 0 }),
            engaged: true,
            inCombat: false,
          };
          const player = { x: 600 * corner.x, y: 600 * corner.y };
          for (let step = 0; step < 30 * 60 && !state.inCombat; step++) {
            const view = { bottom: 1000, left: 1000, right: 1000, top: 1000 };
            const next = stepEnemy(
              definition,
              { ...observation(state), player, pursuitHomeRadius: 1e6, view },
              state,
            ).state;
            next.position = {
              x: next.position.x + next.velocity.x / 60,
              y: next.position.y + next.velocity.y / 60,
            };
            state = next;
          }
          expect(state.inCombat, `${galaxy} ${archetype} ${id}`).toBe(true);
        }
      }
    }
  });

  it("knows where Ada is for 10 s after a hit, each hit restarting it, and fires within reach", () => {
    const definition = enemyCatalog.swarm;
    const state = { ...spawn("swarm"), facing: { x: 1, y: 0 } };
    // Ada hidden from the ship, within its weapon's reach.
    const player = { x: 300, y: 0 };
    const away = (ship: EnemyState, at = player) => ({
      ...observation(ship),
      player: at,
      visibility: "occluded" as const,
    });
    expect(stepEnemy(definition, away(state), state).fire).toEqual([]);
    const hit = damageEnemy(definition, { amount: 0.1, from: player, hardpointId: null }, state);
    expect(hit).toMatchObject({
      engaged: true,
      hitAt: state.age,
      lastSeen: player,
      lastSeenAge: 0,
    });
    expect(stepEnemy(definition, away(hit), hit).fire.length).toBeGreaterThan(0);
    const at = (age: number) => ({ ...hit, age });
    const late = ENEMY_RETALIATION_SECONDS + 0.1;
    expect(stepEnemy(definition, away(at(late - 0.2)), at(late - 0.2)).fire.length).toBeGreaterThan(
      0,
    );
    expect(stepEnemy(definition, away(at(late)), at(late)).fire).toEqual([]);
    // A further hit restarts the window.
    const again = damageEnemy(definition, { amount: 0.1, from: player, hardpointId: null }, at(9));
    expect(again.hitAt).toBe(9);
    const after = { ...again, age: 9 + late - 0.2 };
    expect(stepEnemy(definition, away(after), after).fire.length).toBeGreaterThan(0);
    // Within the window it tracks her even beyond its perception, but fires only within reach,
    // and not while she is protected.
    const far = { x: definition.perception + 200, y: 0 };
    const tracked = stepEnemy(definition, away(hit, far), hit);
    expect(tracked.state.lastSeen).toEqual(far);
    expect(tracked.fire).toEqual([]);
    expect(stepEnemy(definition, { ...away(hit), visibility: "unknown" }, at(late)).fire).toEqual(
      [],
    );
    expect(stepEnemy(definition, { ...away(hit), targetable: false }, hit).fire).toEqual([]);
  });

  it("flies a summoned guard to its cue point past its pursuit limits, holding fire", () => {
    const definition = enemyCatalog.frigate;
    // Ada far beyond the guard's perception and home radius, behind scenery. The guard knows
    // only where she was cued, there, and tracks her only within its perception.
    const far = definition.pursuit.homeRadius + definition.perception + 500;
    const context: EnemyContext = {
      ...observation(spawn("frigate", definition)),
      player: { x: far, y: 300 },
      summoned: true,
      visibility: "occluded",
    };
    const spent: EnemyState = {
      ...spawn("frigate", definition),
      home: { x: -500, y: 0 },
      lastSeen: { x: far, y: 0 },
      pursuitSeconds: definition.pursuit.maxSeconds,
      returning: true,
    };
    // Unsummoned, a ship whose pursuit is spent patrols home without attacking.
    const resting = stepEnemy(definition, { ...context, summoned: false }, spent);
    expect(resting.state.returning).toBe(true);
    expect(Math.hypot(resting.velocity.x, resting.velocity.y)).toBeGreaterThan(0);
    expect(resting.fire).toEqual([]);
    let state = spent;
    let velocity = { x: 0, y: 0 };
    for (let step = 0; step < 600; step++) {
      const intent = stepEnemy(definition, context, state);
      expect(intent.fire).toEqual([]);
      velocity = intent.velocity;
      state = {
        ...intent.state,
        position: {
          x: intent.state.position.x + intent.velocity.x * context.dt,
          y: intent.state.position.y + intent.velocity.y * context.dt,
        },
      };
      expect(state.returning).toBe(false);
      expect(state.engaged).toBe(true);
      expect(state.lastSeen).toEqual({ x: far, y: 0 });
    }
    // Ten seconds later it is well on its way, flying at its cue point at top speed.
    expect(state.position.x).toBeGreaterThan(definition.physics.maxSpeed * 5);
    expect(Math.hypot(velocity.x, velocity.y)).toBeCloseTo(definition.physics.maxSpeed, 0);
    expect(Math.abs(velocity.y)).toBeLessThan(definition.physics.maxSpeed / 10);
  });

  it("ends a faster ship's pursuit within its time budget without immediate reacquisition", () => {
    const definition = enemyCatalog.interceptor;
    let state = spawn("interceptor");
    let elapsed = 0;
    let reachedFasterSpeed = false;
    while (!state.returning && elapsed < definition.pursuit.maxSeconds + 1) {
      const context = observation(state);
      // Keep the target in sight and ahead so distance loss cannot end this chase.
      context.player = { x: state.position.x + 400, y: 0 };
      const result = stepEnemy(definition, context, state);
      reachedFasterSpeed ||=
        Math.hypot(result.velocity.x, result.velocity.y) > SHIP_PHYSICS.ada.maxSpeed;
      state = {
        ...result.state,
        position: { x: state.position.x + result.velocity.x * context.dt, y: 0 },
      };
      elapsed += context.dt;
    }
    expect(reachedFasterSpeed).toBe(true);
    expect(state.returning).toBe(true);
    expect(state.engaged).toBe(false);
    expect(elapsed).toBeLessThanOrEqual(definition.pursuit.maxSeconds + 1 / 60);
    const again = stepEnemy(definition, observation(state), state);
    expect(again.state.engaged).toBe(false);
    expect(again.fire).toEqual([]);
  });

  it("keeps a saved return latch before rearmSeconds unless home without seeing Ada", () => {
    const definition = enemyCatalog.interceptor;
    const returning = { ...spawn("interceptor"), returning: true };
    const saved = JSON.parse(JSON.stringify(returning)) as EnemyState;
    expect(stepEnemy(definition, observation(saved), saved).state.returning).toBe(true);
    const separated = observation(saved);
    separated.player.x = definition.perception + 1;
    expect(stepEnemy(definition, separated, saved).state.returning).toBe(false);
    const hidden = { ...observation(saved), visibility: "occluded" as const };
    expect(stepEnemy(definition, hidden, saved).state.returning).toBe(false);
    const away = { ...saved, position: { x: -500, y: 0 } };
    expect(stepEnemy(definition, separated, away).state.returning).toBe(true);
  });

  it("caps line of sight at perception: nothing sees, engages or tracks Ada beyond it", () => {
    for (const archetype of Object.keys(enemyCatalog) as EnemyArchetype[]) {
      const definition = enemyCatalog[archetype];
      expect(definition.perception).toBe(1000);
      const state = spawn(archetype, definition);
      const near = { ...observation(state), player: { x: 999, y: 0 } };
      const far = { ...observation(state), player: { x: 1001, y: 0 } };
      const seen = stepEnemy(definition, near, state).state;
      expect(seen.lastSeen, archetype).toEqual(near.player);
      expect(seen.engaged, archetype).toBe(definition.aggression === "sight");
      const unseen = stepEnemy(definition, far, state);
      expect(unseen.state.lastSeen, archetype).toBeNull();
      expect(unseen.state.engaged, archetype).toBe(false);
      expect(unseen.fire, archetype).toEqual([]);
      // An engaged ship does not track Ada beyond it: its last sighting stands and ages.
      const chasing = { ...state, engaged: true, lastSeen: { x: 900, y: 0 }, lastSeenAge: 1 };
      const lost = stepEnemy(definition, far, chasing).state;
      expect(lost.lastSeen, archetype).toEqual({ x: 900, y: 0 });
      expect(lost.lastSeenAge, archetype).toBeCloseTo(1 + near.dt, 9);
      // A summoned guard tracks her only within it too.
      const summoned = stepEnemy(definition, { ...far, summoned: true }, chasing).state;
      expect(summoned.lastSeen, archetype).toEqual({ x: 900, y: 0 });
      expect(
        stepEnemy(definition, { ...near, summoned: true }, chasing).state.lastSeen,
        archetype,
      ).toEqual(near.player);
    }
  });

  it("fights within its longest weapon reach, and only within it, for every enemy", () => {
    for (const archetype of ["swarm", "fighter", "interceptor", "frigate", "capital"] as const) {
      const definition = enemyCatalog[archetype];
      const range = fightingRange(definition);
      const state = { ...spawn(archetype, definition), engaged: true, pursuitSeconds: 5 };
      const inside = stepEnemy(
        definition,
        { ...observation(state), player: { x: range - 1, y: 0 } },
        state,
      );
      expect(inside.state.pursuitSeconds, archetype).toBe(0);
      const outside = stepEnemy(
        definition,
        { ...observation(state), player: { x: range + 1, y: 0 } },
        state,
      );
      expect(outside.state.pursuitSeconds, archetype).toBeGreaterThan(5);
    }
  });

  it("leashes every mobile enemy at a 2500 home radius", () => {
    for (const archetype of [
      "swarm",
      "fighter",
      "interceptor",
      "retaliator",
      "frigate",
      "capital",
    ] as const) {
      const definition = enemyCatalog[archetype];
      expect(definition.pursuit.homeRadius).toBe(2500);
      const chase = (x: number) => {
        const state = { ...spawn(archetype, definition), engaged: true, position: { x, y: 0 } };
        return stepEnemy(definition, { ...observation(state), player: { x: x + 300, y: 0 } }, state)
          .state.returning;
      };
      expect(chase(2499 - 300), archetype).toBe(false);
      expect(chase(2500), archetype).toBe(true);
    }
  });

  it("leashes a visible target outside the home radius even before the time budget expires", () => {
    const state = {
      ...spawn("interceptor"),
      engaged: true,
      position: { x: enemyCatalog.interceptor.pursuit.homeRadius - 400, y: 0 },
    };
    const context = observation(state);
    context.player.x = enemyCatalog.interceptor.pursuit.homeRadius + 1;
    const result = stepEnemy(enemyCatalog.interceptor, context, state);
    expect(result.state.returning).toBe(true);
    expect(result.state.engaged).toBe(false);
    expect(result.fire).toEqual([]);
  });

  it("ends pursuit on elapsed time even when no distance boundary is crossed", () => {
    const definition = enemyCatalog.interceptor;
    const state = {
      ...spawn("interceptor"),
      engaged: true,
      pursuitSeconds: definition.pursuit.maxSeconds - 1 / 120,
    };
    // Seen within perception but beyond its fighting range, so the clock runs on.
    const result = stepEnemy(
      definition,
      { ...observation(state), player: { x: fightingRange(definition) + 50, y: 0 } },
      state,
    );
    expect(result.state.returning).toBe(true);
    expect(result.state.engaged).toBe(false);
    expect(result.fire).toEqual([]);
  });

  it("returns after observation expires and does not replace lastSeen with hidden coordinates", () => {
    const definition = enemyCatalog.interceptor;
    const state = {
      ...spawn("interceptor"),
      engaged: true,
      lastSeen: { x: 300, y: 0 },
      lastSeenAge: definition.pursuit.unseenSeconds,
    };
    const context = { ...observation(state), visibility: "unknown" as const };
    context.player = { x: -99999, y: 99999 };
    const result = stepEnemy(definition, context, state);
    expect(result.state.returning).toBe(true);
    expect(result.state.lastSeen).toEqual({ x: 300, y: 0 });
    // The interceptor's fixed nose guns aim along its hull.
    expect(result.aim).toEqual(result.state.facing);
    expect(result.fire).toEqual([]);
  });

  it("preserves deterministic future commands and inputs across a JSON round trip", () => {
    const definition = enemyCatalog.capital;
    // Ada inside perception but beyond firing range, so the pursuit clock runs.
    const context = (state: EnemyState): EnemyContext => ({
      ...observation(state),
      player: { x: fightingRange(definition) + 100, y: 0 },
    });
    const state = stepEnemy(definition, context(spawn("capital")), spawn("capital")).state;
    const before = JSON.stringify(state);
    const restored = JSON.parse(before) as EnemyState;
    const direct = stepEnemy(definition, context(state), state);
    const resumed = stepEnemy(definition, context(restored), restored);
    expect(resumed).toEqual(direct);
    expect(JSON.stringify(state)).toBe(before);
    expect(restored.home).toEqual(state.home);
    expect(restored.lastSeen).toEqual({ x: fightingRange(definition) + 100, y: 0 });
    expect(restored.pursuitSeconds).toBeGreaterThan(0);
  });

  it("re-engages a returning ship that sees Ada on screen once rearmSeconds have passed", () => {
    const definition = enemyCatalog.fighter;
    const { rearmSeconds } = definition.pursuit;
    // Ada on screen, inside perception and firing range: a ship back home, and one stopped short
    // of it, both re-engage.
    for (const position of [
      { x: 0, y: 0 },
      { x: -500, y: 0 },
    ]) {
      const player = { x: position.x + 200, y: 0 };
      let state: EnemyState = { ...spawn("fighter"), position, returning: true };
      let elapsed = 0;
      let firedReturning = false;
      let fire: unknown[] = [];
      while (state.returning && elapsed < rearmSeconds + 1) {
        const intent = stepEnemy(definition, { ...observation(state), player }, state);
        firedReturning ||= intent.state.returning && intent.fire.length > 0;
        fire = intent.fire;
        // The nose stays on Ada, so the fixed guns can fire on the step the ship re-engages.
        state = { ...intent.state, facing: { x: 1, y: 0 }, position };
        elapsed += 1 / 60;
      }
      // It holds fire while returning, then fires on the step it re-engages.
      expect(firedReturning).toBe(false);
      expect(fire.length).toBeGreaterThan(0);
      expect(elapsed).toBeGreaterThanOrEqual(rearmSeconds);
      expect(elapsed).toBeLessThan(rearmSeconds + 2 / 60);
      expect(state.engaged).toBe(true);
      expect(state.pursuitSeconds).toBe(0);
      expect(state.returnSeconds).toBe(0);
    }
  });

  it("re-engages a returning retaliator on sight, since it has fought Ada, but not an untouched one", () => {
    const definition = enemyCatalog.retaliator;
    const player = { x: 200, y: 0 };
    const returning: EnemyState = {
      ...spawn("retaliator"),
      returnSeconds: definition.pursuit.rearmSeconds,
      returning: true,
    };
    const rearmed = stepEnemy(definition, { ...observation(returning), player }, returning).state;
    expect(rearmed).toMatchObject({ engaged: true, returning: false });
    const untouched = spawn("retaliator");
    const idle = stepEnemy(definition, { ...observation(untouched), player }, untouched).state;
    expect(idle.engaged).toBe(false);
  });

  it("does not re-engage a fleeing ship, or one whose chase is leashed, on sight", () => {
    const definition = enemyCatalog.fighter;
    const fleeing: EnemyState = {
      ...spawn("fighter"),
      fleeing: true,
      returnSeconds: 5,
      returning: true,
    };
    expect(stepEnemy(definition, observation(fleeing), fleeing).state.returning).toBe(true);
    // Stopped near its home radius with Ada beyond it, though within perception.
    const leashed: EnemyState = {
      ...spawn("fighter"),
      position: { x: definition.pursuit.homeRadius - 400, y: 0 },
      returnSeconds: 5,
      returning: true,
    };
    const beyond = {
      ...observation(leashed),
      player: { x: definition.pursuit.homeRadius + 100, y: 0 },
    };
    expect(stepEnemy(definition, beyond, leashed).state.returning).toBe(true);
  });

  it("wakes a returning ship when it is hit, but not a fleeing one", () => {
    const definition = enemyCatalog.fighter;
    const returning: EnemyState = {
      ...spawn("fighter"),
      position: { x: -300, y: 0 },
      pursuitSeconds: 12,
      returnSeconds: 0.5,
      returning: true,
    };
    const hit = damageEnemy(definition, { amount: 1, hardpointId: null }, returning);
    expect(hit.returning).toBe(false);
    expect(hit.engaged).toBe(true);
    expect(hit.pursuitSeconds).toBe(0);
    expect(hit.returnSeconds).toBe(0);
    const next = stepEnemy(definition, observation(hit), hit).state;
    expect(next.returning).toBe(false);
    expect(next.engaged).toBe(true);
    const fleeing = damageEnemy(
      definition,
      { amount: 1, hardpointId: null },
      { ...returning, fleeing: true },
    );
    expect(fleeing.returning).toBe(true);
  });

  it("resets the pursuit clock while fighting and ends a chase held out of range at maxSeconds", () => {
    const definition = enemyCatalog.fighter;
    const fighting: EnemyState = { ...spawn("fighter"), engaged: true, pursuitSeconds: 20 };
    const inRange = {
      ...observation(fighting),
      player: { x: fightingRange(definition) - 10, y: 0 },
    };
    expect(stepEnemy(definition, inRange, fighting).state.pursuitSeconds).toBe(0);
    // Ada in sight but held beyond firing range: the clock runs to the limit.
    const outOfRange = { x: fightingRange(definition) + 100, y: 0 };
    let state: EnemyState = { ...spawn("fighter"), engaged: true };
    let elapsed = 0;
    while (!state.returning && elapsed < definition.pursuit.maxSeconds + 1) {
      state = {
        ...stepEnemy(definition, { ...observation(state), player: outOfRange }, state).state,
        position: { x: 0, y: 0 },
      };
      elapsed += 1 / 60;
    }
    expect(definition.pursuit.maxSeconds).toBe(30);
    expect(state.returning).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(definition.pursuit.maxSeconds - 1 / 60);
    expect(elapsed).toBeLessThan(definition.pursuit.maxSeconds + 1 / 60);
  });

  it("steers an engaged ship to Ada's last-seen position while she is hidden", () => {
    const definition = enemyCatalog.fighter;
    const lastSeen = { x: 0, y: 600 };
    let state: EnemyState = { ...spawn("fighter"), engaged: true, lastSeen };
    const hidden: EnemyContext = {
      ...observation(state),
      get player(): { x: number; y: number } {
        throw new Error("Hidden target coordinates must not be read");
      },
      visibility: "occluded",
    };
    for (let step = 0; step < 300; step++) {
      const intent = stepEnemy(definition, hidden, state);
      expect(intent.fire).toEqual([]);
      state = {
        ...intent.state,
        position: {
          x: state.position.x + intent.velocity.x * hidden.dt,
          y: state.position.y + intent.velocity.y * hidden.dt,
        },
      };
    }
    // Five seconds on, still chasing and well on its way to where it last saw her.
    expect(state.returning).toBe(false);
    expect(state.engaged).toBe(true);
    expect(state.lastSeen).toEqual(lastSeen);
    expect(Math.hypot(state.position.x - lastSeen.x, state.position.y - lastSeen.y)).toBeLessThan(
      400,
    );
  });

  it("ends a chase once Ada stays hidden for unseenSeconds", () => {
    const definition = enemyCatalog.fighter;
    let state: EnemyState = { ...spawn("fighter"), engaged: true, lastSeen: { x: 300, y: 0 } };
    const hidden: EnemyContext = { ...observation(state), visibility: "occluded" };
    let elapsed = 0;
    while (!state.returning && elapsed < definition.pursuit.unseenSeconds + 1) {
      const intent = stepEnemy(definition, hidden, state);
      state = {
        ...intent.state,
        position: {
          x: state.position.x + intent.velocity.x * hidden.dt,
          y: state.position.y + intent.velocity.y * hidden.dt,
        },
      };
      elapsed += hidden.dt;
    }
    expect(definition.pursuit.unseenSeconds).toBe(8);
    expect(state.returning).toBe(true);
    expect(state.engaged).toBe(false);
    expect(elapsed).toBeCloseTo(definition.pursuit.unseenSeconds, 1);
  });

  it("flees after pack losses and keeps the decision after survivor counts change", () => {
    const definition = enemyCatalog.swarm;
    const state = { ...spawn("swarm"), packId: "pack" };
    const context = { ...observation(state), initialPackSizes: { pack: 4 } };
    const result = stepEnemy(definition, context, state);
    expect(result.state.fleeing).toBe(true);
    expect(result.velocity.x).toBeLessThan(0);
    expect(result.fire).toEqual([]);
    expect(stepEnemy(definition, observation(result.state), result.state).state.fleeing).toBe(true);
  });

  it("allows individual partial-damage flight before any pack loss", () => {
    const definition = enemyCatalog.fighter;
    const damaged = damageEnemy(definition, { amount: 3, hardpointId: null }, spawn("fighter"));
    const result = stepEnemy(definition, observation(damaged), damaged);
    expect(result.effects.defeated).toBe(false);
    expect(result.state.fleeing).toBe(true);
    expect(result.fire).toEqual([]);
  });

  it("retaliates only after a hit and fires through unknown visibility only within 10 s of it", () => {
    const definition = enemyCatalog.retaliator;
    const state = spawn("retaliator");
    const idle = stepEnemy(definition, observation(state), state);
    expect(Math.hypot(idle.velocity.x, idle.velocity.y)).toBeGreaterThan(0);
    expect(idle.state.engaged).toBe(false);
    expect(idle.fire).toEqual([]);
    // Facing Ada, its forward launcher bears on her.
    const hit = {
      ...damageEnemy(definition, { amount: 1, hardpointId: null }, state),
      facing: { x: 1, y: 0 },
    };
    expect(
      stepEnemy(definition, observation(hit), hit).fire.map((shot) => [shot.weapon, shot.level]),
    ).toEqual([["rapidMissile", 1]]);
    // Unknown visibility grants nothing once the 10 s after the hit have passed.
    const unknown = { ...observation(hit), visibility: "unknown" as const };
    const later = { ...hit, age: hit.age + ENEMY_RETALIATION_SECONDS + 0.1 };
    expect(stepEnemy(definition, unknown, later).fire).toEqual([]);
    expect(stepEnemy(definition, unknown, later).state.lastSeen).toBeNull();
  });

  it("turns a provoked retaliator hostile without a hit: it fights a seen Ada but not a hidden one", () => {
    const definition = enemyCatalog.retaliator;
    const player = { x: 300, y: 0 };
    const returning: EnemyState = {
      ...spawn("retaliator"),
      facing: { x: 1, y: 0 },
      pursuitSeconds: 12,
      returnSeconds: 0.5,
      returning: true,
    };
    const provoked = provokeEnemy(player, returning);
    expect(provoked).toEqual({
      ...returning,
      engaged: true,
      inCombat: true,
      lastSeen: player,
      lastSeenAge: 0,
      pursuitSeconds: 0,
      returnSeconds: 0,
      returning: false,
    });
    expect(provoked.hitAt).toBeUndefined();
    const step = stepEnemy(definition, observation(provoked), provoked);
    expect(step.state.engaged).toBe(true);
    expect(step.fire.map((shot) => shot.weapon)).toEqual(["rapidMissile"]);
    const hidden = { ...observation(provoked), visibility: "unknown" as const };
    expect(stepEnemy(definition, hidden, provoked).fire).toEqual([]);

    expect(provokeEnemy(player, { ...returning, fleeing: true }).returning).toBe(true);
    const defeated = { ...returning, hp: 0 };
    expect(provokeEnemy(player, defeated)).toBe(defeated);
  });

  it("preserves independent mount firing phases and steering after legacy part damage", () => {
    const definition = enemyCatalog.frigate;
    const moving = { ...spawn("frigate"), inCombat: true, velocity: { x: 30, y: 10 } };
    const legacy = {
      ...moving,
      hardpoints: moving.hardpoints.map((part) =>
        part.id === "engine" || part.id === "port" ? { ...part, hp: 0 } : part,
      ),
    };
    // Ada is within every mount's reach.
    const player = { x: 250, y: 0 };
    const result = stepEnemy(definition, { ...observation(legacy), player }, legacy);
    const healthy = stepEnemy(definition, { ...observation(moving), player }, moving);
    expect(result.velocity).toEqual(healthy.velocity);
    expect(result.effects).toEqual(healthy.effects);
    expect(result.state.firePhasesInitialized).toBe(true);
    expect(result.fire).toEqual(healthy.fire);
    expect(result.state.hardpoints.map(({ cooldown }) => cooldown)).toEqual(
      healthy.state.hardpoints.map(({ cooldown }) => cooldown),
    );
    const wait = result.state.hardpoints.find((part) => part.id === "port")!.cooldown;
    expect(wait).toBeGreaterThan(0);
    const ready = stepEnemy(
      definition,
      { ...observation(result.state), dt: wait + 1e-6, player },
      result.state,
    );
    expect(ready.fire.map(({ hardpointId }) => hardpointId)).toContain("port");
  });

  it("orders a heavy's mounts by fill then its front guns, others by hardpoint, reusing one list", () => {
    for (const ship of Object.values(enemyCatalog)) {
      const weapons = ship.hardpoints.filter((part) => part.kind === "weapon");
      const expected = ship.mounts
        ? [
            ...ship.mounts.fill.flatMap((id) => weapons.filter((part) => part.id === id)),
            ...weapons.filter((part) => part.fixed),
          ]
        : weapons;
      const order = fireOrder(ship);
      expect(order).toEqual(expected);
      expect(fireOrder(ship)).toBe(order);
    }
    expect(fireOrder({ ...enemyCatalog.capital })).not.toBe(fireOrder(enemyCatalog.capital));
  });

  it("fires each hardpoint's projectiles at its profile's speed", () => {
    const definition = allRound(enemyCatalog.capital);
    const state = spawn("capital");
    const speeds = new Map(
      definition.hardpoints.flatMap((part) =>
        part.kind === "weapon" ? [[part.id, part.fire.projectileSpeed] as const] : [],
      ),
    );
    const fire = stepEnemy(definition, observation(state), state).fire;
    expect(fire.length).toBeGreaterThan(0);
    for (const shot of fire) {
      expect(shot.speed).toBeCloseTo(speeds.get(shot.hardpointId!)!, 9);
    }
  });

  it("fires each hardpoint's own weapon and level with independent cooldowns", () => {
    const definition = mixedMechanismDefinition();
    const loadout = new Map(
      definition.hardpoints.flatMap((part) =>
        part.kind === "weapon" ? [[part.id, part.fire.weapon] as const] : [],
      ),
    );
    const mountOf = (weapon: string) => [...loadout].find(([, carried]) => carried === weapon)![0];
    // Initialized ongoing clocks isolate per-mount cooldowns from first-entry phasing.
    const state = {
      ...spawn("capital", definition),
      firePhasesInitialized: true as const,
      inCombat: true,
    };
    // Close enough that every mount's reach covers Ada from its muzzle.
    const near = { ...observation(state), player: { x: 250, y: 0 } };
    const first = stepEnemy(definition, near, state);
    const fired = first.fire.map((shot) => `${shot.hardpointId} ${shot.weapon} ${shot.level}`);
    expect([...new Set(fired)]).toEqual(
      [...loadout].map(([mount, weapon]) => `${mount} ${weapon} 1`),
    );
    // A level 1 Multi-Laser fires its three-bolt fan.
    const multi = `${mountOf("multiLaser")} multiLaser 1`;
    expect(fired.filter((shot) => shot === multi)).toHaveLength(3);
    expect(first.fire.find((shot) => shot.weapon === "heavyMissile")?.projectile).toBe("missile");
    const cooldown = (mount: string) =>
      first.state.hardpoints.find((part) => part.id === mount)?.cooldown;
    for (const weapon of ["laser", "heavyMissile"]) {
      const part = definition.hardpoints.find((part) => part.id === mountOf(weapon));
      if (part?.kind !== "weapon") {
        throw new Error("Expected an equipped weapon hardpoint");
      }
      expect(cooldown(part.id)).toBeCloseTo(part.fire.interval - observation(state).dt, 9);
    }
    const ready = {
      ...first.state,
      hardpoints: first.state.hardpoints.map((part) => ({
        ...part,
        cooldown: part.id === mountOf("laser") ? 0 : part.cooldown,
      })),
    };
    const second = stepEnemy(definition, { ...observation(ready), player: near.player }, ready);
    expect(second.fire.map((shot) => shot.hardpointId)).toEqual([mountOf("laser")]);
    // Enemy projectiles fly 0.75 of Ada's speed at their level: level 1 Laser 337.5, Heavy 262.5.
    const speedOf = (weapon: string) => first.fire.find((shot) => shot.weapon === weapon)!.speed;
    expect(speedOf("laser")).toBeCloseTo(337.5, 9);
    expect(speedOf("heavyMissile")).toBeCloseTo(262.5, 9);
  });

  it.each(["capital"] as const)(
    "aims every %s bolt and missile from its own muzzle before applying spread",
    (archetype) => {
      const positioned = mixedMechanismDefinition();
      // An initialized readiness snapshot exercises every muzzle and fan together.
      const state = {
        ...spawn(archetype, positioned),
        firePhasesInitialized: true as const,
        inCombat: true,
        position: { x: 110, y: -75 },
      };
      const context = { ...observation(state), player: { x: 300, y: 75 } };
      const angles = [-20, 0, 35];
      const definition = {
        ...positioned,
        hardpoints: positioned.hardpoints.map((part) =>
          part.kind === "weapon" ? { ...part, fire: { ...part.fire, angles } } : part,
        ),
      };
      const result = stepEnemy(definition, context, state);
      const weapons = definition.hardpoints.filter((part) => part.kind === "weapon");
      expect(result.fire).toHaveLength(weapons.length * angles.length);
      expect(new Set(result.fire.map((shot) => shot.projectile))).toEqual(
        new Set(["bolt", "missile"]),
      );
      for (const part of weapons) {
        const shots = result.fire.filter((shot) => shot.hardpointId === part.id);
        expect(shots).toHaveLength(angles.length);
        // The turret aims from its hardpoint; every shot of a volley leaves one drawn muzzle.
        const offset = hardpointOffset(definition, context.adaWidth, state.facing, part);
        const mount = { x: state.position.x + offset.x, y: state.position.y + offset.y };
        for (const [index, shot] of shots.entries()) {
          expect(shot.origin).toEqual(shots[0]!.origin);
          const dx = context.player.x - mount.x;
          const dy = context.player.y - mount.y;
          expect(Math.hypot(shot.aim.x, shot.aim.y)).toBeCloseTo(1, 12);
          // Each spread angle is taken from the drifted line of fire in the projected aim
          // plane, as Ada's fans are.
          const turn =
            aimDrift(state.id, state.age) +
            nextVolleyAim(context.aim, definition, part.id, 0, state).error;
          const line = rotate({ x: dx / Math.hypot(dx, dy), y: dy / Math.hypot(dx, dy) }, turn);
          const expected = fanHeading(line, angles[index]!);
          expect(shot.aim.x).toBeCloseTo(expected.x, 12);
          expect(shot.aim.y).toBeCloseTo(expected.y, 12);
        }
      }
    },
  );

  it.each([
    { targetable: true, visibility: "unknown" as const },
    { targetable: true, visibility: "occluded" as const },
    { targetable: false, visibility: "visible" as const },
  ])("never reads hidden target coordinates or fires with %j", (visibility) => {
    const state = {
      ...spawn("capital"),
      engaged: true,
      lastSeen: { x: 200, y: 100 },
    };
    const context = {
      ...observation(state),
      ...visibility,
      get player(): { x: number; y: number } {
        throw new Error("Hidden target coordinates must not be read");
      },
    };
    const result = stepEnemy(enemyCatalog.capital, context, state);
    expect(result.fire).toEqual([]);
    expect(result.state.lastSeen).toEqual(state.lastSeen);
    expect(result.state.lastSeenAge).toBeCloseTo(context.dt);
    expect(result.state.returning).toBe(false);
    const expired = { ...state, lastSeenAge: enemyCatalog.capital.pursuit.unseenSeconds };
    expect(stepEnemy(enemyCatalog.capital, context, expired).state.returning).toBe(true);
  });

  it("fires every turret from a live heavy with a legacy disabled flag and zero mount HP", () => {
    const definition = allRound(enemyCatalog.capital);
    const original = {
      ...spawn("capital"),
      firePhasesInitialized: true as const,
    };
    const state = {
      ...original,
      disabled: true,
      hardpoints: original.hardpoints.map((part) => ({ ...part, hp: 0 })),
    };
    // Ahead of the hull, within the front-most Scattershots' reach and every other turret's.
    const ahead = (ship: EnemyState) => ({ ...observation(ship), player: { x: 0, y: -90 } });
    const healthy = stepEnemy(definition, ahead(original), original);
    const result = stepEnemy(definition, ahead(state), state);
    const volleys = definition.hardpoints.flatMap((part) =>
      part.kind === "weapon" && !part.fixed ? part.fire.angles : [],
    );
    expect(result.fire).toHaveLength(volleys.length);
    expect(result.fire).toEqual(healthy.fire);
    expect(result.state.hardpoints.map(({ cooldown }) => cooldown)).toEqual(
      healthy.state.hardpoints.map(({ cooldown }) => cooldown),
    );
    expect(result.state).toMatchObject({ disabled: false, hp: definition.hp });
    const destroyed = damageEnemy(
      definition,
      { amount: definition.hp, hardpointId: null },
      result.state,
    );
    expect(enemyEffects(definition, destroyed).defeated).toBe(true);
    expect(stepEnemy(definition, observation(destroyed), destroyed).fire).toEqual([]);
  });

  it("moves debris at constant velocity without changing the original", () => {
    const debris = { id: "debris", position: { x: 10, y: 20 }, velocity: { x: -3, y: 2 } };
    const first = stepDebris(2, debris);
    expect(first.position).toEqual({ x: 4, y: 24 });
    expect(stepDebris(3, first).position).toEqual({ x: -5, y: 30 });
    expect(first.velocity).toEqual(debris.velocity);
    expect(debris.position).toEqual({ x: 10, y: 20 });
  });

  it.each(["interceptor", "fighter"] as const)(
    "caps a %s's saved momentum at its own maximum speed",
    (archetype) => {
      const state = { ...spawn(archetype), velocity: { x: 500, y: 500 } };
      const result = stepEnemy(enemyCatalog[archetype], observation(state), state);
      expect(Math.hypot(result.velocity.x, result.velocity.y)).toBeCloseTo(
        enemyCatalog[archetype].physics.maxSpeed,
      );
    },
  );
});

it("counts dormant pack survivors for morale without exposing hidden positions to steering or fire", () => {
  const state = { ...spawn("swarm"), facing: { x: 1, y: 0 }, packId: "pack" };
  const context = {
    ...observation(state),
    dormantPackMembers: { pack: 3 },
    initialPackSizes: { pack: 4 },
  };
  const supported = stepEnemy(enemyCatalog.swarm, context, state);
  expect(supported.state.fleeing).toBe(false);
  expect(supported.fire).toHaveLength(1);
  const losses = stepEnemy(
    enemyCatalog.swarm,
    { ...context, dormantPackMembers: { pack: 1 } },
    state,
  );
  expect(losses.state.fleeing).toBe(true);
  expect(losses.fire).toEqual([]);
  const unknown = stepEnemy(enemyCatalog.swarm, { ...context, visibility: "unknown" }, state);
  expect(unknown.state.lastSeen).toBeNull();
  expect(unknown.fire).toEqual([]);
});

describe("enemy ship physics and hull rotation", () => {
  // The fixed platform never moves; its own tests cover it.
  const archetypes = (Object.keys(enemyCatalog) as EnemyArchetype[]).filter(
    (archetype) => enemyCatalog[archetype].physics.maxSpeed > 0,
  );
  const degreesBetween = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    (Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)) * 180) / Math.PI;

  it("states the galaxy one catalog values and behaviours", () => {
    const pick = (archetype: EnemyArchetype) => {
      const definition = enemyCatalog[archetype];
      return {
        behaviour: definition.behaviour.kind,
        engagement: fightingRange(definition),
        hp: definition.hp,
        sizeRatio: definition.sizeRatio,
      };
    };
    const reach = WEAPON_REACH.enemy;
    expect(pick("swarm")).toEqual({
      behaviour: "swarm",
      engagement: reach.laser,
      hp: 2,
      sizeRatio: ENEMY_SIZE_RATIOS.swarm,
    });
    expect(pick("fighter")).toEqual({
      behaviour: "hitAndRun",
      engagement: reach.laser,
      hp: 4,
      sizeRatio: ENEMY_SIZE_RATIOS.fighter,
    });
    expect(pick("interceptor")).toEqual({
      behaviour: "strafe",
      engagement: reach.laser,
      hp: 3,
      sizeRatio: ENEMY_SIZE_RATIOS.interceptor,
    });
    expect(pick("retaliator")).toEqual({
      behaviour: "chase",
      engagement: reach.heavyMissile,
      hp: 8,
      sizeRatio: ENEMY_SIZE_RATIOS.retaliator,
    });
    expect(pick("frigate")).toEqual({
      behaviour: "siege",
      engagement: reach.laser,
      hp: 10,
      sizeRatio: ENEMY_SIZE_RATIOS.frigate,
    });
    expect(pick("capital")).toEqual({
      behaviour: "siege",
      engagement: reach.laser,
      hp: 18,
      sizeRatio: ENEMY_SIZE_RATIOS.capital,
    });
    expect(enemyCatalog.retaliator.fire).toMatchObject({
      angles: [0],
      interval: WEAPON_CATALOG.rapidMissile[0].intervalSeconds,
      weapon: "rapidMissile",
    });
    expect(enemyCatalog.retaliator.aggression).toBe("retaliate");
    expect(enemyCatalog.swarm.steering).toEqual({ separation: 85, wobble: 0.65 });
    expect(Object.keys(enemyCatalog)).not.toContain("oversizedCapital");
  });

  it("gives the capital a command part, two engines, four turrets and two front Lasers", () => {
    const parts = enemyCatalog.capital.hardpoints;
    expect(
      parts.map((part) => (part.kind === "weapon" && part.fixed ? "front" : part.kind)),
    ).toEqual([
      "command",
      "engine",
      "engine",
      "weapon",
      "weapon",
      "weapon",
      "weapon",
      "front",
      "front",
    ]);
    // Hit areas of radius shipRadius + 6 (16 units) stay apart on the 100-unit hull; the front
    // Lasers sit out on the prow.
    const width = enemyCatalog.capital.sizeRatio * 20;
    for (const [index, part] of parts.entries()) {
      if (!(part.kind === "weapon" && part.fixed)) {
        expect(Math.max(Math.abs(part.offset.x), Math.abs(part.offset.y))).toBeLessThanOrEqual(0.5);
      }
      for (const other of parts.slice(index + 1)) {
        const gap = Math.hypot(part.offset.x - other.offset.x, part.offset.y - other.offset.y);
        expect(gap * width).toBeGreaterThanOrEqual(32);
      }
    }
  });

  it.each(archetypes)("moves %s with the shared ship movement model", (archetype) => {
    const definition = { ...enemyCatalog[archetype], navigation: null };
    const state: EnemyState = {
      ...spawn(archetype),
      heading: { x: 0, y: 1 },
      home: { x: -5000, y: 0 },
      returning: true,
      velocity: { x: 0, y: 10 },
    };
    const context = { ...observation(state), visibility: "unknown" as const };
    const speed = definition.physics.maxSpeed;
    const expected = stepShipMotion(
      definition.physics,
      context.dt,
      { maxSpeed: speed, restHeading: state.facing },
      { direction: { x: -1, y: 0 }, speed },
      { heading: state.heading, velocity: state.velocity },
    );
    const result = stepEnemy(definition, context, state);
    expect(result.velocity).toEqual(expected.velocity);
    expect(result.state.heading).toEqual(expected.heading);
  });

  it("brakes with brakingSeconds when nothing is requested", () => {
    const definition = { ...enemyCatalog.fighter, navigation: null };
    const state = { ...spawn("fighter"), velocity: { x: 40, y: 0 } };
    const context = { ...observation(state), visibility: "unknown" as const };
    const result = stepEnemy(definition, context, state);
    expect(result.velocity.x).toBeCloseTo(
      40 * Math.exp(-context.dt / definition.physics.brakingSeconds),
      9,
    );
    expect(result.state.heading).toBeNull();
  });

  it("turns from rest into motion along its hull with turnSeconds and holds it when stopped", () => {
    const definition = { ...enemyCatalog.frigate, navigation: null };
    const turn = definition.physics.turnSeconds;
    let state: EnemyState = { ...spawn("frigate"), home: { x: 5000, y: 0 }, returning: true };
    const context = { ...observation(state), visibility: "unknown" as const };
    expect(state.facing).toEqual({ x: 0, y: -1 });
    const first = stepEnemy(definition, context, state);
    // The heading starts from the hull facing up rather than on the request east.
    expect(degreesBetween(first.state.heading!, { x: 1, y: 0 })).toBeCloseTo(
      90 * Math.exp(-context.dt / turn),
      9,
    );
    expect(degreesBetween(first.velocity, { x: 0, y: -1 })).toBeLessThan(1);
    state = first.state;
    let slip = 0;
    for (let i = 0; i < 600; i++) {
      state = stepEnemy(definition, context, state).state;
      slip = Math.max(slip, degreesBetween(state.velocity, state.facing));
    }
    expect(slip).toBeLessThan(10);
    expect(degreesBetween(state.facing, { x: 1, y: 0 })).toBeLessThan(0.5);
    const settled = { ...state.facing };
    // Arriving home stops movement; the hull keeps its last facing.
    const stopped = stepEnemy(definition, context, { ...state, position: { ...state.home } });
    expect(stopped.velocity).toEqual({ x: 0, y: 0 });
    expect(stopped.state.facing).toEqual(settled);
    const idle = { ...stopped.state, returning: false };
    expect(stepEnemy(definition, context, idle).state.facing).toEqual(settled);
  });

  it("keeps a moving hull pointed along its velocity through a sharp turn", () => {
    const definition = enemyCatalog.frigate;
    const speed = definition.physics.maxSpeed;
    let state: EnemyState = {
      ...spawn("frigate"),
      facing: { x: 0, y: -1 },
      heading: { x: 0, y: -1 },
      home: { x: 5000, y: 0 },
      returning: true,
      velocity: { x: 0, y: -speed },
    };
    const context = { ...observation(state), visibility: "unknown" as const };
    let slip = 0;
    for (let i = 0; i < 600; i++) {
      state = stepEnemy(definition, context, state).state;
      slip = Math.max(slip, degreesBetween(state.velocity, state.facing));
    }
    // hullTurnSeconds trails the velocity direction by only a few degrees.
    expect(slip).toBeLessThan(5);
    expect(degreesBetween(state.facing, { x: 1, y: 0 })).toBeLessThan(0.5);
  });

  it("turns the hull by at most about 25 degrees in one slice when a collision redirects it", () => {
    const definition = enemyCatalog.fighter;
    const speed = definition.physics.maxSpeed;
    const diagonal = { x: Math.SQRT1_2, y: -Math.SQRT1_2 };
    // Moving north-east into a wall that the adapter resolves by zeroing x velocity.
    const sliding: EnemyState = {
      ...spawn("fighter"),
      facing: diagonal,
      heading: diagonal,
      home: { x: 5000, y: -5000 },
      returning: true,
      velocity: { x: 0, y: -speed * Math.SQRT1_2 },
    };
    const context = { ...observation(sliding), visibility: "unknown" as const };
    const result = stepEnemy(definition, context, sliding);
    const turned = degreesBetween(result.state.facing, diagonal);
    expect(turned).toBeGreaterThan(0);
    expect(turned).toBeLessThanOrEqual(25);
    expect(turned).toBeCloseTo(
      degreesBetween(result.velocity, diagonal) *
        (1 - Math.exp(-context.dt / SHARED_SHIP_PHYSICS.hullTurnSeconds)),
      6,
    );
  });

  it("brings a heavy archetype to rest below 1% of its maximum speed without creeping", () => {
    const definition = { ...enemyCatalog.capital, navigation: null };
    const maxSpeed = definition.physics.maxSpeed;
    let state: EnemyState = { ...spawn("capital"), velocity: { x: maxSpeed, y: 0 } };
    const context = { ...observation(state), visibility: "unknown" as const };
    let elapsed = 0;
    while (state.velocity.x > 0 && elapsed < 30) {
      state = stepEnemy(definition, context, state).state;
      elapsed += context.dt;
    }
    // exp(-t / brakingSeconds) reaches 1% at brakingSeconds * ln(100), about 13.8 s.
    expect(elapsed).toBeCloseTo(definition.physics.brakingSeconds * Math.log(100), 1);
    expect(state.velocity).toEqual({ x: 0, y: 0 });
    expect(state.facing).toEqual({ x: 1, y: 0 });
  });

  it("steers along the same heading after a legacy engine hit", () => {
    const definition = enemyCatalog.frigate;
    const moving = {
      ...spawn("frigate"),
      facing: { x: 1, y: 0 },
      heading: { x: 1, y: 0 },
      velocity: { x: 30, y: 0 },
    };
    const legacy = {
      ...moving,
      hardpoints: moving.hardpoints.map((part) =>
        part.id === "engine" ? { ...part, hp: 0 } : part,
      ),
    };
    const context = { ...observation(moving), player: { x: 0, y: 300 } };
    const healthy = stepEnemy(definition, context, moving);
    const result = stepEnemy(definition, context, legacy);
    expect(result.velocity).toEqual(healthy.velocity);
    expect(result.state.facing).toEqual(healthy.state.facing);
    expect(Math.hypot(result.velocity.x, result.velocity.y)).toBeGreaterThan(30);
  });

  it("rotates legacy fraction offsets with the canonical hull span at exactly 90 degrees", () => {
    const definition = enemyCatalog.capital;
    const facing = { x: 1, y: 0 };
    const local = (id: string) => definition.hardpoints.find((part) => part.id === id)!.offset;
    const offset = (id: string) => hardpointOffset(definition, 20, facing, { offset: local(id) });
    // Omitting an id selects the legacy fallback; raw metadata anchors are covered separately.
    const width = definition.sizeRatio * 20;
    for (const id of ["weapon-left", "weapon-right"]) {
      expect(offset(id).x).toBeCloseTo(-local(id).y * width, 9);
      expect(offset(id).y).toBeCloseTo(local(id).x * width, 9);
    }
    expect(Math.sign(offset("weapon-left").y)).toBe(-1);
    const engine = hardpointOffset(definition, 20, facing, {
      offset: { x: 0.3, y: 0.35 },
    });
    expect(engine.x).toBeCloseTo(-0.35 * width, 9);
    expect(engine.y).toBeCloseTo(0.3 * width, 9);
  });

  it("aims weapons independently of the hull with aimTurnSeconds", () => {
    const definition = { ...enemyCatalog.frigate, navigation: null };
    const response = definition.physics.aimTurnSeconds;
    const base = spawn("frigate");
    // A last-seen point straight south while the starboard weapon still points east.
    const aimed = {
      ...base,
      hardpoints: base.hardpoints.map((part) =>
        part.id === "starboard" ? { ...part, aim: { x: 1, y: 0 } } : part,
      ),
      lastSeen: { x: 0, y: 3000 },
    };
    const context = { ...observation(aimed), visibility: "unknown" as const };
    const part = (state: EnemyState, id: string) =>
      state.hardpoints.find((value) => value.id === id)!.aim!;
    const turned = stepEnemy(definition, context, aimed).state;
    const drift = aimDrift(aimed.id, aimed.age);
    const wantedFor = (id: string, facing = aimed.facing) => {
      const cooldown = aimed.hardpoints.find((value) => value.id === id)!.cooldown;
      const error = nextVolleyAim(context.aim, definition, id, cooldown, aimed).error;
      const offset = hardpointOffset(
        definition,
        context.adaWidth,
        facing,
        definition.hardpoints.find((value) => value.id === id)!,
      );
      return rotate(
        {
          x: aimed.lastSeen.x - aimed.position.x - offset.x,
          y: aimed.lastSeen.y - aimed.position.y - offset.y,
        },
        drift + error,
      );
    };
    const wanted = wantedFor("starboard");
    expect(degreesBetween(part(turned, "starboard"), wanted)).toBeCloseTo(
      degreesBetween({ x: 1, y: 0 }, wanted) * Math.exp(-context.dt / response),
      6,
    );
    // A weapon with no previous aim acquires its drifted target line directly.
    expect(degreesBetween(part(turned, "port"), wantedFor("port"))).toBeLessThan(1e-9);
    // Changing hull facing rotates the anchor; the weapon still turns from its own prior aim.
    const rotated = stepEnemy(definition, context, { ...aimed, facing: { x: 1, y: 0 } }).state;
    const south = wantedFor("starboard", { x: 1, y: 0 });
    expect(degreesBetween(part(rotated, "starboard"), south)).toBeCloseTo(
      degreesBetween({ x: 1, y: 0 }, south) * Math.exp(-context.dt / response),
      6,
    );
    expect(rotated.facing).toEqual({ x: 1, y: 0 });
  });

  it("fires a turret along the smoothed aim rather than straight at the target", () => {
    // A turret hull weapon, as a mechanism fixture: catalog hulls carry turrets on hardpoints.
    const definition: EnemyDefinition = { ...enemyCatalog.retaliator, guns: { kind: "turrets" } };
    const state = { ...spawn("retaliator", definition), aim: { x: 0, y: 1 }, engaged: true };
    const context = observation(state);
    const result = stepEnemy(definition, context, state);
    expect(result.fire).toHaveLength(definition.fire.angles.length);
    const centre = result.fire[definition.fire.angles.indexOf(0)]!;
    for (const [index, shot] of result.fire.entries()) {
      const fan = fanHeading(result.state.aim!, definition.fire.angles[index]!);
      expect(shot.aim.x).toBeCloseTo(fan.x, 12);
      expect(shot.aim.y).toBeCloseTo(fan.y, 12);
    }
    const wanted = rotate(
      { x: 1, y: 0 },
      aimDrift(state.id, state.age) +
        nextVolleyAim(context.aim, definition, null, state.primaryCooldown, state).error,
    );
    expect(degreesBetween(centre.aim, wanted)).toBeCloseTo(
      degreesBetween({ x: 0, y: 1 }, wanted) *
        Math.exp(-context.dt / definition.physics.aimTurnSeconds),
      6,
    );
  });

  it("reports speed as a fraction of the archetype's maximum", () => {
    const half = enemyCatalog.interceptor.physics.maxSpeed / 2;
    const state = { ...spawn("interceptor"), velocity: { x: 0, y: half } };
    expect(enemySpeedFraction(enemyCatalog.interceptor, state)).toBeCloseTo(0.5, 12);
    expect(enemySpeedFraction(enemyCatalog.capital, state)).toBe(1);
    expect(enemySpeedFraction(enemyCatalog.platform, state)).toBe(0);
  });

  it.each(archetypes)("returns %s home through its momentum and patrols there", (archetype) => {
    const definition = enemyCatalog[archetype];
    const speed = definition.physics.maxSpeed;
    let state: EnemyState = {
      ...spawn(archetype),
      heading: { x: 0, y: 1 },
      position: { x: 300, y: 0 },
      returning: true,
      velocity: { x: 0, y: speed },
    };
    const context = { ...observation(state), visibility: "unknown" as const };
    let elapsed = 0;
    while (elapsed < 150) {
      const result = stepEnemy(definition, context, state);
      state = {
        ...result.state,
        position: {
          x: state.position.x + result.velocity.x * context.dt,
          y: state.position.y + result.velocity.y * context.dt,
        },
      };
      elapsed += context.dt;
    }
    expect(Math.hypot(state.position.x, state.position.y)).toBeLessThanOrEqual(480);
    expect(Math.hypot(state.velocity.x, state.velocity.y)).toBeGreaterThan(0);
  });
});

describe("enemy aim", () => {
  const turnBetween = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
  const degrees = (radians: number) => (radians * 180) / Math.PI;
  /** A Laser turret hull, as a mechanism fixture: it can aim any of the three modes. */
  const turret: EnemyDefinition = {
    ...enemyCatalog.retaliator,
    fire: enemyFire({ level: 1, weapon: "laser" }),
    guns: { kind: "turrets" },
  };
  const shares = (modes: readonly string[]) =>
    Object.fromEntries(
      ["direct", "lead", "overshoot", "trend"].map((mode) => [
        mode,
        modes.filter((value) => value === mode).length / modes.length,
      ]),
    );
  const rounds = Array.from({ length: 6000 }, (_, round) => round - 3000);

  it("gives each ship one Aim for its life, within 10% of its galaxy's Aim", () => {
    expect(ENEMY_AIM.aim).toEqual({ 1: 0.5, 2: 0.55, 3: 0.6, 4: 0.65, 5: 0.7, 6: 0.75 });
    const skills = Array.from({ length: 200 }, (_, index) => aimSkill(0.6, `ship:${index}`));
    expect(aimSkill(0.6, "ship:7")).toBe(skills[7]);
    expect(Math.min(...skills)).toBeGreaterThanOrEqual(0.6 * 0.9);
    expect(Math.max(...skills)).toBeLessThanOrEqual(0.6 * 1.1);
    expect(new Set(skills).size).toBeGreaterThan(150);
    // Aim never rises past aiming where Ada will be.
    const full = Array.from({ length: 50 }, (_, index) => aimSkill(1, `ship:${index}`));
    expect(Math.max(...full)).toBe(1);
  });

  it("bounds each galaxy's volley error by 5 degrees times (1 - Aim) plus 1", () => {
    const table = { 1: 3.5, 2: 3.25, 3: 3, 4: 2.75, 5: 2.5, 6: 2.25 };
    for (const position of [1, 2, 3, 4, 5, 6] as const) {
      const aim = ENEMY_AIM.aim[position];
      expect(degrees(volleyErrorRadians(aim))).toBeCloseTo(table[position], 12);
      const errors = rounds.map((round) =>
        degrees(volleyAim(aim, "ship:error", "laser", round, round & 3).error),
      );
      expect(Math.max(...errors.map(Math.abs))).toBeLessThanOrEqual(table[position]);
      // Spread either side across the whole bound, not stuck on one side or near the line.
      expect(Math.max(...errors)).toBeGreaterThan(0.95 * table[position]);
      expect(Math.min(...errors)).toBeLessThan(-0.95 * table[position]);
      expect(
        errors.filter((error) => Math.abs(error) < table[position] / 2).length,
      ).toBeGreaterThan(0.4 * errors.length);
    }
  });

  it("draws Direct 40%, Lead 40% and Trend 20% of volleys for every weapon slot", () => {
    for (const slot of [0, 1, 2, 3]) {
      const drawn = shares(
        rounds.map((round) => volleyAim(0.6, "ship:modes", "laser", round, slot).mode),
      );
      expect(drawn.direct).toBeCloseTo(0.4, 1);
      expect(drawn.lead).toBeCloseTo(0.4, 1);
      expect(drawn.trend).toBeCloseTo(0.2, 1);
    }
    // Rounds draw independently rather than cycling through the modes.
    const modes = rounds.map((round) => volleyAim(0.6, "ship:modes", "laser", round, 0).mode);
    const repeats = modes.slice(1).filter((mode, index) => mode === modes[index]).length;
    expect(repeats / (modes.length - 1)).toBeCloseTo(0.4 ** 2 + 0.4 ** 2 + 0.2 ** 2, 1);
    // The same ship and round always draw the same volley, so a reload changes nothing.
    expect(volleyAim(0.6, "ship:modes", "laser", 17, 1)).toEqual(
      volleyAim(0.6, "ship:modes", "laser", 17, 1),
    );
  });

  it("draws a boss's Lead 40% and Direct, Overshoot and Trend 20% each, neighbours apart", () => {
    const slots = [0, 1, 2, 3, 4].map((slot) =>
      rounds.map((round) => volleyAim(0.6, "ship:boss", "laser", round, slot, true).mode),
    );
    for (const [slot, modes] of slots.entries()) {
      const drawn = shares(modes);
      expect(drawn.lead).toBeCloseTo(0.4, 1);
      expect(drawn.direct).toBeCloseTo(0.2, 1);
      expect(drawn.overshoot).toBeCloseTo(0.2, 1);
      expect(drawn.trend).toBeCloseTo(0.2, 1);
      const next = slots[(slot + 1) % slots.length]!;
      expect(modes.some((mode, round) => mode === next[round])).toBe(false);
    }
    const missiles = rounds.map((round) =>
      volleyAim(0.6, "ship:boss", "heavyMissile", round, 0, true),
    );
    expect(new Set(missiles.map(({ mode }) => mode))).toEqual(new Set(["lead", "trend"]));
  });

  it("aims by the boss rule for the six bosses and platforms, only bosses' turrets turning in 0.2 s", () => {
    const bosses = [
      [1, SUNFLOWER_CAPITAL_BOSS.id],
      [2, CARTWHEEL_CLAIM.id],
      [3, WHIRLPOOL_CAPITAL_BOSS.id],
      [4, NEEDLE_CADENCE.id],
      [5, ANDROMEDA_REDACT.id],
      [6, PHANTOM_FLAGSHIP_ID],
    ] as const;
    for (const [galaxy, id] of bosses) {
      const { bossAim, physics } = enemyDefinition(galaxy, "capital", id);
      expect(bossAim, id).toBe(true);
      const ordinary = enemyDefinition(galaxy, "capital", "capital:0").physics;
      expect(ordinary.aimTurnSeconds).toBeGreaterThan(0.4);
      // Nothing else about how a boss moves differs.
      expect(physics).toEqual({ ...ordinary, aimTurnSeconds: 0.2 });
      expect(enemyDefinition(galaxy, "capital", "capital:0").bossAim).toBeUndefined();
      expect(enemyDefinition(galaxy, "frigate", id).bossAim).toBeUndefined();
    }
    const platform = enemyDefinition(2, "platform", "platform:field");
    expect(platform.bossAim).toBe(true);
    expect(platform.physics).toEqual(enemyCatalog.platform.physics);
    expect(enemyDefinition(6, "hostileStation", "station").bossAim).toBeUndefined();
  });

  it("allows for Ada's full movement as a boss and overshoots it by 30%, past the lead limit", () => {
    // It stands still, so its shots take no velocity from it.
    const boss: EnemyDefinition = {
      ...turret,
      bossAim: true,
      physics: enemyCatalog.platform.physics,
    };
    const playerVelocity = { x: 0, y: 120 };
    const playerTrend = { x: 0, y: -60 };
    const seen = new Set<string>();
    // At 20 units per second no shot reaches her within the one second a shot may lead by.
    for (const projectileSpeed of [20, 337.5]) {
      const definition = { ...boss, fire: { ...boss.fire, projectileSpeed } };
      for (let age = 0; age < 40; age += 0.37) {
        const state = {
          ...createEnemy(
            definition,
            { archetype: "retaliator", id: "mode:boss", packId: null, phase: 0 },
            { x: 0, y: 0 },
          ),
          age,
          aim: null,
          engaged: true,
        };
        const context = { ...observation(state), aim: 0.6, playerTrend, playerVelocity };
        const { aim } = stepEnemy(definition, context, state).state;
        const volley = nextVolleyAim(context.aim, definition, null, state.primaryCooldown, state);
        seen.add(volley.mode);
        const { player } = context;
        // Ada crosses at a right angle to the line of sight, so the arrival time has this form.
        const arrival = (speed: number) =>
          projectileSpeed > speed
            ? Math.min(
                1,
                Math.hypot(player.x, player.y) / Math.sqrt(projectileSpeed ** 2 - speed ** 2),
              )
            : 1;
        const led = {
          direct: 0,
          lead: 120 * arrival(120),
          overshoot: 120 * arrival(120) * 1.3,
          trend: -60 * arrival(60),
        }[volley.mode];
        expect(player.y).toBe(0);
        const wanted = rotate(
          { x: player.x / Math.hypot(player.x, led), y: led / Math.hypot(player.x, led) },
          aimDrift(state.id, state.age) + volley.error,
        );
        expect(Math.abs(turnBetween(aim!, wanted)), volley.mode).toBeLessThan(1e-9);
      }
    }
    expect(seen).toEqual(new Set(["direct", "lead", "overshoot", "trend"]));
  });

  it("never aims Heavy or Rapid Missiles direct, drawing Lead and Trend 2:1", () => {
    for (const weapon of ["heavyMissile", "rapidMissile"] as const) {
      const drawn = shares(
        rounds.map((round) => volleyAim(0.6, "ship:missiles", weapon, round, round & 1).mode),
      );
      expect(drawn.direct).toBe(0);
      expect(drawn.lead).toBeCloseTo(2 / 3, 1);
      expect(drawn.trend).toBeCloseTo(1 / 3, 1);
    }
  });

  it("brackets Ada: a heavy's mounts on one clock take different modes within each volley", () => {
    for (const archetype of ["frigate", "capital"] as const) {
      // Every turret a Laser, so the mounts share one clock; the front guns keep their own.
      const drawn = allRound(enemyDefinition(3, archetype, `bracket:${archetype}`));
      const laser = drawn.hardpoints.find(
        (part) => part.kind === "weapon" && !part.fixed && part.fire.weapon === "laser",
      );
      const turretFire =
        laser?.kind === "weapon"
          ? laser.fire
          : { ...enemyFire({ level: 1, weapon: "laser" }), interval: 1.2 };
      const definition: EnemyDefinition = {
        ...drawn,
        hardpoints: drawn.hardpoints.map((part) =>
          part.kind === "weapon" && !part.fixed ? { ...part, fire: turretFire } : part,
        ),
      };
      const turrets = definition.hardpoints.filter(
        (part) => part.kind === "weapon" && !part.fixed,
      ).length;
      expect(turrets).toBeGreaterThan(1);
      let state: EnemyState = {
        ...createEnemy(
          definition,
          { archetype, id: `bracket:${archetype}`, packId: null, phase: 0 },
          { x: 0, y: 0 },
        ),
        engaged: true,
      };
      const fired = new Map<string, { id: string; mode: string; round: number; slot: number }>();
      for (let frame = 0; frame < 20 * 60; frame++) {
        const context = {
          ...observation(state),
          player: { x: 150, y: 0 },
          routePosition: 3 as const,
        };
        const result = stepEnemy(definition, context, state);
        for (const shot of result.fire) {
          const part = definition.hardpoints.find((entry) => entry.id === shot.hardpointId);
          if (part?.kind === "weapon" && !part.fixed) {
            const volley = nextVolleyAim(context.aim, definition, part.id, shot.delay, state);
            fired.set(`${part.id}:${volley.round}`, { ...volley, id: part.id });
          }
        }
        state = result.state;
      }
      const byRound = new Map<number, { id: string; mode: string; slot: number }[]>();
      for (const entry of fired.values()) {
        byRound.set(entry.round, [...(byRound.get(entry.round) ?? []), entry]);
      }
      // Once the clocks run, a staggered cycle of every turret shares one round.
      const full = [...byRound.values()].filter((volley) => volley.length === turrets);
      expect(full.length).toBeGreaterThan(3);
      for (const volley of full) {
        const sorted = [...volley].sort((a, b) => a.slot - b.slot);
        expect(sorted.map((entry) => entry.slot)).toEqual(sorted.map((_, index) => index));
        // Neighbouring slots on the gun wheel always differ.
        for (let index = 1; index < sorted.length; index++) {
          expect(sorted[index]!.mode).not.toBe(sorted[index - 1]!.mode);
        }
      }
    }
  });

  it("leads a moving Ada by her short window on Lead, her long window on Trend, not on Direct", () => {
    // Different velocities per window show which one each volley reads.
    const playerVelocity = { x: 0, y: 120 };
    const playerTrend = { x: 0, y: -60 };
    const seen = new Set<string>();
    for (let age = 0; age < 60; age += 0.37) {
      const state = {
        ...createEnemy(
          turret,
          { archetype: "retaliator", id: "mode:turret", packId: null, phase: 0 },
          { x: 0, y: 0 },
        ),
        age,
        aim: null,
        engaged: true,
      };
      const context = { ...observation(state), aim: 0.6, playerTrend, playerVelocity };
      const result = stepEnemy(turret, context, state);
      const volley = nextVolleyAim(context.aim, turret, null, state.primaryCooldown, state);
      seen.add(volley.mode);
      const velocity =
        volley.mode === "direct"
          ? { x: 0, y: 0 }
          : volley.mode === "lead"
            ? playerVelocity
            : playerTrend;
      const point = leadPoint(
        state.position,
        context.player,
        velocity,
        turret.fire.projectileSpeed,
        aimSkill(context.aim, state.id),
      );
      const wanted = rotate(
        { x: point.x / Math.hypot(point.x, point.y), y: point.y / Math.hypot(point.x, point.y) },
        aimDrift(state.id, state.age) + volley.error,
      );
      // A turret with no aim yet acquires its volley's line at once.
      expect(Math.abs(turnBetween(result.state.aim!, wanted))).toBeLessThan(1e-9);
    }
    expect(seen).toEqual(new Set(["direct", "lead", "trend"]));
  });

  it("averages Ada's velocity over each mode's window, converging on a turn in that time", () => {
    const history: VelocitySample[] = [];
    const dt = 1 / 60;
    const fly = (seconds: number, velocity: { x: number; y: number }) => {
      for (let step = 0; step < Math.round(seconds / dt); step++) {
        recordVelocity(dt, velocity, history);
      }
    };
    fly(2, { x: 100, y: 0 });
    expect(windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history).x).toBeCloseTo(100, 9);
    // The history keeps only the longest window.
    expect(history.reduce((sum, sample) => sum + sample.dt, 0)).toBeLessThan(1 + dt + 1e-9);
    fly(0.15, { x: -100, y: 0 });
    // Halfway through the short window, Lead reads her mean velocity over it: still at rest.
    expect(windowVelocity(ENEMY_AIM.modeWindowSeconds.lead, history).x).toBeCloseTo(0, 6);
    fly(0.15, { x: -100, y: 0 });
    expect(windowVelocity(ENEMY_AIM.modeWindowSeconds.lead, history).x).toBeCloseTo(-100, 6);
    // Trend still averages the last second: 0.7 s one way and 0.3 s back.
    expect(windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history).x).toBeCloseTo(40, 6);
    fly(0.7, { x: -100, y: 0 });
    expect(windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history).x).toBeCloseTo(-100, 6);
    // A back-and-forth weave over the long window averages out.
    for (let swing = 0; swing < 4; swing++) {
      fly(0.25, { x: 0, y: 150 });
      fly(0.25, { x: 0, y: -150 });
    }
    expect(Math.abs(windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history).y)).toBeLessThan(
      1e-6,
    );
    expect(windowVelocity(1, [])).toEqual({ x: 0, y: 0 });
  });

  it("hits a strafing Ada more per volley than lead-only aim did in the early galaxies", () => {
    /** The superseded Lead column and its single lead-only mode, as the regression baseline. */
    const oldLead = { 1: 0.2, 2: 0.4 } as const;
    const range = 200;
    const hitRadius = 12;
    /** Ada circles the turret at a constant sideways speed: a strafe that holds its range. */
    const hitsPerVolley = (position: 1 | 2, speed: number) => {
      const turn = speed / range;
      const ada = (time: number) => ({
        x: range * Math.cos(turn * time),
        y: range * Math.sin(turn * time),
      });
      const velocity = (time: number) => ({
        x: -speed * Math.sin(turn * time),
        y: speed * Math.cos(turn * time),
      });
      const lands = (
        origin: { x: number; y: number },
        aim: { x: number; y: number },
        shotSpeed: number,
        time: number,
      ) => {
        for (let flight = 0; flight < 2; flight += 1 / 240) {
          const at = ada(time + flight);
          if (
            Math.hypot(
              origin.x + aim.x * shotSpeed * flight - at.x,
              origin.y + aim.y * shotSpeed * flight - at.y,
            ) < hitRadius
          ) {
            return true;
          }
        }
        return false;
      };
      const dt = 1 / 60;
      const history: VelocitySample[] = [];
      let average = velocity(0);
      let volleys = 0;
      let before = 0;
      let after = 0;
      for (let frame = 0; frame < 120 * 60; frame++) {
        const time = frame * dt;
        recordVelocity(dt, velocity(time), history);
        // The superseded aim's exponential average with a 0.1 s time constant.
        const blend = 1 - Math.exp(-dt / 0.1);
        average = {
          x: average.x + (velocity(time).x - average.x) * blend,
          y: average.y + (velocity(time).y - average.y) * blend,
        };
        if (time < 2 || frame % 23) {
          continue;
        }
        const id = `strafe:${frame}`;
        const state = {
          ...createEnemy(
            turret,
            { archetype: "retaliator", id, packId: null, phase: 0 },
            { x: 0, y: 0 },
          ),
          age: time,
          aim: null,
          engaged: true,
        };
        const context = {
          ...observation(state),
          aim: ENEMY_AIM.aim[position],
          player: ada(time),
          playerTrend: windowVelocity(ENEMY_AIM.modeWindowSeconds.trend, history),
          playerVelocity: windowVelocity(ENEMY_AIM.modeWindowSeconds.lead, history),
          routePosition: position,
        };
        const shot = stepEnemy(turret, context, state).fire[0]!;
        volleys++;
        after += Number(lands(shot.origin, shot.aim, shot.speed, time));
        const point = leadPoint(
          shot.origin,
          ada(time),
          average,
          shot.speed,
          aimSkill(oldLead[position], id),
        );
        const line = { x: point.x - shot.origin.x, y: point.y - shot.origin.y };
        const old = rotate(
          { x: line.x / Math.hypot(line.x, line.y), y: line.y / Math.hypot(line.x, line.y) },
          aimDrift(id, time),
        );
        before += Number(lands(shot.origin, old, shot.speed, time));
      }
      return { after: after / volleys, before: before / volleys };
    };
    for (const position of [1, 2] as const) {
      for (const speed of [100, 200]) {
        const { after, before } = hitsPerVolley(position, speed);
        expect(after).toBeGreaterThan(before + 0.03);
      }
    }
  });

  it("steers a forward-gun ship's nose to its next volley's aim point", () => {
    const definition = enemyCatalog.fighter;
    const playerVelocity = { x: 0, y: 150 };
    const playerTrend = { x: 0, y: 40 };
    const modes = new Set<string>();
    for (let age = 0; age < 40; age += 0.41) {
      const state = {
        ...spawn("fighter", definition),
        age,
        engaged: true,
        facing: { x: 0, y: -1 },
        position: { x: -200, y: 0 },
      };
      const context = {
        ...observation(state),
        player: { x: 0, y: 0 },
        playerTrend,
        playerVelocity,
      };
      const next = stepEnemy(definition, context, state).state;
      const volley = nextVolleyAim(context.aim, definition, null, state.primaryCooldown, state);
      modes.add(volley.mode);
      const velocity =
        volley.mode === "direct"
          ? { x: 0, y: 0 }
          : volley.mode === "lead"
            ? playerVelocity
            : playerTrend;
      const point = leadPoint(
        state.position,
        context.player,
        velocity,
        definition.fire.projectileSpeed,
        aimSkill(context.aim, state.id),
      );
      const line = { x: point.x - state.position.x, y: point.y - state.position.y };
      const pointed = rotate(
        { x: line.x / Math.hypot(line.x, line.y), y: line.y / Math.hypot(line.x, line.y) },
        aimDrift(state.id, state.age) + volley.error,
      );
      // The nose turns from due north toward that point with aimTurnSeconds.
      const decay = Math.exp(-context.dt / definition.physics.aimTurnSeconds);
      expect(turnBetween(next.facing, pointed)).toBeCloseTo(
        turnBetween(state.facing, pointed) * decay,
        6,
      );
    }
    expect(modes).toEqual(new Set(["direct", "lead", "trend"]));
  });

  it("never aims behind Ada and never leads by more than a second of her movement", () => {
    const velocity = { x: 80, y: -60 };
    for (const skill of [-0.5, 0, 0.3, 1, 2]) {
      for (const speed of [20, 200, 1000]) {
        for (const target of [
          { x: 300, y: 0 },
          { x: -50, y: 900 },
          { x: 0, y: 0.5 },
        ]) {
          const point = leadPoint({ x: 0, y: 0 }, target, velocity, speed, skill);
          const offset = { x: point.x - target.x, y: point.y - target.y };
          // Along her velocity only, from none to one second of it.
          expect(offset.x * velocity.x + offset.y * velocity.y).toBeGreaterThanOrEqual(0);
          expect(offset.x * velocity.y - offset.y * velocity.x).toBeCloseTo(0, 9);
          expect(Math.hypot(offset.x, offset.y)).toBeLessThanOrEqual(
            Math.hypot(velocity.x, velocity.y) * ENEMY_AIM.maxLeadSeconds + 1e-9,
          );
        }
      }
    }
    expect(leadPoint({ x: 0, y: 0 }, { x: 300, y: 0 }, velocity, 200, 0)).toEqual({ x: 300, y: 0 });
  });

  it("meets a target that keeps its velocity at full lead", () => {
    const velocity = { x: 0, y: 100 };
    const point = leadPoint({ x: 0, y: 0 }, { x: 300, y: 0 }, velocity, 340, 1);
    const time = Math.hypot(point.x, point.y) / 340;
    expect(point.y).toBeCloseTo(velocity.y * time, 9);
  });

  it("meets a target from a moving ship, whose velocity its shot takes", () => {
    const target = { x: 300, y: 0 };
    const launch = { x: -30, y: 90 };
    for (const velocity of [
      { x: 0, y: 0 },
      { x: 20, y: 100 },
    ]) {
      const point = leadPoint({ x: 0, y: 0 }, target, velocity, 400, 1, { launch });
      const time = Math.hypot(point.x, point.y) / 400;
      expect(time).toBeLessThan(ENEMY_AIM.maxLeadSeconds);
      // Along the line at the shot's speed, plus the ship's own drift, is where Ada is then.
      expect(point.x + launch.x * time).toBeCloseTo(target.x + velocity.x * time, 9);
      expect(point.y + launch.y * time).toBeCloseTo(target.y + velocity.y * time, 9);
    }
  });

  it("allows for a boss's own velocity on a Direct shot, but not on a beam or a Ring burst", () => {
    const aimOf = (fire: FireProfile, base: EnemyDefinition = { ...turret, bossAim: true }) => {
      const definition: EnemyDefinition = { ...base, fire };
      const direct = Array.from({ length: 200 }, (_, index) => index * 0.37).find((age) => {
        const state = { age, id: "launch:turret" };
        return nextVolleyAim(0.6, definition, null, 0, state).mode === "direct";
      })!;
      const state = {
        ...createEnemy(
          definition,
          { archetype: "retaliator", id: "launch:turret", packId: null, phase: 0 },
          { x: 0, y: 0 },
        ),
        age: direct,
        aim: null,
        engaged: true,
        velocity: { x: 0, y: 90 },
      };
      const context = { ...observation(state), aim: 0.6 };
      const result = stepEnemy(definition, context, state).state;
      const swing =
        fire.projectile === "beam"
          ? 0
          : aimDrift(state.id, state.age) +
            nextVolleyAim(0.6, definition, null, state.primaryCooldown, state).error;
      return { aim: rotate(result.aim!, -swing), velocity: result.velocity };
    };
    const laser = aimOf(enemyFire({ level: 1, weapon: "laser" }));
    expect(laser.velocity.y).toBeGreaterThan(50);
    // Ada stands still along x: the shot's own part across the line cancels the ship's.
    const { projectileSpeed } = enemyFire({ level: 1, weapon: "laser" });
    expect(laser.aim.y * projectileSpeed + laser.velocity.y).toBeCloseTo(0, 6);
    // Other ships aim at Ada and let the shot drift.
    expect(aimOf(enemyFire({ level: 1, weapon: "laser" }), turret).aim.y).toBeCloseTo(0, 9);
    for (const weapon of ["phaser", "ringBurst"] as const) {
      expect(aimOf(enemyFire({ level: 1, weapon })).aim.y, weapon).toBeCloseTo(0, 9);
    }
  });
});

describe("enemy damage", () => {
  it("hits with the shared weapon's damage at its level, the same whoever fires it", () => {
    for (const level of [1, 2, 3] as const) {
      expect(fireDamageRatio({ level, weapon: "laser" })).toBe(
        WEAPON_CATALOG.laser[level - 1]!.damageRatio,
      );
    }
    // A level 1 Laser shot deals 1 damage.
    expect(fireDamageRatio({ level: 1, weapon: "laser" })).toBe(1);
  });

  it("fires each volley with its profile's damage", () => {
    const definition = enemyDefinition(2, "fighter", "damage-profile", 3);
    const state = {
      ...spawn("fighter", definition),
      facing: { x: 1, y: 0 },
      weaponLevel: 3 as const,
    };
    const result = stepEnemy(definition, observation(state), state);
    expect(result.fire.length).toBeGreaterThan(0);
    for (const shot of result.fire) {
      expect(shot.damageRatio).toBe(WEAPON_CATALOG.multiLaser[2].damageRatio);
    }
  });
});

describe("new sight engagement admission", () => {
  it("lets an unadmitted ship patrol while tracking Ada without starting combat", () => {
    const state = spawn("fighter");
    const intent = stepEnemy(
      enemyCatalog.fighter,
      { ...observation(state), engagementHeld: true },
      state,
    );
    expect(intent.state.engaged).toBe(false);
    expect(intent.state.lastSeen).toEqual(observation(state).player);
    expect(Math.hypot(intent.velocity.x, intent.velocity.y)).toBeGreaterThan(0);
    expect(intent.fire).toEqual([]);
  });

  it("keeps damage, summons and existing combat authoritative when admission is false", () => {
    const state = spawn("fighter");
    const context = { ...observation(state), engagementHeld: true };
    const hit = damageEnemy(enemyCatalog.fighter, { amount: 1, hardpointId: null }, state);
    expect(stepEnemy(enemyCatalog.fighter, context, hit).state.engaged).toBe(true);
    expect(
      stepEnemy(enemyCatalog.fighter, { ...context, summoned: true }, state).state.engaged,
    ).toBe(true);
    const engaged = { ...state, engaged: true };
    expect(stepEnemy(enemyCatalog.fighter, context, engaged)).toEqual(
      stepEnemy(enemyCatalog.fighter, observation(engaged), engaged),
    );
  });

  it("preserves the default context and the existing return rearm rule", () => {
    const state = spawn("fighter");
    expect(
      stepEnemy(enemyCatalog.fighter, { ...observation(state), engagementHeld: false }, state),
    ).toEqual(stepEnemy(enemyCatalog.fighter, observation(state), state));
    const returning = { ...state, returnSeconds: 5, returning: true };
    expect(
      stepEnemy(
        enemyCatalog.fighter,
        { ...observation(returning), engagementHeld: true },
        returning,
      ).state.engaged,
    ).toBe(stepEnemy(enemyCatalog.fighter, observation(returning), returning).state.engaged);
  });
});

describe("small craft nose fire and large ship facing", () => {
  type Vector = { x: number; y: number };
  const degreesBetween = (a: Vector, b: Vector) =>
    (Math.abs(Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y)) * 180) / Math.PI;
  const dot = (a: Vector, b: Vector) => a.x * b.x + a.y * b.y;
  const toward = (from: Vector, to: Vector) => {
    const size = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: (to.x - from.x) / size, y: (to.y - from.y) / size };
  };
  /** Explicit test values, independent of the shipped catalog values. */
  const guns = {
    arcRadians: (20 * Math.PI) / 180,
    kind: "forward" as const,
    lateralShare: 0.8,
    reverseShare: 0.6,
  };
  const arcDegrees = 20;
  // Ada holds still, so the aim point is her position turned by at most the aim drift and the
  // volley error at the fixture's Aim.
  const driftDegrees =
    ((ENEMY_AIM.driftRadians + volleyErrorRadians(observation(spawn("fighter")).aim)) * 180) /
    Math.PI;
  const reach = arcDegrees + driftDegrees + 1e-6;
  const nosed = (archetype: EnemyArchetype, patch: Partial<EnemyDefinition> = {}) => ({
    ...enemyCatalog[archetype],
    guns,
    ...patch,
  });
  const ada = { x: 0, y: 0 };
  interface Step {
    before: EnemyState;
    intent: ReturnType<typeof stepEnemy>;
  }
  /** Steps a ship at 60 Hz for `seconds` against a still Ada, moving it by its velocity. */
  function fly(definition: EnemyDefinition, seconds: number, state: EnemyState): Step[] {
    const steps: Step[] = [];
    let current = state;
    for (let frame = 0; frame < Math.round(seconds * 60); frame++) {
      const intent = stepEnemy(
        definition,
        { ...observation(current), peers: [current], player: ada },
        current,
      );
      steps.push({ before: current, intent });
      const { velocity } = intent.state;
      current = {
        ...intent.state,
        position: {
          x: current.position.x + velocity.x / 60,
          y: current.position.y + velocity.y / 60,
        },
      };
    }
    return steps;
  }
  const last = (steps: Step[]) => steps[steps.length - 1]!.intent.state;
  /**
   * Every shot leaves along the facing, with Ada's aim point inside the nose arc. A ship that
   * allows for its own movement aims away from a still Ada, so only its facing is checked.
   */
  function expectNoseShots(definition: EnemyDefinition, steps: Step[]) {
    for (const { before, intent } of steps) {
      for (const [index, shot] of intent.fire.entries()) {
        const fan = fanHeading(
          intent.state.facing,
          definition.fire.angles[index % definition.fire.angles.length]!,
        );
        expect(shot.aim.x).toBeCloseTo(fan.x, 9);
        expect(shot.aim.y).toBeCloseTo(fan.y, 9);
        if (!definition.ownMotionAim) {
          expect(degreesBetween(intent.state.facing, toward(before.position, ada))).toBeLessThan(
            reach,
          );
        }
      }
    }
  }

  it("caps a strafing request by its direction relative to the facing", () => {
    const facing = { x: 1, y: 0 };
    expect(strafeLimited(guns, facing, { x: 1, y: 0 })).toEqual({ x: 1, y: 0 });
    expect(strafeLimited(guns, facing, { x: 0, y: -1 }).y).toBeCloseTo(-0.8, 12);
    expect(strafeLimited(guns, facing, { x: -1, y: 0 }).x).toBeCloseTo(-0.6, 12);
    const ahead = strafeLimited(guns, facing, { x: Math.SQRT1_2, y: Math.SQRT1_2 });
    expect(Math.hypot(ahead.x, ahead.y)).toBeCloseTo(
      1 / Math.hypot(Math.SQRT1_2, Math.SQRT1_2 / 0.8),
      12,
    );
    expect(ahead.x).toBeCloseTo(ahead.y, 12);
    const behind = strafeLimited(guns, facing, { x: -Math.SQRT1_2, y: Math.SQRT1_2 });
    expect(Math.hypot(behind.x, behind.y)).toBeCloseTo(
      1 / Math.hypot(Math.SQRT1_2 / 0.6, Math.SQRT1_2 / 0.8),
      12,
    );
    // A request already inside the cap is unchanged.
    expect(strafeLimited(guns, facing, { x: 0, y: 0.5 })).toEqual({ x: 0, y: 0.5 });
  });

  it("holds a small craft's fire until its nose turns Ada's aim point into the arc", () => {
    const definition = nosed("fighter");
    const state = { ...spawn("fighter", definition), engaged: true, position: { x: -300, y: 0 } };
    const steps = fly(definition, 1, state);
    // The nose turns from straight up toward the drifted aim point with aimTurnSeconds.
    const pointed = rotate(
      { x: 1, y: 0 },
      aimDrift(state.id, state.age) +
        nextVolleyAim(observation(state).aim, definition, null, state.primaryCooldown, state).error,
    );
    expect(degreesBetween(steps[0]!.intent.state.facing, pointed)).toBeCloseTo(
      degreesBetween({ x: 0, y: -1 }, pointed) *
        Math.exp(-1 / 60 / definition.physics.aimTurnSeconds),
      6,
    );
    const first = steps.findIndex(({ intent }) => intent.fire.length > 0);
    expect(first).toBeGreaterThan(0);
    for (const { before, intent } of steps.slice(0, first)) {
      expect(degreesBetween(intent.state.facing, toward(before.position, ada))).toBeGreaterThan(
        arcDegrees - driftDegrees,
      );
    }
    expectNoseShots(definition, steps);
  });

  it("fires a fighter crossing past Ada only inside the nose arc, never astern", () => {
    // A long burst keeps the fighter attacking through the crossing.
    const definition = nosed("fighter", { behaviour: { burstVolleys: 99, kind: "hitAndRun" } });
    const steps = fly(definition, 2, {
      ...spawn("fighter", definition),
      engaged: true,
      facing: { x: 1, y: 0 },
      heading: { x: 1, y: 0 },
      position: { x: -20, y: 40 },
      velocity: { x: 160, y: 0 },
    });
    expectNoseShots(definition, steps);
    expect(steps.some(({ intent }) => intent.fire.length > 0)).toBe(true);
    const outside = steps.filter(
      ({ before, intent }) =>
        degreesBetween(intent.state.facing, toward(before.position, ada)) > reach,
    );
    expect(outside.length).toBeGreaterThan(0);
    expect(outside.every(({ intent }) => intent.fire.length === 0)).toBe(true);
    for (const { before, intent } of steps) {
      for (const shot of intent.fire) {
        expect(dot(shot.aim, toward(before.position, ada))).toBeGreaterThan(0);
      }
    }
  });

  it("turns a hit-and-run fighter to its travel and holds fire through the retreat", () => {
    const definition = nosed("fighter");
    const start = spawn("fighter", definition);
    const steps = fly(definition, 1.5, {
      ...start,
      engaged: true,
      facing: { x: 1, y: 0 },
      position: { x: -250, y: 0 },
      // A finished burst pulls it out on this step.
      tactic: { ...start.tactic, volleys: 3 },
    });
    expect(steps[0]!.intent.state.tactic.phase).toBe("retreat");
    const retreating = steps.filter(({ intent }) => intent.state.tactic.phase === "retreat");
    expect(retreating.length).toBeGreaterThan(30);
    expect(retreating.every(({ intent }) => intent.fire.length === 0)).toBe(true);
    const late = retreating[retreating.length - 1]!.intent.state;
    expect(degreesBetween(late.facing, late.velocity)).toBeLessThan(5);
    expect(dot(late.facing, toward(late.position, ada))).toBeLessThan(0);
  });

  it("keeps a fighter's nose on Ada while it strafes sideways and backs off", () => {
    const definition = nosed("fighter");
    const maxSpeed = definition.physics.maxSpeed;
    // The hitAndRun attack holds the near half of its 100 to 250 range, centred on 137.5: the
    // request there is straight sideways.
    const strafe = fly(definition, 1, {
      ...spawn("fighter", definition),
      engaged: true,
      facing: { x: 1, y: 0 },
      position: { x: -137.5, y: 0 },
      primaryCooldown: 999,
    });
    const side = last(strafe);
    // So close in, the line to Ada turns faster as it strafes, and the nose trails it a little.
    expect(degreesBetween(side.facing, toward(side.position, ada))).toBeLessThan(driftDegrees + 2);
    const speed = Math.hypot(side.velocity.x, side.velocity.y);
    expect(speed).toBeGreaterThan(0.5 * maxSpeed);
    expect(speed).toBeLessThan(0.8 * maxSpeed * 1.02);
    expect(Math.abs(dot(side.velocity, side.facing))).toBeLessThan(0.25 * speed);
    // Inside its minimum it backs straight off at up to the backing-off share, nose still on Ada.
    const backing = fly(definition, 0.6, {
      ...spawn("fighter", definition),
      engaged: true,
      facing: { x: 1, y: 0 },
      position: { x: -40, y: 0 },
      primaryCooldown: 999,
    });
    for (const { intent } of backing) {
      const { facing, velocity } = intent.state;
      expect(-dot(velocity, facing)).toBeLessThan(0.6 * maxSpeed * 1.02);
    }
    const back = last(backing);
    expect(-dot(back.velocity, back.facing)).toBeGreaterThan(0.4 * maxSpeed);
    expect(degreesBetween(back.facing, toward(back.position, ada))).toBeLessThan(
      driftDegrees + 0.5,
    );
  });

  it("breaks off an interceptor's pass after closest approach at full speed, holding fire", () => {
    const definition = nosed("interceptor");
    const speed = definition.physics.maxSpeed;
    const start = spawn("interceptor", definition);
    const steps = fly(definition, 2, {
      ...start,
      engaged: true,
      facing: { x: 1, y: 0 },
      heading: { x: 1, y: 0 },
      position: { x: -200, y: 160 },
      tactic: { ...start.tactic, phase: "pass" },
      velocity: { x: speed, y: 0 },
    });
    const looped = steps.findIndex(({ intent }) => intent.state.tactic.phase === "loop");
    expect(looped).toBeGreaterThan(0);
    // It loops once the range opens, at its closest approach.
    const turn = steps[looped]!.before;
    expect(dot(turn.velocity, toward(turn.position, ada))).toBeLessThan(0);
    expect(
      dot(steps[looped - 1]!.before.velocity, toward(steps[looped - 1]!.before.position, ada)),
    ).toBeGreaterThanOrEqual(0);
    const loop = steps.slice(looped).filter(({ intent }) => intent.state.tactic.phase === "loop");
    expect(loop.every(({ intent }) => intent.fire.length === 0)).toBe(true);
    // Uncapped by the strafe limits, unlike the 0.6 share a nose on Ada would allow backing off.
    for (const { intent } of loop) {
      expect(Math.hypot(intent.velocity.x, intent.velocity.y)).toBeGreaterThan(0.8 * speed);
    }
    // Its outward momentum would carry it to its preferred maximum, so it turns back for the
    // next approach.
    expect(steps.slice(looped).some(({ intent }) => intent.state.tactic.phase === "attack")).toBe(
      true,
    );
    expectNoseShots(definition, steps);
  });

  it("turns a frigate's hull to its heading while a turret fires at Ada astern", () => {
    const definition = enemyCatalog.frigate;
    const start = spawn("frigate");
    const speed = definition.physics.maxSpeed;
    const steps = fly(definition, 0.6, {
      ...start,
      engaged: true,
      facing: { x: -0.6, y: 0.8 },
      firePhasesInitialized: true,
      hardpoints: start.hardpoints.map((part) => ({ ...part, cooldown: 0.3 })),
      heading: { x: -1, y: 0 },
      manoeuvre: { at: 0, draws: 1, kind: "backOff", until: 9 },
      position: { x: -300, y: 0 },
      velocity: { x: -speed, y: 0 },
    });
    const end = last(steps);
    expect(degreesBetween(end.facing, end.velocity)).toBeLessThan(25);
    expect(dot(end.facing, toward(end.position, ada))).toBeLessThan(0);
    const astern = steps.flatMap(({ intent }) =>
      intent.fire.filter((shot) => dot(shot.aim, intent.state.facing) < -0.9),
    );
    expect(astern.length).toBeGreaterThan(0);
  });

  it("fires a retaliator's forward launcher only along its facing, inside the arc", () => {
    const definition = nosed("retaliator");
    // Ada abeam: no shot, and the launcher points along the hull.
    const abeam = {
      ...spawn("retaliator", definition),
      engaged: true,
      position: { x: -300, y: 0 },
    };
    const held = stepEnemy(definition, { ...observation(abeam), player: ada }, abeam);
    expect(held.fire).toEqual([]);
    expect(held.state.aim).toEqual(held.state.facing);
    const steps = fly(definition, 3, abeam);
    expectNoseShots(definition, steps);
    expect(steps.some(({ intent }) => intent.fire.length > 0)).toBe(true);
    for (const { intent } of steps) {
      expect(intent.state.aim).toEqual(intent.state.facing);
    }
  });

  it("holds a retaliator's nose on Ada through every stage of its press", () => {
    const definition = nosed("retaliator");
    const steps = fly(definition, 20, {
      ...spawn("retaliator", definition),
      engaged: true,
      facing: { x: 1, y: 0 },
      position: { x: -300, y: 0 },
    });
    // The nose turns onto the aim point with the class's aimTurnSeconds, then holds Ada inside
    // the arc.
    for (const { before, intent } of steps.slice(30)) {
      expect(degreesBetween(intent.state.facing, toward(before.position, ada))).toBeLessThan(
        arcDegrees,
      );
    }
    for (const stage of RETALIATOR_MANOEUVRES) {
      expect(steps.some(({ intent }) => intent.state.manoeuvre?.kind === stage)).toBe(true);
    }
    expect(steps.some(({ intent }) => intent.fire.length > 0)).toBe(true);
    expectNoseShots(definition, steps);
  });

  it("gives every ship with fixed forward guns the shared nose values and a hull turn rate", () => {
    const kinds = Object.fromEntries(
      Object.entries(enemyCatalog).map(([kind, ship]) => [kind, ship.guns.kind]),
    );
    expect(kinds).toEqual({
      capital: "turrets",
      fighter: "forward",
      frigate: "turrets",
      interceptor: "forward",
      platform: "turrets",
      retaliator: "forward",
      swarm: "forward",
    });
    for (const ship of Object.values(enemyCatalog)) {
      if (ship.guns.kind !== "turrets") {
        expect(ship.guns).toEqual(guns);
        expect(ship.physics.aimTurnSeconds).toBeGreaterThan(0);
      }
    }
  });

  it("steps nose fire deterministically across a JSON round trip", () => {
    const definition = nosed("fighter", { behaviour: { burstVolleys: 99, kind: "hitAndRun" } });
    const state: EnemyState = {
      ...spawn("fighter", definition),
      engaged: true,
      facing: { x: 1, y: 0 },
      heading: { x: 1, y: 0 },
      position: { x: -20, y: 40 },
      velocity: { x: 160, y: 0 },
    };
    const first = fly(definition, 1, state);
    expect(fly(definition, 1, state)).toEqual(first);
    const middle = first[29]!.intent.state;
    const resumed = fly(definition, 0.5, JSON.parse(JSON.stringify(middle)) as EnemyState);
    expect(resumed).toEqual(fly(definition, 0.5, middle));
  });
});
