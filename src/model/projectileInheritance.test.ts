import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ENEMY_AIM, enemyDefinition, volleyErrorRadians } from "../data/enemyCatalog.ts";
import { enemyWeaponLevel } from "../data/enemyWeaponLevels.ts";
import { ROUTE_POSITION } from "../data/galaxies.ts";
import { PHANTOM_TUNING } from "../data/phantom.ts";
import {
  definitionSpeed,
  npcWeaponAt,
  WEAPON_CATALOG,
  WEAPON_REACH,
} from "../data/weaponCatalog.ts";
import { createEnemy, provokeEnemy } from "./ai/index.ts";
import { createFlight, stepFlight } from "./flight/index.ts";
import {
  allyReach,
  allyWeapon,
  rotatePhantomAllies,
  stepPhantomAllies,
} from "./phantom/allies/index.ts";
import type { GalaxyProgress } from "./types.ts";
const progress: GalaxyProgress = {
  charted: [],
  deposited: 0,
  destroyedEnemies: 0,
  discoveries: 0,
  donated: {},
  explored: "",
  greetings: {},
  holodisk: false,
  introduced: false,
  known: [],
  opened: false,
  questComplete: false,
  questItem: null,
  resolved: false,
  revealed: [],
  stage: 0,
  stations: [],
};

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
function empty() {
  const flight = createFlight(CONTENT, 1, 1234, progress);
  flight.objects = [];
  flight.player = { x: 100, y: 100 };
  flight.facing = { x: 1, y: 0 };
  return flight;
}
describe("actual projectile launch integration", () => {
  it.each([
    ["forward", { x: 120, y: 0 }],
    ["backward", { x: -120, y: 0 }],
    ["strafe", { x: 0, y: 120 }],
    ["stationary", { x: 0, y: 0 }],
  ])("uses Ada's current %s flight velocity after movement", (_, velocity) => {
    const flight = empty();
    flight.velocity = velocity;
    stepFlight(CONTENT, 0.001, { ...idle, fire: true }, flight);
    const shot = flight.shots.find((shot) => !shot.enemy)!;
    expect(shot).toBeDefined();
    const speed = CONTENT.tuning.flight.projectileSpeed * WEAPON_CATALOG.laser[0].speedRatio;
    expect(shot.velocity.x).toBeCloseTo(flight.facing.x * speed + flight.velocity.x);
    expect(shot.velocity.y).toBeCloseTo(flight.facing.y * speed + flight.velocity.y);
    const snapshot = { life: shot.life, velocity: { ...shot.velocity }, x: shot.x, y: shot.y };
    flight.velocity = { x: -170, y: 83 };
    stepFlight(
      CONTENT,
      0.02,
      { ...idle, aim: { x: 0, y: -1 }, fire: false, move: { x: -1, y: 0.3 } },
      flight,
    );
    expect(shot.velocity).toEqual(snapshot.velocity);
    expect(shot.x - snapshot.x).toBeCloseTo(snapshot.velocity.x * 0.02);
    expect(shot.y - snapshot.y).toBeCloseTo(snapshot.velocity.y * 0.02);
    expect(shot.life).toBeCloseTo(snapshot.life - 0.02);
  });
  /** A flight whose one ally, at (150, 100), has an enemy target at (300, 100). */
  const allied = () => {
    const flight = empty();
    flight.phantom = {
      allies: rotatePhantomAllies(
        [{ behavior: "escort", galaxy: 1, id: "clover", radius: 20 }],
        0,
        { facing: flight.facing, player: { x: 150, y: 100 } },
      ),
      allyTurn: 0,
      blockades: {},
      chatter: [],
      disabledCued: false,
      enemyIds: [],
      phase: "waves",
      resolvedIds: [],
      wave: 0,
      waypoint: { x: 0, y: 0 },
    };
    const target = provokeEnemy(
      flight.player,
      createEnemy(
        enemyDefinition(1, "retaliator"),
        { archetype: "retaliator", id: "enemy:target", packId: null, phase: 0 },
        { x: 300, y: 100 },
      ),
    );
    flight.objects.push({
      enemy: target,
      hp: 20,
      id: "enemy:target",
      kind: "enemy",
      radius: 14,
      x: 300,
      y: 100,
    });
    const aim = ENEMY_AIM.aim[ROUTE_POSITION[flight.galaxy]];
    const ally = flight.phantom.allies[0]!;
    Object.assign(ally, { x: 150, y: 100 });
    return { ally, flight, spread: ENEMY_AIM.driftRadians + volleyErrorRadians(aim), target };
  };

  it("adds an ally's own velocity to its shot, never Ada's, and flies it at the target", () => {
    const { ally, flight, spread } = allied();
    flight.velocity = { x: 111, y: -73 };
    ally.velocity = { x: 40, y: 90 };
    stepFlight(CONTENT, 0.001, idle, flight);
    const shot = flight.shots.find((shot) => !shot.enemy)!;
    expect(shot).toMatchObject({ ally: true });
    // Without the ally's velocity, the shot flies at an ally's Laser speed.
    const speed = definitionSpeed(npcWeaponAt("laser", enemyWeaponLevel(flight.galaxy)));
    expect(
      Math.hypot(shot.velocity.x - ally.velocity.x, shot.velocity.y - ally.velocity.y),
    ).toBeCloseTo(speed);
    const line = Math.atan2(100 - ally.y, 300 - ally.x);
    const off = Math.atan2(shot.velocity.y, shot.velocity.x) - line;
    // The error turns the shot before it takes the ally's velocity, so it can grow a little.
    expect(Math.abs(off)).toBeLessThan(spread * 1.5);
  });

  it("aims an ally as an enemy aims at Ada: some volleys at the target, others leading it", () => {
    const { ally, flight, spread, target } = allied();
    target.velocity = { x: 0, y: 150 };
    ally.velocity = { x: 0, y: 0 };
    const still = { accelerationSeconds: 1e9, maxSpeed: 1 };
    const leads = Array.from({ length: 60 }, () => {
      ally.fireIn = 0;
      const [shot] = stepPhantomAllies(still, 1, flight, [ally]);
      return Math.atan2(shot!.aim.y, shot!.aim.x);
    });
    // The target flies toward positive y, so a lead turns the line that way and never behind it.
    expect(Math.min(...leads)).toBeGreaterThanOrEqual(-spread);
    expect(Math.max(...leads)).toBeGreaterThan(spread);
    expect(leads.some((angle) => Math.abs(angle) <= spread)).toBe(true);
  });

  it("fires an ally at half an enemy's damage and 30% of Ada's rate, at a target in its reach", () => {
    const { ally, flight, target } = allied();
    const still = { accelerationSeconds: 1e9, maxSpeed: 1 };
    const [object] = flight.objects;
    const fires = () => {
      Object.assign(ally, { fireIn: 0, velocity: { x: 0, y: 0 }, x: 0, y: 0 });
      return stepPhantomAllies(still, 0.001, flight, [ally]);
    };
    object!.x = allyReach("laser") + 1;
    object!.y = 0;
    expect(fires()).toEqual([]);
    object!.x = allyReach("laser") - 1;
    const [shot] = fires();
    const enemy = npcWeaponAt("laser", shot!.level);
    expect(allyWeapon(shot!)).toEqual({
      ...enemy,
      damageRatio: enemy.damageRatio / 2,
      rangeWorld: 0.75 * WEAPON_REACH.ada.laser,
    });
    expect(ally.fireIn).toBeCloseTo(enemy.intervalSeconds / 0.3, 9);
    // Never an unprovoked retaliator, a capital, nor a target beyond the roaming distance from Ada.
    target.engaged = false;
    expect(fires()).toEqual([]);
    target.engaged = true;
    target.archetype = "capital";
    expect(fires()).toEqual([]);
    target.archetype = "retaliator";
    flight.player = { x: -PHANTOM_TUNING.allyRoam, y: 0 };
    expect(fires()).toEqual([]);
  });
});
